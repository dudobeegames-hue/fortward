'use strict';
// Fortward – prototyp: radnica s kráľom, stavanie obrany na mriežke, hordy zhora.
(function () {
  const $ = id => document.getElementById(id);
  const screen = $('screen'), sctx = screen.getContext('2d');
  const buf = document.createElement('canvas');
  const g = buf.getContext('2d'); // snímka sa už nečíta späť (zrno celej obrazovky sa nerobí – bolo drahé a rozdiel minimálny)
  // plátno má dvojnásobné rozlíšenie: všetko sa kreslí v bodoch hry (g je zväčšené 2×), jemné sprity postáv (hd, z PixelLabu)
  // sa kreslia v polovičnej veľkosti – ich pixel je pol bodu hry
  const BR = 2;
  function sizeBuf(w, h) { buf.width = w * BR; buf.height = h * BR; g.setTransform(BR, 0, 0, BR, 0, 0); g.imageSmoothingEnabled = false; }
  const bufH = () => buf.height / BR; // výška plátna v bodoch hry

  const T = 16;            // veľkosť políčka mriežky
  const MAX_LVL = 5;
  const GRID_COLS = 11;     // šírka hracej mriežky v políčkach
  const TOP_PAD = 64;      // pás krajiny nad mriežkou (herné px): bojisko sa dá posunúť tak, aby vrch mriežky (tábor, dedina) nebol pod horným panelom
  const GROUND_PAD = 14;    // pás terénu pod mriežkou (herné px), aby radnica nestála priamo na paneli (hrad z PixelLabu siaha 4 body pod políčka)
  let W = 180, H = 360, FH = 360, S = 1, DPR = 1, scene = null; // FH = výška bojiska (v útočných misiách vyššia ako obrazovka)
  let camY = 0; // y hornej hrany obrazovky na bojisku (herné px)
  const camBase = () => FH - H; // kamera pri radnici
  const G = { T, gx0: 0, gy0: 0, cols: 11, rows: 24, hc0: 4, hr0: 20, hallCx: 0, hallTop: 0, hallBot: 0, zoneTopMax: 0 };

  // ---------------- Dáta ----------------
  const BUILD = {
    tower:    { name: 'Strážna veža', short: 'Veža',   cost: 60,  hp: 240, range: 80, dmg: 7,  cd: 0.9, proj: 'arrow', speed: 180, block: true, desc: 'Lukostrelec strieľa na hordu v dosahu' },
    barracks: { name: 'Kasárne',      short: 'Kasárne', cost: 90, hp: 220, block: true, desc: 'Posiela rytierov proti horde, od 7. misie môžu namiesto nich vychádzať kopijníci (prepína sa v ponuke)' },
    range:    { name: 'Strelnica',    short: 'Strelnica', cost: 100, hp: 200, block: true, desc: 'Vysiela lukostrelcov, ktorí sa držia za rytiermi a strieľajú z diaľky' },
    stables:  { name: 'Stajne',       short: 'Stajne',  cost: 110, hp: 200, block: true, desc: 'Vysiela jazdcov – rýchlo obídu líniu a idú po strelcoch, šamanoch a podkopníkoch' },
    falconry: { name: 'Sokoliareň',   short: 'Sokoly',  cost: 120, hp: 180, block: true, desc: 'Vypúšťa sokoly – letia ponad hradby a lovia netopiere, šamanov a podkopníkov; strelci ich ľahko zostrelia' }, // za orkov netopierí brloh (len netopiere)
    armory:   { name: 'Zbrojnica',    short: 'Zbrojnica', cost: 100, hp: 240, block: true, orc: true, desc: 'Vysiela kopijníkov – útočia spoza rytierov a sú silní proti jazde' },
    mage:     { name: 'Ohnivá veža',  short: 'Ohnivá', cost: 150, hp: 240, range: 70, dmg: 14, cd: 2.2, proj: 'fire', speed: 115, splash: 16, block: true, desc: 'Ohnivá guľa zasiahne celú skupinu' },
    // smolná veža len pre ľudí: krátky dosah, leje smolu pod seba a k hradbám v okolí (PITCH_WALL) – zraní a spomalí každého na zemi
    pitch:    { name: 'Smolná veža',  short: 'Smola',  cost: 80,  hp: 300, range: 30, dmg: 16, cd: 2.4, block: true, human: true, desc: 'Leje vriacu smolu pod seba a k blízkym hradbám – kto do nich búcha, dostane veľké poškodenie a zlepí sa' },
    icetower: { name: 'Ľadová veža',  short: 'Ľad',    cost: 90,  hp: 220, range: 72, dmg: 5,  cd: 1.3, proj: 'ice', speed: 150, chill: 2.2, block: true, orc: true, desc: 'Ľadové strely spomalia zasiahnutého aj nepriateľov okolo neho' }, // ľudia ju nestavajú: ohnivá veža sa prepne na ľad (b.mode), strieľa potom s týmito hodnotami; orkovia = jedový kotol
    ballista: { name: 'Balista',      short: 'Balista', cost: 170, hp: 260, range: 118, dmg: 34, cd: 3.2, proj: 'lance', speed: 250, block: true, desc: 'Ťažký šíp prestrelí celý rad nepriateľov na zemi' },
    wall:     { name: 'Hradby',       short: 'Hradby', cost: 12,  hp: 240, block: true, desc: 'Zatarasí cestu – horda ich musí rozbiť alebo obísť' },
    // koly len za orkov: lacné, nevylepšujú sa (fixed), kto do nich udrie, ten sa napichne
    stake:    { name: 'Koly',         short: 'Koly',     cost: 6, hp: 110, block: true, fixed: true, orc: true, desc: 'Lacné zahrotené koly – nevylepšujú sa a kto do nich udrie, ten sa napichne' },
    pit:      { name: 'Jama s ostňami', short: 'Jama', cost: 30,  dmg: 12, block: false, desc: 'Zraní a spomalí každého, kto ňou prejde' },
    mine:     { name: 'Zlatá baňa',   short: 'Baňa',   cost: 100, hp: 180, block: true, desc: 'Po každej prežitej vlne prinesie zlato' },
    chapel:   { name: 'Kostol',       short: 'Kostol', cost: 120, hp: 200, block: true, desc: 'Vyšle liečiteľa (mága), ktorý chodí za rytiermi a hrdinom a lieči ich' },
    firepit:  { name: 'Ohnivá jama',  short: 'Oheň',   cost: 50,  dmg: 8, block: false, desc: 'Kto ňou prejde, niekoľko sekúnd horí' },
    beartrap: { name: 'Medvedia pasca', short: 'Pasca', cost: 40, block: false, desc: 'Chytí nepriateľa a na chvíľu ho zastaví' },
    paving:   { name: 'Dlažba',       short: 'Dlažba', cost: 5, block: false, deco: true, desc: 'Ozdobná kamenná dlažba – dá sa položiť aj pod budovy. Ďalší ťuk ju zoberie späť' },
    // živý plot: ozdoba len pre ľudí – vojaci aj horda ním prejdú (trochu ich spomalí), nikto ho neničí, nevylepšuje sa
    hedge:    { name: 'Živý plot',    short: 'Plot',   cost: 1, block: false, fixed: true, deco: true, human: true, desc: 'Strihaný živý plot – vojaci aj horda ním prejdú, len ich trochu spomalí. Nikto ho neničí' },
    // bahno: orkská obdoba živého plota – leží na zemi, kto sa ním brodí, ide pomalšie; nikto ho neničí, nevylepšuje sa
    mud:      { name: 'Bahno',        short: 'Bahno',  cost: 1, block: false, fixed: true, deco: true, orc: true, desc: 'Mazľavé bahno s mlákami – orkovia aj ľudia ním prejdú, len ich trochu spomalí. Nikto ho neničí' },
    workshop: { name: 'Dielňa remeselníka', short: 'Dielňa', cost: 90, hp: 180, block: true, desc: 'Vyšle remeselníka, ktorý chodí opravovať poškodené budovy' },
  };
  const TRAPS = { pit: 1, firepit: 1, beartrap: 1 };
  const PIT_REPEAT = 1.5; // jama s ostňami: kto v nej stojí, zraní sa znova každých 1,5 s
  const FIRE_BURN = 4; // ohnivá jama: horenie trvá 4 s (pri 8/s = 32 poškodenia – viac za zlato ako jama s ostňami, tá zas spomaľuje)
  const SHOOTERS = { tower: 1, mage: 1, pitch: 1, icetower: 1, ballista: 1 };
  const PITCH_WALL = 40, PITCH_SPLASH = 13; // smolná veža: hradby do 40 bodov od nej, smola zasiahne každého do 13 bodov od takej hradby
  // špecializácie veží (od úrovne 3)
  const SPECS = {
    fire:   { name: 'Ohnivé šípy',   desc: 'zásah zapáli nepriateľa', col: '#f89838', dmg: 1,    cd: 1,    range: 0 },
    rapid:  { name: 'Rýchla streľba', desc: 'strieľa takmer 2× rýchlejšie', col: '#9cd45a', dmg: 0.75, cd: 0.55, range: 0 },
    sniper: { name: 'Ostreľovač',    desc: 'veľký dosah a silný zásah', col: '#c8a0ff', dmg: 1.7,  cd: 1.3,  range: 45 },
  };
  const SPEC_COST = 80;
  // druhy rytierov v kasárňach
  const KTYPES = {
    knight: { name: 'Rytier',      spr: 'soldier', hp: 1,   dmg: 1,    spd: 26, desc: 'vyvážený' },
    spear:  { name: 'Kopijník',    spr: 'spear',   hp: 1.2, dmg: 0.85, spd: 24, desc: 'útočí spoza rytierov, silný proti jazde' },
    gob:    { name: 'Goblin',      spr: 'gobknife', hp: 0.4, dmg: 0.4, spd: 30, desc: 'slabý, no z budovy ich vyjde trikrát viac', orc: true }, // len orkovia: Orkský barak prepnutý na goblinov s nožíkom
    rider:  { name: 'Jazdec',      spr: 'rider',   hp: 0.9, dmg: 1.25, spd: 44, desc: 'rýchly, ide po strelcoch a šamanoch' }, // jazda (kôň, vlk) zreteľne rýchlejšia ako pechota (26)
  };
  // každá pozemná jednotka má vlastnú budovu
  const UNIT_HOME = { barracks: 'knight', stables: 'rider', armory: 'spear' };
  // ľudia: kasárne sa prepínajú medzi rytiermi a kopijníkmi (b.mode = 'spear'); liečiteľ je z kostola, sokoly zo sokoliarne;
  // zbrojnicu stavajú už len orkovia (jama surovcov)
  const homeUnit = b => UNIT_HOME[b.kind] || (b.kind === 'falconry' && isDesert() ? 'rider' : null); // púštni: z pavúčieho hniezda pozemní pavúci (správajú sa ako jazda)
  const GUN = { reach: 44, cd: 1.3, swing: 0.36 }; // púštny jazdec na zveri (stajne): strieľa z pušky z kratšieho dostrelu ako strelci, bez výpadu po rozbehu
  const SPIDER_KT = { spr: 'dspider', hp: 0.55, dmg: 0.7, spd: 52 }; // malý, rýchly, slabší ako jazdec
  const unitOf = b => b.kind === 'barracks' && b.mode === 'spear' ? 'spear' : b.kind === 'barracks' && b.mode === 'gob' && isOrc() ? 'gob' : homeUnit(b);
  const UNIT_PLURAL = { knight: 'Rytieri', rider: 'Jazdci', spear: 'Kopijníci', gob: 'Goblini' };
  const stakeDmg = () => (3 + 0.5 * (diffM(st.mission) - 1)) * (1 + 0.06 * perk('traps')); // koly: rastú s misiou, nie s úrovňou
  const WALL_LINK = 0.1; // +10 % zdravia hradby za každú susednú hradbu
  // kráľove schopnosti
  const ABIL = {
    warcry: { name: 'Pokrik', dur: 6, cd: 30 },
  };
  // kúzla: hráč ťukne na kúzlo a potom na miesto na bojisku (salva má vlastné nabíjanie volleyCd)
  const SPELLS = {
    volley:    { name: 'Šípová salva', tech: 'volley',    cdKey: 'volleyT' },
    fireball:  { name: 'Ohnivá guľa',  tech: 'fireball',  cdKey: 'fireCd', cd: 22, R: 18 },
    freeze:    { name: 'Mráz',         tech: 'freeze',    cdKey: 'freezeCd', cd: 30, R: 26, dur: 2.5 },
    lightning: { name: 'Blesk',        tech: 'lightning', cdKey: 'boltCd', cd: 18, reach: 34 },
    // paladin
    warcry:    { name: 'Pokrik',       cdKey: 'cryCd',    cd: 30, instant: true },
    shield:    { name: 'Svätý štít',   cdKey: 'shieldCd', cd: 26, R: 60, dur: 4, instant: true },
    heal:      { name: 'Uzdravenie',   cdKey: 'healCd',   cd: 24, instant: true, R: 60 },
    // čarodejka
    firewall:  { name: 'Ohnivá stena', cdKey: 'fwCd',     cd: 24, dur: 5, w: 44 },
    teleport:  { name: 'Teleport',     cdKey: 'tpCd',     cd: 16, R: 28 },
    // náčelník orkov
    rage:      { name: 'Zúrivosť',     cdKey: 'rageCd',   cd: 26, instant: true, dur: 6, R: 60 },
    roar:      { name: 'Rev',          cdKey: 'roarCd',   cd: 18, instant: true, R: 34 },
    axe:       { name: 'Vrhnutá sekera', cdKey: 'axeCd',  cd: 12, range: 100 },
    // hrobový kráľ (nemŕtvi)
    curse:     { name: 'Kliatba hrobu', cdKey: 'curseCd', cd: 20, dur: 6, R: 24 },
    guard:     { name: 'Hrobová stráž', cdKey: 'guardCd', cd: 24, instant: true, dur: 12, n: 4 },
    dread:     { name: 'Kráľovský des', cdKey: 'dreadCd', cd: 40, instant: true, R: 72, fear: 1.2, hold: 2.5 },
    // šaman orkov
    totem:     { name: 'Totem duchov', cdKey: 'totemCd',  cd: 24, dur: 8, R: 32 },
    poison:    { name: 'Jedový mrak',  cdKey: 'poisonCd', cd: 20, dur: 5, R: 20 },
    hex:       { name: 'Zakliatie',    cdKey: 'hexCd',    cd: 22, R: 26 },
    // pán duchov (nemŕtvi)
    swarm:     { name: 'Roj duchov',   cdKey: 'swarmCd',  cd: 18, instant: true, n: [5, 8, 10, 13], dmg: 24, splash: 8 }, // počet duchov podľa špeciálneho rozšírenia
    drain:     { name: 'Vysatie duše', cdKey: 'drainCd',  cd: 22, R: 24, dur: 3 },
    undying:   { name: 'Návrat z hrobu', cdKey: 'undyCd', cd: 0, passive: true }, // pasívna: spustí sa sama, keď pán duchov padne (raz za vlnu)
    // rytierka smrti
    reap:      { name: 'Žatva',        cdKey: 'reapCd',   cd: 12, instant: true, R: 24 },
    oath:      { name: 'Prísaha za hrobom', cdKey: 'oathCd', cd: 40, instant: true, dur: 10, imm: 3 },
    banner:    { name: 'Čierny prápor', cdKey: 'bannerCd', cd: 24, dur: 8, R: 32 },
    // medvedí vojvoda
    charge:    { name: 'Nápor',        cdKey: 'chargeCd', cd: 14, range: 90 },
    hide:      { name: 'Medvedia koža', cdKey: 'hideCd',  cd: 22, instant: true, dur: 6, R: 40 },
    feast:     { name: 'Vojvodova hostina', cdKey: 'feastCd', cd: 24, instant: true, dur: 8 },
    // vodca karavány (púštni)
    sand:      { name: 'Piesočná búrka', cdKey: 'sandCd', cd: 20, dur: 5, R: 26 },
    bless:     { name: 'Požehnanie slnka', cdKey: 'blessCd', cd: 26, instant: true, dur: 6, R: 50 },
    wrath:     { name: 'Hnev slnka',   cdKey: 'wrathCd',  cd: 36, instant: true, R: 72, n: 5 },
    // púštny golem
    stomp:     { name: 'Dupot',        cdKey: 'stompCd',  cd: 16, instant: true, R: 36 },
    stone:     { name: 'Kamenné telo', cdKey: 'stoneCd',  cd: 24, instant: true, dur: 6, R: 44 },
    sink:      { name: 'Pohltenie pieskom', cdKey: 'sinkCd', cd: 22, dur: 4, R: 24 },
    // šakalí mág
    eye:       { name: 'Krvavé oko',   cdKey: 'eyeCd',    cd: 20, dur: 6, R: 24 },
    judge:     { name: 'Váženie srdca', cdKey: 'judgeCd', cd: 30, instant: true, R: 60 },
    chain:     { name: 'Krvavý lúč',   cdKey: 'chainCd',  cd: 16, instant: true, R: 80, n: 5 },
    // elfský kráľ
    gale:      { name: 'Listový víchor', cdKey: 'galeCd', cd: 20, range: 125, R: 15 },
    moon:      { name: 'Mesačná čepeľ', cdKey: 'moonCd',  cd: 26, instant: true, dur: 8, reach: 70 },
    rebirth:   { name: 'Znovuzrodenie', cdKey: 'rebirthCd', cd: 32, instant: true, dur: 10, R: 56 },
    // strážca hája
    roots:     { name: 'Koreňová vlna', cdKey: 'rootsCd', cd: 18, range: 95, hold: 2.5 },
    thorns:    { name: 'Tŕnistá kôra', cdKey: 'thornsCd', cd: 24, instant: true, dur: 8 },
    grasp:     { name: 'Objatie hája', cdKey: 'graspCd',  cd: 26, instant: true, R: 62 },
    // lesná lovkyňa
    fan:       { name: 'Vejár šípov',  cdKey: 'fanCd',    cd: 14, range: 115, n: 7 },
    snare:     { name: 'Tŕňová pasca', cdKey: 'snareCd',  cd: 13, R: 20, hold: 3, max: 3 },
    hunt:      { name: 'Lovecký inštinkt', cdKey: 'huntCd', cd: 28, instant: true, dur: 7 },
  };
  // zúrivosť: zasiahnutí orkovia a náčelník útočia o 50 % rýchlejšie (kratšie čakanie medzi údermi), ale dostávajú o 20 % viac
  const rageMul = u => (u.rageT > 0 ? 1 / 1.5 : 1) * (u.soupT > 0 ? SOUP.haste : 1); // zúrivosť, polievka trpasličieho kuchára
  const CURSE_MUL = 1.3, CURSE_SLOW = 0.65; // kliatba hrobu: +30 % zranenia, chôdza a údery na 65 %
  const spellMax = id => id === 'volley' ? volleyCd() : SPELLS[id].passive ? 1 : spCd(id); // pasívna: 1 = už použitá v tejto vlne
  const spellPow = () => 1 + 0.15 * (diffM(st.mission) - 1); // kúzla silnejú s misiou, aby stačili na tuhšiu hordu
  const mineGold = b => (20 + 12 * (b.lvl - 1)) * (1 + 0.06 * perk('mines'));
  const chapelHeal = b => 4 * (1 + 0.4 * (b.lvl - 1)) * (1 + 0.08 * perk('helpers'));
  const trapStun = b => (2.5 + 0.5 * (b.lvl - 1)) * (1 + 0.06 * perk('traps'));
  const craftRate = b => 6 * (1 + 0.5 * (b.lvl - 1)) * (1 + 0.08 * perk('helpers')); // remeselník opraví toľko zdravia za sekundu
  // pomocníci: z kaplnky mních (lieči rytierov a kráľa), z dielne remeselník (opravuje budovy);
  // z každej budovy vždy len jeden – ďalší vyjde až keď ho horda zabije
  const HELPERS = {
    chapel:   { spr: 'monk',  hp: 30, spd: 22, rate: b => chapelHeal(b) * 2, col: '#9cd45a' },
    workshop: { spr: 'craft', hp: 36, spd: 22, rate: b => craftRate(b),      col: '#f8d048' },
  };
  const helperKey = b => HELPERS[b.kind] ? b.kind : null;
  const HELPER_RESPAWN = 5;
  // limity stavieb: vojenské budovy a bane podľa úrovne radnice (vojenské spolu, nezáleží na druhu), kaplnky a dielne najviac 3
  const MILITARY = { barracks: 1, range: 1, stables: 1, armory: 1, falconry: 1 };
  const MILITARY_MAX = [0, 4, 5, 6, 7, 8]; // index = úroveň radnice
  const HELPER_MAX = 3;
  const bldLimit = kind => kind === 'ballista' && (PLAY_RACE === 'undead' || PLAY_RACE === 'elf' || PLAY_RACE === 'nordic') ? 1 : MILITARY[kind] ? MILITARY_MAX[Math.min(st.hallLvl, MILITARY_MAX.length - 1)] : kind === 'mine' ? st.hallLvl : HELPERS[kind] ? HELPER_MAX : Infinity;
  const bldCount = kind => st.blds.filter(b => MILITARY[kind] ? MILITARY[b.kind] : b.kind === kind).length;
  const bldFull = kind => bldCount(kind) >= bldLimit(kind);
  function limitMsg(kind) {
    const n = bldLimit(kind), hall = hallName() + ' úr. ' + st.hallLvl + ': ';
    if (MILITARY[kind]) return hall + 'max ' + n + (n === 1 ? ' vojenská budova' : n < 5 ? ' vojenské budovy' : ' vojenských budov');
    if (kind === 'mine') return hall + 'max ' + n + (n === 1 ? ' baňa' : n < 5 ? ' bane' : ' baní');
    return BUILD[kind].short + ': max ' + n;
  }
  const GATE_COST = 20;
  // strelci na hradbách – vylepšujú sa zvlášť od hradby
  const WUNIT = {
    archer:   { name: 'Lukostrelec', spr: 'archer', cost: 40, dmg: 5,  cd: 0.9, range: 72, proj: 'arrow', speed: 180, desc: 'rýchle šípy' },
    crossbow: { name: 'Kušník',      spr: 'knight', cost: 70, dmg: 16, cd: 1.8, range: 92, proj: 'bolt',  speed: 240, desc: 'silná strela, väčší dosah' },
  };
  const uDmg = u => WUNIT[u.type].dmg * (1 + 0.4 * (u.lvl - 1)) * (1 + 0.04 * perk('fletching'));
  const uCd = u => WUNIT[u.type].cd * Math.pow(0.92, u.lvl - 1);
  const uRange = u => WUNIT[u.type].range + 4 * (u.lvl - 1);
  const BUILD_ORDER = ['paving', 'hedge', 'mud', 'tower', 'stake', 'wall', 'pit', 'mine', 'barracks', 'range', 'stables', 'armory', 'falconry', 'pitch', 'mage', 'icetower', 'ballista', 'chapel', 'firepit', 'workshop']; // medvedia pasca vyradená (ostáva len v táboroch hordy)
  const ORC_ORDER = BUILD_ORDER.slice(); ORC_ORDER.splice(ORC_ORDER.indexOf('icetower'), 1); ORC_ORDER.splice(ORC_ORDER.indexOf('mage'), 0, 'icetower'); // za orkov kotol pred totemom
  const ENEMY = {
    goblin:  { spr: 'goblin',  hp: 12,  speed: 24, atk: 4,  atkCd: 0.8, gold: 3,  blood: '#62a03a' },
    orc:     { spr: 'orc',     hp: 32,  speed: 16, atk: 9,  atkCd: 1.0, gold: 6,  blood: '#62a03a' },
    brute:   { spr: 'brute',   hp: 120, speed: 11, atk: 22, atkCd: 1.3, gold: 18, blood: '#62a03a' },
    spider:  { spr: 'brute',   hp: 30,  speed: 30, atk: 8,  atkCd: 0.8, gold: 9,  blood: '#62a03a', size: [16, 11] }, // púštny pavúk: namiesto surovca (tank s 120 životmi) vybehnú SPIDER_PACK malé, rýchle a krehké (foeKind)
    warlord: { spr: 'warlord', hp: 520, speed: 8,  atk: 45, atkCd: 1.5, gold: 90, blood: '#a8482c', boss: true },
    orcKing: { spr: 'orcKing', hp: 2600, speed: 9, atk: 55, atkCd: 1.4, gold: 300, blood: '#a8482c', boss: true, king: true, name: 'Orkský veľkráľ' },
    garcher: { spr: 'garcher', hp: 14,  speed: 20, atk: 6,  atkCd: 1.7, gold: 5,  blood: '#62a03a', ranged: 62 },
    bat:     { spr: 'bat',     hp: 9,   speed: 30, atk: 4,  atkCd: 1.0, gold: 4,  blood: '#4a3460', fly: true },
    ram:     { spr: 'ram',     hp: 170, speed: 9,  atk: 48, atkCd: 1.6, gold: 22, blood: '#6e4422', ram: true },
    shaman:  { spr: 'shaman',  hp: 45,  speed: 12, atk: 5,  atkCd: 1.2, gold: 15, blood: '#62a03a', heals: true },
    wolf:    { spr: 'wolf',    hp: 30,  speed: 40, atk: 9,  atkCd: 0.7, gold: 7,  blood: '#62a03a', cav: true, flank: true },
    bear:    { spr: 'bear',    hp: 150, speed: 22, atk: 24, atkCd: 1.2, gold: 20, blood: '#62a03a', cav: true, charge: true },
    guardian: { spr: 'guardian', hp: 600, speed: 9, atk: 30, atkCd: 1.4, gold: 120, blood: '#c82040', boss: true, guardian: true, title: 'Strážca kryštálu' }, // boss roja: posilňuje roj okolo, sprievod ho chráni, seká viacerých naraz
    acidbomb: { spr: 'acidbomb', hp: 10, speed: 24, atk: 0, atkCd: 9, gold: 4, blood: '#c8e838', bomb: true }, // kyselinová bomba roja (hmyz): dobehne k stavbe či jednotke, nafúkne sa a praskne
    colossus: { spr: 'colossus', hp: 1500, speed: 6, atk: 55, atkCd: 1.8, gold: 220, blood: '#c8e838', boss: true, colossus: true, title: 'Úľový koloss' }, // obor roja: pancier, dupnutie, z úľa vylietajú muchy
    brood:   { spr: 'brood',   hp: 170, speed: 9,  atk: 6,  atkCd: 1.2, gold: 25, blood: '#8aa820', brood: true }, // matka kukiel roja (hmyz): pomaly ide za hordou a kladie vajíčka
    egg:     { spr: 'egg',     hp: 14,  speed: 0,  atk: 0,  atkCd: 9,   gold: 1,  blood: '#c8e838', egg: true }, // vajíčko matky kukiel: o EGG_HATCH s sa z neho vyliahne trubec, dá sa skôr rozbiť
    burrow:  { spr: 'burrow',  hp: 45,  speed: 16, atk: 18, atkCd: 1.0, gold: 10, blood: '#8aa820', burrow: true }, // vrtár roja (hmyz): pred hradbami sa zavŕta, vyhrabe sa pri veži či hrade
    swarm:   { spr: 'fly',     hp: 22,  speed: 40, atk: 4,  atkCd: 0.6, gold: 5,  blood: '#8aa820', fly: true, swarm: true }, // roj múch (hmyz): kŕdeľ letí ponad hradby, jednotlivé strely sa často minú
    shieldb: { spr: 'shieldb', hp: 95,  speed: 10, atk: 14, atkCd: 1.4, gold: 12, blood: '#8aa820', shield: true }, // štítonoš roja (hmyz): tank, štít spredu zachytí strely
    spitter: { spr: 'spitter', hp: 16,  speed: 15, atk: 7,  atkCd: 1.8, gold: 5,  blood: '#8aa820', ranged: 62, acid: true }, // pľuvač roja (hmyz): z diaľky pľuje kyselinu
    drone:   { spr: 'drone',   hp: 14,  speed: 28, atk: 5,  atkCd: 0.7, gold: 3,  blood: '#8aa820', hunt: true }, // trubec roja (hmyz): rýchly, slabý, chodí v kŕdľoch, ide prednostne po jednotkách
    mason:   { spr: 'sapper',  hp: 36,  speed: 22, atk: 0,  atkCd: 0.5, gold: 0,  blood: '#62a03a', mends: true }, // opravár z dielne hradu protivníka (updateMason) – opravuje stavby ako remeselník hráča
    sapper:  { spr: 'sapper',  hp: 16,  speed: 22, atk: 90, atkCd: 0.5, gold: 8,  blood: '#62a03a', sapper: true },
    // obrí bossovia: hrubé pancierovanie (veže, jednotky a kúzla ich len škrabnú), slabina sú obliehacie stroje
    giantRam: { spr: 'giantRam', hp: 1400, speed: 6, atk: 150, atkCd: 2.0, gold: 120, blood: '#6e4422', ram: true, boss: true, giant: true, title: 'Obrí baran' },
    mammoth:  { spr: 'mammoth',  hp: 1500, speed: 7, atk: 40,  atkCd: 1.4, gold: 150, blood: '#62a03a', boss: true, giant: true, howdah: true, title: 'Vojnový mamut' },
  };
  // odkiaľ letí strela strelca hordy: pľuvač roja z rúrky podľa smeru, kam hľadí (spitter8 .mouth), ostatní spred hrude
  const acidMouth = e => { const s = e.d.acid && SPR[foeSpr(e.d.spr, e) + '8']; return s && s[e.face8 == null ? 2 : e.face8].mouth || { dx: 0, dy: -8 }; };
  const HUNT_R = 70; // lovec (trubec roja) si všimne jednotku či hrdinu do tejto vzdialenosti
  const GIANT_ARMOR = 0.3, GIANT_SIEGE = 1.6; // násobok poškodenia obra: bežné zásahy / obliehacie stroje
  // obri v misiách: { misia: { vlna: [druhy] } } – v 5. vlne nahradia vojvodcu, v 10. prídu popri ňom
  const GIANTS = { 7: { 10: ['giantRam'] }, 8: { 5: ['giantRam'], 10: ['mammoth'] }, 9: { 5: ['mammoth'], 10: ['giantRam', 'mammoth'] }, 10: { 5: ['giantRam', 'mammoth'] } };

  const lvlMul = (b, k) => 1 + k * (b.lvl - 1);
  const iceMage = b => b.kind === 'mage' && b.mode === 'ice' && !isElf() && !isNordic(); // ohnivá veža prepnutá na ľadový plameň
  // duchová veža nemŕtvych stojí na mieste smolnej veže (druh pitch), ale strieľa po svojom: ďaleko, po jednom, vysatím života
  const isSpirit = b => b.kind === 'pitch' && PLAY_RACE === 'undead';
  const SPIRIT_DEF = { range: 76, dmg: 11, cd: 1.6 };
  // zvonica smrti nemŕtvych (na mieste ohnivej veže, od 3. úrovne a TH3): zvon vyšle tyrkysovú vlnu – nepriatelia v dosahu cúvnu od strachu a chvíľu stoja; zraní málo
  const isBell = b => b.kind === 'mage' && PLAY_RACE === 'undead';
  const BELL_DEF = { range: 44, dmg: 4, cd: 8, fear: 0.7, hold: 1.1 }; // oslabené (2026-12-08): dosah 60 -> 44, zvoní každých 8 s namiesto 5 // fear = cúvanie (s), hold = státie (s); bossovia a obri kratšie
  // kostnica nemŕtvych (na mieste balisty, len TH5, nevylepšuje sa): nestrieľa – okolo hradu premení zem na mŕtvu a kto na nej padne, vstane ako kostlivec
  const isOssuary = b => b.kind === 'ballista' && PLAY_RACE === 'undead';
  const OSSUARY = { max: 14, hp: 28, dmg: 3, spd: 20, rise: 0.9 }; // max = najviac kostlivcov naraz
  const OSSUARY_DEF = { range: 10 * T, dmg: 0, cd: 1 }; // dosah = polomer zamorenej pôdy okolo kostnice (hrad lvl5 má zónu 7 radov – kruh siaha aspoň 3 polia za ňu)
  // hadia veža púštnych (na mieste smolnej veže, od TH2): kobra pľuje jed na jedného nepriateľa – jed sa na ňom hromadí (najviac 5×) a pomaly ho zabíja
  const isCobra = b => b.kind === 'pitch' && isDesert();
  const COBRA_DEF = { range: 70, dmg: 6, cd: 1.1, stack: 5, dur: 4, dps: 0.35 }; // dps = podiel poškodenia za sekundu na jednu vrstvu jedu
  // koreňová veža elfov (na mieste smolnej veže, od TH2): pod nepriateľmi vyrazí zo zeme húština konárov – kto cez ňu ide, má polovičnú rýchlosť; zraní málo
  const isRoot = b => b.kind === 'pitch' && isElf();
  const ROOT_DEF = { range: 58, dmg: 5, cd: 5, R: 14, hold: 3 }; // R = polomer húštiny, hold = ako dlho stojí (s), rastie s úrovňou
  const rootHold = b => ROOT_DEF.hold + 0.3 * (b.lvl - 1);
  // svetlušková veža elfov (na mieste ohnivej veže, od TH3): roj svetlušiek vyletí na najhustejšiu skupinu (aj na letcov), drží sa jej,
  // páli každého v sebe a označí ho – označený dostáva o FLY_MARK väčšie poškodenie od všetkého
  const isFirefly = b => b.kind === 'mage' && isElf();
  const FIREFLY_DEF = { range: 72, dmg: 7, cd: 6, R: 13, hold: 4 }; // dmg = poškodenie za sekundu, hold = ako dlho roj svieti na mieste (s)
  const FLY_MARK = 0.2, FLY_SPD = 95;
  const flyHold = b => FIREFLY_DEF.hold + 0.3 * (b.lvl - 3);
  // veža jari elfov (na mieste balisty, od TH5, najviac jedna, nevylepšuje sa): zem v dosahu zozelenie a rozkvitne, vlastní vojaci a hrdina sa na nej liečia;
  // keď ju nepriateľ zbúra, tlaková vlna zraní a odhodí všetkých nepriateľov v dosahu
  const isSpring = b => b.kind === 'ballista' && isElf();
  const SPRING_DEF = { range: 10 * T, dmg: 0, cd: 1, heal: 0.025, king: 0.012, wave: 60, push: 16 }; // heal / king = podiel zdravia za sekundu, wave = poškodenie vlny (rastie so silou hordy); dosah ako kostnica nemŕtvych
  // obelisk života púštnych (na mieste ohnivej veže, od TH3): neútočí – lieči vojakov a hrdinu v okolí a pomaly opravuje blízke stavby
  const isAnkh = b => b.kind === 'mage' && isDesert();
  const ANKH_DEF = { range: 46, dmg: 0, cd: 1, heal: 5, repair: 4 }; // heal / repair = zdravie za pulz (raz za sekundu), rastie s úrovňou
  // zrkadlová veža púštnych (na mieste balisty, od TH5, nevylepšuje sa): zlatý svetelný lúč na jedného nepriateľa – čím dlhšie svieti na ten istý cieľ, tým viac berie
  const isMirror = b => b.kind === 'ballista' && isDesert();
  const MIRROR_DEF = { range: 112, dmg: 5, cd: 0.25, ramp: 0.6, max: 6 }; // dmg = zásah každých cd s na začiatku; násobok rastie o ramp za sekundu až na max (po ~8 s)
  const mirrorMul = b => Math.min(MIRROR_DEF.max, 1 + MIRROR_DEF.ramp * (b.beamTime || 0));
  // kušová veža trpaslíkov (na mieste strážnej): ťažšia a pomalšia strela, ktorá prebodne nepriateľa a letí na ďalšieho za ním
  const isCrossbow = b => b.kind === 'tower' && isNordic();
  const CROSSBOW_DEF = { range: 82, dmg: 11, cd: 1.5, speed: 215, pierce: 0.6, reach: 44 }; // pierce = podiel poškodenia pre druhého, reach = ako ďaleko za prvým ešte zasiahne
  // taviaca veža trpaslíkov (na mieste smolnej, od TH2): vyleje roztavený kov na najhustejšiu skupinu, na zemi ostane žeravá mláka – kto v nej stojí, horí
  const isFoundry = b => b.kind === 'pitch' && isNordic();
  const FOUNDRY_DEF = { range: 58, dmg: 7, cd: 4, R: 10, hold: 3.2, burn: 0.8 }; // burn = podiel poškodenia za sekundu v mláke
  const moltenHold = b => FOUNDRY_DEF.hold + 0.3 * (b.lvl - 2);
  // runová veža trpaslíkov (na mieste ohnivej, od TH3): otrasie zemou okolo seba – zraní a omráči všetkých na zemi; koho už omráčila, toho RUNE_REST sekúnd len zraní
  const isRune = b => b.kind === 'mage' && isNordic();
  const RUNE_DEF = { range: 48, dmg: 9, cd: 5.5, stun: 1.2 }, RUNE_REST = 4;
  const runeStun = b => RUNE_DEF.stun + 0.15 * (b.lvl - 3);
  // veľké delo trpaslíkov (na mieste balisty, od TH5, najviac jedno, nevylepšuje sa): delo sa otočí na najhustejšiu skupinu a vystrelí výbušnú guľu; obrov a bossov zraní viac
  const isCannon = b => b.kind === 'ballista' && isNordic();
  const CANNON_DEF = { range: 160, dmg: 62, cd: 5.5, R: 20, big: 1.5, aim: 1, turn: 0.09 }; // big = násobok na veľkých, aim = koľko s pred výstrelom začne mieriť, turn = s na pootočenie o osminu
  const CANNON_MUZ = [[6.5, -6.5], [4.5, -4], [0, -3.5], [-4.5, -4], [-6.5, -6.5], [-4.5, -11], [0, -12.5], [4.5, -11]]; // ústie hlavne v 8 smeroch od spodku točne
  const bDef = b => isCannon(b) ? CANNON_DEF : isCrossbow(b) ? CROSSBOW_DEF : isFoundry(b) ? FOUNDRY_DEF : isRune(b) ? RUNE_DEF : iceMage(b) ? BUILD.icetower : isSpirit(b) ? SPIRIT_DEF : isBell(b) ? BELL_DEF : isOssuary(b) ? OSSUARY_DEF : isCobra(b) ? COBRA_DEF : isRoot(b) ? ROOT_DEF : isFirefly(b) ? FIREFLY_DEF : isSpring(b) ? SPRING_DEF : isAnkh(b) ? ANKH_DEF : isMirror(b) ? MIRROR_DEF : BUILD[b.kind]; // hodnoty streľby (sila, rýchlosť, dosah)
  const bDmg = b => (isTreb(b) ? TREB.dmg : 1) * bDef(b).dmg * lvlMul(b, 0.4) * (SHOOTERS[b.kind] ? 1 + 0.04 * perk('fletching') : 1) * (TRAPS[b.kind] ? 1 + 0.06 * perk('traps') : 1) * (b.spec ? SPECS[b.spec].dmg : 1);
  // trebuchet (balista za orkov): 1,5× dosah, 1,6× sila, ~2,2× pomalší, nevylepšuje sa
  const TREB = { range: 1.5, dmg: 1.6, cd: 2.2, splash: 22 };
  const isTreb = b => b.kind === 'ballista' && BUILD_RACE === 'orc';
  // trebuchet po výstrele (b.fired 0.9 → 0): protiváha padne a rameno vymrští balvan (snímky 1–3), rameno chvíľu hore, potom sa pomaly vráti (3 → 1)
  const trebSpr = b => { const F = OBSPR.trebFrames; if (!F) return OBSPR.ballistaFired; const e = 0.9 - b.fired; return F[e < 0.1 ? 1 : e < 0.2 ? 2 : b.fired > 0.3 ? 3 : b.fired > 0.15 ? 2 : 1]; };
  const fixedKind = k => !!BUILD[k].fixed || (k === 'ballista' && (BUILD_RACE === 'orc' || PLAY_RACE === 'undead' || PLAY_RACE === 'desert' || PLAY_RACE === 'elf' || PLAY_RACE === 'nordic')); // koly, trebuchet, kostnica a zrkadlová veža sa nevylepšujú
  const bCd = b => (isTreb(b) ? TREB.cd : 1) * bDef(b).cd * Math.pow(0.92, b.lvl - 1) * (b.spec ? SPECS[b.spec].cd : 1) / (1 + 0.03 * perk('reload'));
  const bRange = b => (isTreb(b) ? TREB.range : 1) * (bDef(b).range + 4 * (b.lvl - 1) + (b.spec ? SPECS[b.spec].range : 0)) * (1 + 0.02 * perk('lookouts'));
  const bMaxHp = b => Math.round((BUILD[b.kind].hp || 1) * lvlMul(b, 0.35) * (b.kind === 'wall' ? 1 + WALL_LINK * (b.nb || 0) : 1) * (1 + 0.06 * perk('carpenters')));
  const bUpCost = b => { // skok o viac úrovní (orkské hradby) stojí ako všetky kroky spolu
    let c = 0; for (let l = b.lvl, n = nextLvl(b.kind, b.lvl); l < n; l++) c += Math.pow(1.6, l - 1);
    return Math.round(BUILD[b.kind].cost * 0.9 * c * (1 - 0.04 * perk('architects')));
  };
  const GOB_PER_LVL = 3; // goblinov s nožíkom vyjde z baraku trikrát viac (úr. 1 = 3, úr. 2 = 6 …)
  const knightCap = b => b.lvl * (unitOf(b) === 'gob' ? GOB_PER_LVL : 1); // z vojenskej budovy vyjde naraz toľko vojakov, aká je jej úroveň
  const knightEvery = b => Math.max(3, 7 - 0.8 * (b.lvl - 1)) * (1 - 0.04 * perk('recruits'));
  // lukostrelci zo strelnice: menej zdravia, strieľajú z diaľky (aj na netopiere), držia sa za rytiermi
  const archerCap = b => b.lvl;
  const archerEvery = b => Math.max(4, 8 - 0.8 * (b.lvl - 1)) * (1 - 0.04 * perk('recruits'));
  const archerHp = b => 28 * lvlMul(b, 0.3) * (1 + 0.05 * perk('drill'));
  const archerDmg = b => (isElf() ? ELF_ARCHER.dmg : isNordic() ? DWARF.bowDmg : 1) * 5 * lvlMul(b, 0.4) * (1 + 0.04 * perk('fletching'));
  const ARCHER_RANGE = 64, ARCHER_CD = 1.1;
  const ELF_ARCHER = { range: 80, dmg: 0.9, hp: 0.9, twin: 3 }; // elfský lukostrelec: najväčší dostrel, každý tretí výstrel sú dva šípy; o kúsok slabší šíp aj zdravie
  const archReach = () => isElf() ? ELF_ARCHER.range : ARCHER_RANGE;
  const ARCHER_PRIO = e => e.d.fly || e.d.heals || e.d.sapper;            // lukostrelci: najprv letci, šamani a podkopníci
  const RIDER_PRIO = e => e.d.ranged || e.d.heals || e.d.sapper;          // jazdci: strelci, šamani, podkopníci
  const SPEAR_REACH = 15, SPEAR_VS_CAV = 3, RIDER_CHARGE = 2, CHARGE_RUN = 30;
  // orkský surovec (miesto kopijníka): dôjde k nepriateľovi, napriahne sa a udrie kyjom – úder omráči; potom chvíľu oddychuje
  // (nebije súvisle ako ostatní), preto je jeden úder silnejší
  const BRUTE_CD = 2.2, BRUTE_MUL = 2.4, BRUTE_STUN = 1.4, BRUTE_REACH = 9;
  const isBrute = u => u.ktype === 'spear' && isOrc();
  // elfský glejvár (miesto kopijníka): široký sek zasiahne aj ďalších nepriateľov pred ním, na jazdu má dvojnásobok
  const GLAIVE = { hp: 0.8, reach: 20, side: 0.6, cav: 2, t: 0.26 };
  const isGlaive = u => u.ktype === 'spear' && isElf();
  // trpaslíci: pomalšia, no najodolnejšia armáda. Štítonošovi uberú strely len polovicu; berserker (miesto kopijníka) bojuje zblízka
  // a čím je zranenejší, tým rýchlejšie seká; kušostrelec strieľa pomalšie, no silnejšie a strela preletí aj do druhého nepriateľa
  const DWARF = { shieldHp: 1.2, shieldSpd: 22, arrow: 0.5, bersHp: 1.05, bersDmg: 1.2, bersSpd: 25, rage: 0.5, bowHp: 1.2, bowDmg: 1.4, bowCd: 1.45, bowSpd: 21, pierce: 0.6, ramHp: 1.2, ramSpd: 36 };
  const GOAT_HIT = { stun: 1.4, r: 10 }; // jazdec na baranovi: náraz po rozbehu omráči cieľ aj toho, kto stojí tesne pri ňom
  const SOUP = { every: 1.5, serve: 1.2, fly: 0.3, haste: 0.8, t: 5, r: 12 }; // kuchár: porcia polievky každých every s vylieči zraneného a jemu aj susedom do r na t s zrýchli údery (čas medzi údermi × haste)
  const HARD = { t: 4, mul: 0.7 };                       // kováč: opravovaná stavba je ešte t s spevnená (dostane len 70 % poškodenia)
  const HELI = { hp: 1.5, spd: 38, cd: 2.4, dmg: 2.2, r: 13, fall: 0.38, alt: 9, load: 0.9 }; // vrtuľník: bomba každých cd s zraní všetkých na zemi do r; load = koľko s po zhodení je pod ním prázdno
  const isBerserk = u => u.ktype === 'spear' && isNordic();
  const furyMul = u => 1 - DWARF.rage * (1 - Math.max(0, Math.min(1, u.hp / u.max))); // čas medzi sekmi: zdravý 1×, takmer mŕtvy polovičný
  const dwarfKt = ktype => !isNordic() ? null : ktype === 'knight' ? { hp: DWARF.shieldHp, dmg: 1, spd: DWARF.shieldSpd } : ktype === 'spear' ? { hp: DWARF.bersHp, dmg: DWARF.bersDmg, spd: DWARF.bersSpd } : ktype === 'rider' ? { hp: DWARF.ramHp, spd: DWARF.ramSpd } : null; // namiesto hodnôt z KTYPES
  const archCd = () => ARCHER_CD * (isNordic() ? DWARF.bowCd : 1);
  const knightHp = b => 40 * lvlMul(b, 0.3) * (1 + 0.05 * perk('drill'));
  const knightDmg = b => 6 * lvlMul(b, 0.35) * (1 + 0.05 * perk('drill'));
  const hallMax = () => Math.round((400 + 200 * (st.hallLvl - 1)) * (1 + 0.06 * perk('foundations')));
  const hallUpCost = () => Math.round(110 * Math.pow(1.7, st.hallLvl - 1) * (1 - 0.04 * perk('architects'))); // lacnejšie – radnica odomyká aj úrovne stavieb
  // stavebná zóna podľa úrovne radnice: [stĺpce, riadky] vrátane radnice (3 × 2 dole v strede); párna šírka má stĺpec navyše vpravo
  const ZONE_SIZE = [[7, 4], [7, 5], [9, 5], [9, 6], [9, 7]];
  const zoneSize = () => ZONE_SIZE[Math.max(1, Math.min(ZONE_SIZE.length, st.hallLvl || 1)) - 1];
  const zoneRows = () => zoneSize()[1];
  const zoneCol0 = () => Math.max(0, G.hc0 + 1 - Math.floor((zoneSize()[0] - 1) / 2)); // stred zóny = stredný stĺpec radnice
  const zoneCol1 = () => Math.min(G.cols, zoneCol0() + zoneSize()[0]); // za posledným stĺpcom zóny
  const ZONE_MAX_ROWS = Math.max(...ZONE_SIZE.map(z => z[1]));
  const kingMax = () => 120 * heroDef().hp * (1 + 0.3 * (st.hallLvl - 1)) * attrMul('hp');
  const kingDmg = () => 12 * heroDef().dmg * (1 + 0.3 * (st.hallLvl - 1)) * attrMul('str');
  const volleyDmg = () => (6 + 4 * (st.volleyLvl - 1));
  const volleyCd = () => Math.max(2, 5 - 0.25 * (st.volleyLvl - 1)) * abilCd('volley');

  // ---- Kráľovská sieň: trvalé bonusy za hviezdy (netýkajú sa hrdinov) ----
  // každý bonus má 9 úrovní: 3 za medené hviezdy, potom 3 za strieborné a 3 za zlaté (1 úroveň = 1 hviezda);
  // per = účinok jednej úrovne, sign = '+' / '−'
  const PERKS = [
    { id: 'treasury',    name: 'Pokladnica',        what: 'štartové zlato v misii',                      per: 5, sign: '+', icon: 'coin' },
    { id: 'loot',        name: 'Korisť',            what: 'zlato za porazených nepriateľov',             per: 4, sign: '+', icon: 'coin' },
    { id: 'mines',       name: 'Bohaté žily',       what: 'zlato zo zlatých baní',                       per: 6, sign: '+', icon: 'mine' },
    { id: 'dealers',     name: 'Výkupcovia',        what: 'zlato z predaja stavieb (základ 50 %)',       per: 4, sign: '+', icon: 'coin' },
    { id: 'masons',      name: 'Kamenári',          what: 'cena hradieb a brán',                         per: 5, sign: '−', icon: 'gate' },
    { id: 'architects',  name: 'Stavitelia',        what: 'cena vylepšení stavieb a radnice',            per: 4, sign: '−', icon: 'workshop' },
    { id: 'foundations', name: 'Pevné základy',     what: 'zdravie radnice',                             per: 6, sign: '+', icon: 'hall' },
    { id: 'carpenters',  name: 'Tesári',            what: 'zdravie všetkých stavieb',                    per: 6, sign: '+', icon: 'wall' },
    { id: 'fletching',   name: 'Ostré hroty',       what: 'poškodenie veží a strelcov',                  per: 4, sign: '+', icon: 'tower' },
    { id: 'lookouts',    name: 'Vyhliadky',         what: 'dosah veží',                                  per: 2, sign: '+', icon: 'ballista' },
    { id: 'reload',      name: 'Rýchle nabíjanie',  what: 'rýchlosť streľby veží',                       per: 3, sign: '+', icon: 'mage' },
    { id: 'traps',       name: 'Majstri pascí',     what: 'poškodenie a omráčenie z jám, pascí a ostňov', per: 6, sign: '+', icon: 'pit' },
    { id: 'drill',       name: 'Výcvik',            what: 'zdravie a sila vojakov a sokolov',            per: 5, sign: '+', icon: 'barracks' },
    { id: 'recruits',    name: 'Nábor',             what: 'rýchlejšie vysielanie vojakov',               per: 4, sign: '+', icon: 'range' },
    { id: 'helpers',     name: 'Pomocníci',         what: 'liečenie mníchov a opravy remeselníkov',      per: 8, sign: '+', icon: 'chapel' },
    { id: 'siege',       name: 'Obliehací majstri', what: 'zdravie a sila obliehacích strojov',      per: 6, sign: '+', icon: 'u_siegeRam' },
  ];
  const PERK_MAX = 9, PERK_STEP = 3; // 3 úrovne na každý druh hviezd
  const loadJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } };
  const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  // ---- 4 pozície na uloženie: postup každej je pod vlastnou predponou (zvuk je spoločný) ----
  const SLOTS = 9, SLOT_PAGE = 3; // ukladacie pozície: zvitok ukáže 3 naraz, šípky po bokoch (alebo potiahnutie prstom) prepnú na 4–6 a 7–9
  let SLOT = 1, slotLoaded = false; // slotLoaded: údaje hrdinu v pamäti patria pozícii SLOT (pred prvým načítaním nie)
  const slotKey = (n, k) => 'fortward.s' + n + '.' + k;
  const sk = k => slotKey(SLOT, k);
  // jednorazový presun starého postupu (bez pozícií) do pozície 1
  try {
    if (!localStorage.getItem('fortward.slotsReady')) {
      if (!localStorage.getItem(slotKey(1, 'unlocked')) && localStorage.getItem('fortward.unlocked')) {
        for (const k of ['stars', 'perks', 'king', 'unlocked', 'introSeen']) { const v = localStorage.getItem('fortward.' + k); if (v != null) localStorage.setItem(slotKey(1, k), v); }
        localStorage.setItem(slotKey(1, 'race'), JSON.stringify('Ľudia'));
      }
      localStorage.setItem('fortward.slotsReady', '1');
    }
  } catch (e) { }
  // požiadať prehliadač, aby úložisko hry bolo trvalé (pri nedostatku miesta ho potom nezmaže ako prvé)
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }).catch(() => { }); } catch (e) { }
  const meta = { stars: [], perks: {} };
  // ---- trofeje: počítadlá za celú pozíciu a míľniky; získaná trofej sa na mape vyfarbí ----
  const stats = { kills: 0, builds: 0, bosses: 0, orcKings: 0, perfect: 0, maxGold: 0 };
  const ach = {};
  let achSeen = 0; // čas poslednej prezrenej trofeje – novšie sú „neprečítané“
  const ACH = [
    { id: 'blood',    name: 'Prvá krv',          desc: 'Poraz prvého nepriateľa',            icon: 'e_orc',      ok: () => stats.kills >= 1 },
    { id: 'win1',     name: 'Prvé víťazstvo',    desc: 'Dobyj prvý hrad',                    icon: 'hall',       ok: () => st.unlocked >= 2 },
    { id: 'kills100', name: 'Bojovník',          desc: 'Poraz 100 nepriateľov',              icon: 'u_knight',   ok: () => stats.kills >= 100 },
    { id: 'builds50', name: 'Staviteľ',          desc: 'Postav 50 stavieb',                  icon: 'tower',      ok: () => stats.builds >= 50 },
    { id: 'rich',     name: 'Boháč',             desc: 'Maj naraz 1000 zlata',               icon: 'coin',       ok: () => stats.maxGold >= 1000 },
    { id: 'perfect',  name: 'Nedobytná radnica', desc: 'Vyhraj misiu s nepoškodenou radnicou', icon: 'wall',     ok: () => stats.perfect >= 1 },
    { id: 'boss',     name: 'Lovec vojvodcov',   desc: 'Poraz Vojvodcu orkov',               icon: 'e_shaman',   ok: () => stats.bosses >= 1 },
    { id: 'king5',    name: 'Skúsený panovník',  desc: 'Kráľ na úrovni 5',                   icon: 'king',       ok: () => metaOf('king').lvl >= 5 },
    { id: 'stars10',  name: 'Zberateľ hviezd',   desc: 'Získaj 10 hviezd',                   icon: 'star',       ok: () => starsTotal() >= 10 },
    { id: 'half',     name: 'Polovica ostrova',  desc: 'Oslobodi 5 provincií',               icon: 'barracks',   ok: () => st.unlocked >= 6 },
    { id: 'fort',     name: 'Dobyvateľ',         desc: 'Ubráň sa prvému táboru hordy',       icon: 'u_siegeRam', ok: () => st.unlocked >= 7 },
    { id: 'gold3',    name: 'Zlatá koruna',      desc: 'Získaj 3 hviezdy na zlatej úrovni',  icon: 'gem',        ok: () => meta.stars.some(a => a && a[2] >= 3) },
    { id: 'kills1k',  name: 'Postrach hordy',    desc: 'Poraz 1000 nepriateľov',             icon: 'e_bear',     ok: () => stats.kills >= 1000 },
    { id: 'stars30',  name: 'Hviezdny pán',      desc: 'Získaj 30 hviezd',                   icon: 'star',       ok: () => starsTotal() >= 30 },
    { id: 'king10',   name: 'Legendárny kráľ',   desc: 'Kráľ na úrovni 10',                  icon: 'king',       ok: () => metaOf('king').lvl >= 10 },
    { id: 'orcKing',  name: 'Kráľobijca',        desc: 'Poraz orkského veľkráľa',            icon: 'e_orcKing',  ok: () => stats.orcKings >= 1 },
    { id: 'island',   name: 'Pán ostrova',       desc: 'Oslobodi celý ostrov',               icon: 'gate',       ok: () => st.unlocked >= 11 },
  ];
  const achIcon = a => a.icon === 'star' ? UI_ICONS.star : ICONS[a.icon];
  const saveStats = () => saveJSON(sk('stats'), stats);
  // skontroluje míľniky; nové trofeje uloží a oznámi
  function checkAch() {
    const fresh = ACH.filter(a => !ach[a.id] && a.ok());
    if (!fresh.length) return;
    for (const a of fresh) ach[a.id] = Date.now();
    saveJSON(sk('ach'), ach); saveStats();
    if (!$('map').hidden) renderMapBar(); // upozornenie je len odznak na karte Trofeje
  }
  const perk = id => meta.perks[id] || 0;

  // ---- Levelovanie hrdinu: XP za prežité vlny, za každú novú úroveň 2 body do atribútov (ATTRS) ----
  const KING_MAX_LVL = 15;
  // hrdinovia ľudí: kráľ od začiatku, paladin a čarodejka za gemy; do vlny ide vždy len jeden (vyberá sa pred vlnou)
  const HERO_SPD = 1.15; // hrdinovia o kúsok rýchlejší, aby stíhali pešiakom
  const HEROES = {
    king:    { name: 'Kráľ',      spr: 'king',    hp: 1,    dmg: 1,    cd: 0.8, spd: 26, reach: 40, regen: 0.4, xp: 1, powers: ['volley', 'freeze', 'lightning'],
      desc: 'Vyvážený bojovník, mečom zasiahne celú skupinu.' },
    paladin: { name: 'Paladin',   spr: 'paladin', hp: 1.6,  dmg: 0.8,  cd: 1.0, spd: 20, reach: 32, aura: 2.5, regen: 0.8, xp: 0.9, powers: ['warcry', 'shield', 'heal'], price: 300,
      desc: 'Obranca s veľkým zdravím. Drží hordu a lieči rytierov okolo seba.' },
    sorc:    { name: 'Čarodejka', spr: 'sorc',    hp: 0.65, dmg: 1.15, cd: 1.4, spd: 24, range: 72, fem: true, regen: 0.2, xp: 1.2, powers: ['fireball', 'firewall', 'teleport'], price: 300,
      desc: 'Z diaľky strieľa ohnivé strely, aj na netopiere. Vydrží však málo.' },
    // hrdinovia orkov (race: 'orc'); náčelník je kráľ v orkskej podobe (applyRace)
    oshaman: { name: 'Šaman',     spr: 'oshaman', hp: 0.7, dmg: 1.1, cd: 1.35, spd: 24, range: 72, proj: 'spirit', race: 'orc', regen: 0.5, xp: 1.15,
      powers: ['totem', 'poison', 'hex'], price: 300,
      desc: 'Z diaľky metá zelené duchovné strely, aj na sokoly. Lieči orkov totemom, vydrží však málo.' },
    // hrdinovia nemŕtvych (race: 'undead'); hrobový kráľ je kráľ v podobe nemŕtvych
    uwraith: { name: 'Pán duchov', spr: 'uwraith', hp: 0.75, dmg: 1.1, cd: 1.35, spd: 24, range: 72, proj: 'soul', race: 'undead', regen: 0.4, xp: 1.15,
      powers: ['swarm', 'drain', 'undying'], price: 300,
      desc: 'Prízrak bez tváre. Z diaľky metá tyrkysové strely duše, aj na letcov. Reťazami pripúta hordu, vydrží však málo.' },
    udk:     { name: 'Rytierka smrti', spr: 'udk', hp: 1.7, dmg: 0.85, cd: 1.0, spd: 21, reach: 34, race: 'undead', fem: true, regen: 0.7, xp: 0.9,
      powers: ['reap', 'oath', 'banner'], price: 300,
      desc: 'Padlá kráľovná s kosou. Vydrží najviac zo všetkých nemŕtvych a širokým švihom kosí celú hordu.' },
    // hrdinovia púštnych (race: 'desert'); vodca karavány je kráľ v púštnej podobe
    dgolem:  { name: 'Púštny golem', spr: 'dgolem', hp: 2.0, dmg: 1.0, cd: 1.3, spd: 18, reach: 32, race: 'desert', quake: true, regen: 0.7, xp: 0.85,
      powers: ['stomp', 'stone', 'sink'], price: 300,
      desc: 'Oživená socha z pieskovca. Vydrží najviac zo všetkých a každý úder päsťami o zem pošle tlakovú vlnu do celej skupiny okolo.' },
    djackal: { name: 'Šakalí mág', spr: 'djackal', hp: 0.7, dmg: 1.1, cd: 1.35, spd: 24, range: 72, proj: 'red', race: 'desert', regen: 0.4, xp: 1.15,
      powers: ['eye', 'judge', 'chain'], price: 300,
      desc: 'Kúzelník s hlavou šakala. Zdvihne palicu a červený kameň ožiari nepriateľa ďaleko pred ním, aj letcov. Vydrží však málo.' },
    // hrdinovia elfov (race: 'elf'); elfský kráľ je kráľ v podobe elfov
    etree:   { name: 'Strážca hája', spr: 'etree', hp: 1.9, dmg: 1.0, cd: 1.35, spd: 18, reach: 32, race: 'elf', quake: true, leaf: true, regen: 1.0, xp: 0.85,
      powers: ['roots', 'thorns', 'grasp'], price: 300,
      desc: 'Prastarý chodiaci strom. Jeho rany sa samy hoja najrýchlejšie zo všetkých a každý úder konármi o zem zasiahne celú skupinu okolo.' },
    ehunt:   { name: 'Lesná lovkyňa', spr: 'ehunt', hp: 0.65, dmg: 1.05, cd: 1.1, spd: 27, range: 88, proj: 'leaf', race: 'elf', fem: true, regen: 0.4, xp: 1.15,
      powers: ['fan', 'snare', 'hunt'], price: 300,
      desc: 'Najlepšia lukostrelkyňa pralesa. Dostrelí najďalej zo všetkých hrdinov, aj na letcov, a je rýchla na nohách. Vydrží však málo.' },
    obear:   { name: 'Medvedí vojvoda', spr: 'bearlord', hp: 1.8, dmg: 0.85, cd: 1.1, spd: 21, reach: 32, race: 'orc', regen: 0.6, xp: 0.85,
      powers: ['charge', 'hide', 'feast'], price: 300,
      desc: 'Ťažký jazdec na obrnenom medveďovi. Vydrží najviac zo všetkých, nápor rozhádže celú hordu.' },
  };
  const HERO_IDS = Object.keys(HEROES);
  // hrdinovia rasy hráča: za ľudí kráľ, paladin a čarodejka, za orkov náčelník (na mieste kráľa) a orkskí hrdinovia
  const heroIds = () => HERO_IDS.filter(id => id === 'king' || (HEROES[id].race || 'human') === (isOrc() ? 'orc' : isUndead() ? 'undead' : isDesert() ? 'desert' : isElf() ? 'elf' : 'human'));
  const newHeroMeta = () => ({ lvl: 1, xp: 0, attr: {}, use: {}, slots: [null, null, null], sk: {}, abx: {} }); // attr = body v atribútoch, use = koľkokrát hráč schopnosť použil, sk = úrovne schopností
  const kingMeta = newHeroMeta(); // vždy údaje práve nasadeného hrdinu (st.hero); ostatní sú uložení každý zvlášť
  const heroDef = () => HEROES[st.hero] || HEROES.king;
  const heroName = () => heroDef().name;
  const heroFell = () => heroName() + (heroDef().fem ? ' padla' : ' padol');
  const heroKey = id => id === 'king' ? 'king' : 'hero_' + id;
  function loadHeroMeta(id) {
    const m = Object.assign(newHeroMeta(), loadJSON(sk(heroKey(id)), {}));
    if (!Array.isArray(m.slots) || m.slots.length !== 3) m.slots = [null, null, null];
    m.slots = m.slots.map(s => s === 'chains' ? 'undying' : s); // reťaze duší pána duchov nahradil návrat z hrobu
    if (!m.sk || typeof m.sk !== 'object') m.sk = {};
    if (!m.attr || typeof m.attr !== 'object') m.attr = {}; // staré uloženia: bonusy (tal) a body do schopností sa nahradili atribútmi – všetky body sú voľné
    if (!m.use || typeof m.use !== 'object') m.use = {};
    if (!m.abx || typeof m.abx !== 'object') { m.abx = {}; for (const sid in m.sk) { const l = m.sk[sid] || 1; if (l > 1) m.abx[sid] = { cd: Math.floor((l - 1) / 2), pow: Math.ceil((l - 1) / 2), sp: 0 }; } } // staré úrovne: polovica dobíjanie, polovica sila
    delete m.tal; delete m.pending; delete m.offer;
    return m;
  }
  const metaOf = id => id === st.hero ? kingMeta : loadHeroMeta(id);
  const saveMetaOf = (id, m) => saveJSON(sk(heroKey(id)), m);
  // gemy a kúpení hrdinovia patria hráčovi (všetkým pozíciám)
  const GEMS_KEY = 'fortward.gems', HEROES_KEY = 'fortward.heroes';
  const gems = () => loadJSON(GEMS_KEY, 0) || 0;
  // všetci kúpení hrdinovia (oboch rás) – ukladá sa vždy celý zoznam, nikdy len hrdinovia rasy práve hranej pozície
  const boughtHeroes = () => (loadJSON(HEROES_KEY, []) || []).filter(id => typeof id === 'string' && id !== 'king');
  const ownedHeroes = () => ['king'].concat(boughtHeroes().filter(id => HEROES[id] && heroIds().includes(id)));
  const ownsHero = id => ownedHeroes().includes(id);
  // počas vývoja sa hrdinovia odomykajú ručne tlačidlom Odomknúť (zadarmo); cena v gemoch (price) sa zapojí, keď bude obchod
  function buyHero(id) {
    const h = HEROES[id];
    if (!h || ownsHero(id)) return;
    heroesSeen(); // zapamätá doterajších, aby sa leskol len nový
    saveJSON(HEROES_KEY, boughtHeroes().concat(id)); // hrdinovia druhej rasy v zozname ostanú
    AUDIO.play('unlock'); toast(h.name + (h.fem ? ' sa pridala' : ' sa pridal') + ' k tvojim hrdinom');
    updateGems(); if (mapTab === 'heroes') renderHeroes(); if (mapTab === 'shop') renderShop();
  }
  const updateGems = () => { const g = document.querySelector('#gemBox span'); if (g) g.textContent = gems(); };
  // nasadí iného hrdinu (údaje doterajšieho sa uložia)
  function setActiveHero(id) {
    if (!HEROES[id] || !ownsHero(id)) id = 'king';
    if (st.hero && st.hero !== id) saveMetaOf(st.hero, kingMeta);
    st.hero = id; saveJSON(sk('hero'), id);
    const m = loadHeroMeta(id);
    for (const k in kingMeta) delete kingMeta[k];
    Object.assign(kingMeta, m);
    const pw = heroDef().powers; // v slotoch smú byť len schopnosti tohto hrdinu (rasa pozície je už nastavená)
    kingMeta.slots = kingMeta.slots.map(s => pw.includes(s) ? s : null);
    if (ICONS.king) syncHeroIcons();
  }
  // schopnosti hrdinu: 3 sloty, odomknú sa na úrovni 2, 5 a 9; hráč si do slotu vyberie jednu z ponuky
  const KING_SLOT_LVL = [2, 5, 9];
  const POWER_INFO = {
    volley:    { name: 'Šípová salva', desc: 'Dážď šípov na zvolené miesto.', icon: 'sp_volley' },
    freeze:    { name: 'Mráz',         desc: 'Nepriatelia v okolí na pár sekúnd takmer zamrznú.',     icon: 'sp_frost' },
    lightning: { name: 'Blesk',        desc: 'Silný úder do nepriateľa, ktorý ho na 2 s omráči. Špeciál pridá preskok na ďalších.', icon: 'sp_bolt' },
    fireball:  { name: 'Ohnivá guľa',  desc: 'Výbuch zraní hordu v okolí a podpáli ju.',              icon: 'sp_fire' },
    warcry:    { name: 'Pokrik',       desc: 'Na chvíľu posilní a zrýchli hrdinu aj vojakov.',        icon: 'sp_warcry' },
    shield:    { name: 'Svätý štít',   desc: 'Vlna okolo paladina rozžiari budovy aj radnicu v dosahu – kým sa lesknú, sú nezraniteľné.', icon: 'sp_shield' },
    heal:      { name: 'Uzdravenie',   desc: 'Ihneď vylieči paladina a rytierov okolo neho.',           icon: 'sp_heal' },
    firewall:  { name: 'Ohnivá stena', desc: 'Pás ohňa na zvolenom mieste podpáli každého, kto ním prejde.', icon: 'sp_firewall' },
    teleport:  { name: 'Teleport',     desc: 'Čarodejka sa premiestni na zvolené miesto, zraní a omráči nepriateľov okolo a hneď sa vráti k radnici.', icon: 'sp_teleport' },
    rage:      { name: 'Zúrivosť',     desc: 'Náčelník a orkovia okolo neho na 6 s útočia o 50 % rýchlejšie, ale dostávajú o 20 % viac poškodenia.', icon: 'sp_rage' },
    roar:      { name: 'Rev',          desc: 'Nepriatelia okolo náčelníka odletia preč a na chvíľu ostanú omráčení.', icon: 'sp_roar' },
    axe:       { name: 'Vrhnutá sekera', desc: 'Sekera letí k zvolenému miestu a späť – každého na ceste zasiahne dvakrát.', icon: 'sp_axe' },
    curse:     { name: 'Kliatba hrobu', desc: 'Nepriatelia na zvolenom mieste sú 6 s prekliati: pomalší a od všetkého dostávajú o 30 % väčšie zranenie.', icon: 'sp_curse' },
    guard:     { name: 'Hrobová stráž', desc: 'Okolo kráľa sa zo zeme vyhrabú 4 kostlivci a 12 s bojujú za neho, potom sa rozpadnú.', icon: 'sp_guard' },
    dread:     { name: 'Kráľovský des', desc: 'Kráľ zapichne meč do zeme – vlna strachu zaženie nepriateľov v širokom okruhu späť a na chvíľu stuhnú.', icon: 'sp_dread' },
    totem:     { name: 'Totem duchov', desc: 'Šaman zapichne totem, ktorý 8 s lieči orkov aj náčelníka okolo seba.', icon: 'sp_totem' },
    poison:    { name: 'Jedový mrak',  desc: 'Zelený mrak na zvolenom mieste zraňuje každého v ňom a spomaľuje ho.', icon: 'sp_poison' },
    hex:       { name: 'Zakliatie',    desc: 'Nepriateľa v dosahu natrvalo premení na netopiera, ktorý sa pridá k orkom a napáda svojich. Špeciál zakľaje viacerých.', icon: 'sp_hex' },
    swarm:     { name: 'Roj duchov',   desc: 'Z pána duchov vybehne roj duchov (5, s rozšíreniami 8, 10 a 13) a každý sa sám vrhne na najbližšieho nepriateľa. Pri náraze zraní aj tých okolo.', icon: 'sp_swarm' },
    drain:     { name: 'Vysatie duše', desc: 'Lúč 3 s vysáva život najsilnejšiemu nepriateľovi na zvolenom mieste a čo mu vezme, vráti hradu.', icon: 'sp_drain' },
    sand:      { name: 'Piesočná búrka', desc: 'Víchor piesku na zvolenom mieste 5 s oslepuje a spomaľuje každého v ňom, aj letcov, a obrusuje ich.', icon: 'sp_sand' },
    bless:     { name: 'Požehnanie slnka', desc: 'Slnko ožiari vodcu a vojakov okolo neho: vylieči ich a 6 s dostávajú o 30 % menšie poškodenie.', icon: 'sp_bless' },
    wrath:     { name: 'Hnev slnka',   desc: 'Z neba udrie päť slnečných lúčov do najsilnejších nepriateľov okolo vodcu – zrania ich a zapália.', icon: 'sp_wrath' },
    stomp:     { name: 'Dupot',        desc: 'Golem dupne a zem sa otrasie: veľká tlaková vlna zraní nepriateľov okolo, odhodí ich a na chvíľu omráči (bossov len krátko).', icon: 'sp_stomp' },
    stone:     { name: 'Kamenné telo', desc: 'Golem stvrdne na kameň: 6 s dostáva o 60 % menšie poškodenie a nepriatelia okolo sa musia biť s ním.', icon: 'sp_stone' },
    eye:       { name: 'Krvavé oko',   desc: 'Nad zvoleným miestom sa otvorí červené oko: nepriatelia pod ním dostávajú 6 s o 40 % väčšie poškodenie od všetkých.', icon: 'sp_eye' },
    judge:     { name: 'Váženie srdca', desc: 'Mág odváži srdcia nepriateľov okolo seba: oslabených (pod 30 % života) hneď skolí, ostatných zraní. Bossov len zraní.', icon: 'sp_judge' },
    chain:     { name: 'Krvavý lúč',   desc: 'Z kameňa vyrazí červený lúč, ktorý preskočí na päť nepriateľov za sebou, aj na letcov, a každého zraní.', icon: 'sp_chain' },
    sink:      { name: 'Pohltenie pieskom', desc: 'Na zvolenom mieste sa otvorí tekutý piesok: 4 s drží nepriateľov na zemi na mieste, nemôžu útočiť a piesok ich drví (bossov len spomalí).', icon: 'sp_sink' },
    gale:      { name: 'Listový víchor', desc: 'Vír listov sa valí od kráľa cez zvolené miesto, reže každého v ceste, aj letcov, a menších nepriateľov odnesie so sebou. Bossov len spomalí.', icon: 'sp_gale' },
    moon:      { name: 'Mesačná čepeľ', desc: 'Na 8 s sa kráľov meč rozžiari: každý úder vyšle letiaci kosák mesačného svetla, ktorý prejde cez všetkých nepriateľov v rade.', icon: 'sp_moon' },
    rebirth:   { name: 'Znovuzrodenie', desc: 'Vojaci okolo kráľa dostanú na 10 s semienko života: kto padne, hneď raz vstane s polovicou zdravia.', icon: 'sp_rebirth' },
    roots:     { name: 'Koreňová vlna', desc: 'Od strážcu k zvolenému miestu vyrazí zo zeme rad koreňov, aj popod hradby. Prebodnú každého na zemi a 2,5 s ho držia na mieste (bossov len krátko).', icon: 'sp_roots' },
    thorns:    { name: 'Tŕnistá kôra', desc: 'Strážcovi na 8 s narastú tŕne: dostáva o 35 % menšie poškodenie a kto ho udrie zblízka, zraní sa vlastnou ranou.', icon: 'sp_thorns' },
    grasp:     { name: 'Objatie hája', desc: 'Korene pritiahnu nepriateľov z okolia rovno k strážcovi, zrania ich a za každého chyteného ho trochu vyliečia. Cez hradby ich neprevlečú, bossov len spomalia.', icon: 'sp_grasp' },
    fan:       { name: 'Vejár šípov',  desc: 'Lovkyňa vystrelí smerom k zvolenému miestu sedem žiariacich šípov naraz. Každý prestrelí všetkých v ceste, aj letcov.', icon: 'sp_fan' },
    snare:     { name: 'Tŕňová pasca', desc: 'Na zvolené miesto nastraží pascu. Keď na ňu stúpi nepriateľ, zo zeme vyrazia tŕne, zrania celú skupinu a 3 s ju držia (bossov len krátko). Naraz môžu čakať tri pasce.', icon: 'sp_snare' },
    hunt:      { name: 'Lovecký inštinkt', desc: 'Na 7 s strieľa lovkyňa viac ako dvakrát rýchlejšie a každý šíp sa odrazí na ďalšieho nepriateľa.', icon: 'sp_hunt' },
    undying:   { name: 'Návrat z hrobu', desc: 'Pasívna – spustí sa sama. Keď Pán duchov padne, hneď vstane, ale do konca vlny dostáva dvojnásobné poškodenie. Raz za vlnu.', icon: 'sp_undying' },
    reap:      { name: 'Žatva',        desc: 'Rytierka švihne kosou dookola, zraní všetkých okolo seba a za každého zasiahnutého sa trochu vylieči.', icon: 'sp_reap' },
    oath:      { name: 'Prísaha za hrobom', desc: 'Na 10 s nemôže padnúť: rana, ktorá by ju zabila, ju nechá stáť a na 3 s je nezraniteľná.', icon: 'sp_oath' },
    banner:    { name: 'Čierny prápor', desc: 'Zapichne prápor na zvolené miesto – vojaci a hrdina okolo neho dostávajú 8 s o 40 % menšie poškodenie.', icon: 'sp_banner' },
    charge:    { name: 'Nápor',        desc: 'Vojvoda sa rozbehne k zvolenému miestu, zraní každého na ceste, odhodí ho nabok a omráči.', icon: 'sp_charge' },
    hide:      { name: 'Medvedia koža', desc: 'Vojvoda a všetky jeho jednotky na bojisku dostávajú 6 s o polovicu menej poškodenia.', icon: 'sp_hide' },
    feast:     { name: 'Vojvodova hostina', desc: 'Na 8 s udiera vojvoda o 30 % silnejšie a každým úderom sa lieči.', icon: 'sp_feast' },
  };
  const slotOpen = i => kingMeta.lvl >= KING_SLOT_LVL[i];
  const spellOn = id => kingMeta.slots.some((s, i) => s === id && slotOpen(i));
  const kingUp = () => !!(st.king && !st.king.dead); // schopnosti hrdinu (kúzla, pokrik) idú len kým žije
  const emptySlots = () => kingMeta.slots.filter((s, i) => !s && slotOpen(i)).length;
  // ---- atribúty hrdinu: každý hrdina má vlastné základy (HEROES: hp, dmg, cd, spd, reach/range, regen, xp); za každú novú
  // úroveň dostane 2 body, hráč ich vkladá do atribútov (najviac ATTR_MAX do jedného) a každý bod atribút hneď zlepší ----
  const ATTR_MAX = 10, ATTR_PER_LVL = 2;
  const ATTRS = [
    { id: 'hp',    name: 'Zdravie',        per: 0.10, desc: '+10 % za bod' },
    { id: 'str',   name: 'Sila',           per: 0.08, desc: '+8 % za bod' },
    { id: 'aspd',  name: 'Rýchlosť útoku', per: 0.04, desc: '+4 % za bod' },
    { id: 'move',  name: 'Rýchlosť',       per: 0.05, desc: '+5 % za bod' },
    { id: 'regen', name: 'Regenerácia',    per: 0.3,  desc: '+0,3 % zdravia/s za bod' },
    { id: 'learn', name: 'Učenlivosť',     per: 0.10, desc: '+10 % XP za bod' },
  ];
  const attr = (id, m) => ((m || kingMeta).attr || {})[id] || 0;
  const attrDef = id => ATTRS.find(a => a.id === id);
  const attrMul = id => id === 'aspd' ? 1 - attrDef(id).per * attr(id) : 1 + attrDef(id).per * attr(id); // aspd: kratšia pauza medzi údermi
  const heroRegen = () => (heroDef().regen || 0) + attrDef('regen').per * attr('regen'); // % zdravia za sekundu
  const heroXpMul = () => (heroDef().xp || 1) * attrMul('learn');
  const attrSpent = m => ATTRS.reduce((a, d) => a + attr(d.id, m), 0); // body zo zrušených atribútov (dosah) sa vrátia
  const attrFree = m => { m = m || kingMeta; return Math.max(0, (m.lvl - 1) * ATTR_PER_LVL + (landDone('north') ? 1 : 0) - attrSpent(m)); }; // Severná krajina: +1 bod
  const kingXpNeed = l => 60 + 40 * (l - 1);
  const saveKing = () => saveMetaOf(st.hero || 'king', kingMeta);
  // úrovne schopností (1–10): schopnosť sa vylepšuje sama tým, ako ju hráč používa (ABIL_USES); každá úroveň mierne zvýši silu (+8 %)
  // alebo trvanie (+5 %) a skráti nabíjanie (−3 %) – na úrovni 10 je to +72 % sily / +45 % trvania a −27 % nabíjania
  const ABIL_MAX = 30, ABIL_SPEC = [10, 20, 30]; // špeciálne rozšírenie sa sprístupní na úrovni 10, 20 a 30
  const abilLvl = (id, m) => ((m || kingMeta).sk || {})[id] || 1;
  // rozšírenia schopnosti (m.abx[id]): cd = rýchlejšie dobíjanie, pow = sila (či trvanie), sp = špeciál (0–3)
  const abx = (id, m) => ((m || kingMeta).abx || {})[id] || { cd: 0, pow: 0, sp: 0 };
  const ABX_CD = 0.035, ABX_POW = 0.06, ABX_DUR = 0.05;
  const abilPow = id => 1 + ABX_POW * abx(id).pow;
  const abilDur = id => 1 + ABX_DUR * abx(id).pow;
  const abilCd = id => Math.max(0.45, 1 - ABX_CD * abx(id).cd);
  const spT = id => abx(id).sp; // počet špeciálnych rozšírení
  const abilPending = (id, m) => { const x = abx(id, m); return Math.max(0, abilLvl(id, m) - 1 - x.cd - x.pow - x.sp); }; // nevybrané rozšírenia
  const specAvail = (id, m) => ABIL_SPEC.filter(l => abilLvl(id, m) >= l).length - abx(id, m).sp; // sprístupnené a ešte nevzaté špeciály
  // špeciálne rozšírenia: 'R' = väčší dosah účinku (+25 % za stupeň), inak vlastný účinok
  const SPEC = {
    volley:    { k: 'R', name: 'Širšia salva',      txt: t => 'salva pokryje o ' + 25 * t + ' % väčšie územie' },
    fireball:  { k: 'R', name: 'Väčší výbuch',      txt: t => 'výbuch o ' + 25 * t + ' % širší' },
    freeze:    { k: 'R', name: 'Ľadová búrka',      txt: t => 'mráz zasiahne o ' + 25 * t + ' % väčšie územie' },
    lightning: { name: 'Reťazový blesk',            txt: t => 'blesk zasiahne ' + (1 + t) + (t ? ' nepriateľov' : ' nepriateľa') },
    warcry:    { name: 'Bojový šialenec',           txt: t => 'údery počas pokriku ×' + (1.8 + 0.2 * t).toFixed(1).replace('.', ',') },
    shield:    { k: 'R', name: 'Svätá klenba',      txt: t => 'štít chráni o ' + 25 * t + ' % ďalej' },
    heal:      { k: 'R', name: 'Svätý kruh',        txt: t => 'lieči o ' + 25 * t + ' % ďalej' },
    firewall:  { k: 'R', name: 'Dlhá stena',        txt: t => 'stena o ' + 25 * t + ' % dlhšia' },
    teleport:  { k: 'R', name: 'Rázová vlna',       txt: t => 'omráči o ' + 25 * t + ' % ďalej' },
    rage:      { k: 'R', name: 'Krik hordy',        txt: t => 'zúrivosť zasiahne o ' + 25 * t + ' % ďalej' },
    roar:      { k: 'R', name: 'Hrom',              txt: t => 'rev odhodí o ' + 25 * t + ' % ďalej' },
    axe:       { k: 'R', name: 'Ďaleký hod',        txt: t => 'sekera letí o ' + 25 * t + ' % ďalej' },
    curse:     { k: 'R', name: 'Šíriaca sa kliatba', txt: t => 'kliatba zasiahne o ' + 25 * t + ' % väčšie územie' },
    guard:     { name: 'Kostená légia',             txt: t => 'vstane ' + (4 + t) + ' kostlivcov' },
    dread:     { k: 'R', name: 'Ozvena hrobu',      txt: t => 'des zasiahne o ' + 25 * t + ' % ďalej' },
    totem:     { k: 'R', name: 'Mocný totem',       txt: t => 'totem lieči o ' + 25 * t + ' % ďalej' },
    poison:    { k: 'R', name: 'Hustý mrak',        txt: t => 'mrak o ' + 25 * t + ' % väčší' },
    hex:       { name: 'Hromadné zakliatie',        txt: t => 'zaklína ' + (1 + t) + (t ? ' nepriateľov' : ' nepriateľa') },
    swarm:     { name: 'Hostina duchov',            txt: t => 'vybehne ' + SPELLS.swarm.n[Math.min(3, t)] + ' duchov' },
    drain:     { name: 'Hladná duša',               txt: t => 'vysáva o ' + 25 * t + ' % dlhšie' },
    undying:   { name: 'Pevná duša',                txt: t => 'po návrate dostáva ×' + (2 - 0.25 * t).toFixed(2).replace(/0$/, '').replace('.', ',') + ' poškodenia' },
    reap:      { k: 'R', name: 'Široká kosa',       txt: t => 'žatva siaha o ' + 25 * t + ' % ďalej' },
    oath:      { name: 'Večná prísaha',             txt: t => 'nezraniteľná ' + (3 + t) + ' s' },
    banner:    { k: 'R', name: 'Vysoký prápor',     txt: t => 'prápor chráni o ' + 25 * t + ' % ďalej' },
    charge:    { k: 'R', name: 'Dlhý nápor',        txt: t => 'nápor o ' + 25 * t + ' % dlhší' },
    hide:      { name: 'Kamenná koža',              txt: t => 'zastaví ' + (50 + 10 * t) + ' % poškodenia' },
    sand:      { k: 'R', name: 'Púštny víchor',     txt: t => 'búrka zasiahne o ' + 25 * t + ' % väčšie územie' },
    bless:     { name: 'Slnečný pancier',           txt: t => 'zastaví ' + (30 + 5 * t) + ' % poškodenia' },
    wrath:     { name: 'Slnečný dážď',              txt: t => 'udrie ' + (5 + t) + ' lúčov' },
    stomp:     { k: 'R', name: 'Ťažký dupot',       txt: t => 'vlna dosiahne o ' + 25 * t + ' % ďalej' },
    stone:     { name: 'Žulové telo',               txt: t => 'zastaví ' + (60 + 5 * t) + ' % poškodenia' },
    eye:       { k: 'R', name: 'Široké oko',        txt: t => 'oko vidí o ' + 25 * t + ' % väčšie územie' },
    judge:     { name: 'Prísny sudca',              txt: t => 'skolí nepriateľov pod ' + (30 + 5 * t) + ' % života' },
    chain:     { name: 'Dlhý lúč',                  txt: t => 'lúč preskočí na ' + (5 + t) + ' nepriateľov' },
    sink:      { k: 'R', name: 'Hlbšie piesky',     txt: t => 'piesok pohltí o ' + 25 * t + ' % väčšie územie' },
    gale:      { k: 'R', name: 'Búrka hája',        txt: t => 'víchor o ' + 25 * t + ' % širší a letí ďalej' },
    moon:      { name: 'Spln',                      txt: t => 'kosák zraní za ' + (60 + 15 * t) + ' % kráľovho úderu' },
    rebirth:   { name: 'Silné semienko',            txt: t => 'vojak vstane s ' + (50 + 10 * t) + ' % zdravia' },
    roots:     { k: 'R', name: 'Hlboké korene',     txt: t => 'korene siahajú o ' + 25 * t + ' % ďalej' },
    thorns:    { name: 'Ostré tŕne',                txt: t => 'tŕne vrátia ' + (60 + 20 * t) + ' % rany' },
    grasp:     { k: 'R', name: 'Náruč pralesa',     txt: t => 'korene chytia o ' + 25 * t + ' % ďalej' },
    fan:       { name: 'Plný tulec',                txt: t => 'vystrelí ' + (7 + 2 * t) + ' šípov naraz' },
    snare:     { k: 'R', name: 'Rozľahlé tŕnie',    txt: t => 'tŕne zasiahnu o ' + 25 * t + ' % väčšie okolie' },
    hunt:      { name: 'Ostrý odraz',               txt: t => 'odrazený šíp zraní za ' + (50 + 15 * t) + ' % výstrelu' },
    feast:     { name: 'Krvilačnosť',               txt: t => 'lieči sa ' + (50 + 25 * t) + ' % zo zásahu' },
  };
  // kúzlo so špeciálom: väčší dosah (R, šírka steny, dĺžka hodu či náporu)
  const spellSpec = id => { const b = SPELLS[id], S = SPEC[id], f = 1 + 0.25 * spT(id); if (!S || S.k !== 'R' || f === 1) return b;
    return Object.assign({}, b, b.R ? { R: b.R * f } : {}, b.w ? { w: b.w * f } : {}, b.range ? { range: b.range * f } : {}); };
  const cryDmg = () => CRY_DMG + 0.2 * spT('warcry');
  const spCd = id => SPELLS[id].cd * abilCd(id);
  // koľko použití treba na ďalšiu úroveň schopnosti: z 1 na 2 tri, potom vždy o jedno viac (na úroveň 10 spolu 63 použití)
  const abilNeed = l => 2 + Math.floor(l / 3); // z 1 na 2 dve použitia, každé tri úrovne o jedno viac (na úroveň 30 spolu 183)
  const abilUsesTo = l => { let n = 0; for (let k = 1; k < l; k++) n += abilNeed(k); return n; }; // použitia od začiatku po úroveň l
  // schopnosť použitá: pripočíta použitie, pri dosiahnutí ďalšej úrovne sa schopnosť vylepší (aj počas boja)
  function abilityUsed(id) {
    const m = kingMeta; m.use[id] = (m.use[id] || 0) + 1;
    let l = abilLvl(id);
    if (m.use[id] < abilUsesTo(l)) m.use[id] = abilUsesTo(l) + 1; // staré uloženie s úrovňou bez použití: pokračuje od jej začiatku
    while (l < ABIL_MAX && m.use[id] >= abilUsesTo(l + 1)) l++;
    if (l > abilLvl(id)) { m.sk[id] = l; spellLevelFx(id); AUDIO.play('upgrade'); if (st.phase !== 'battle') heroViews(); } // rozšírenie si hráč vyberie na karte hrdinu
    saveKing();
  }
  // čo schopnosť s úrovňou zlepšuje: sila (pow) a/alebo trvanie (dur); nabíjanie sa skracuje vždy
  const ABIL_FX = { volley: 'pow', freeze: 'dur', lightning: 'pow', fireball: 'pow', warcry: 'dur', shield: 'dur', heal: 'pow', firewall: 'pow dur', teleport: 'pow',
    rage: 'dur', roar: 'pow', axe: 'pow', curse: 'dur', guard: 'pow dur', dread: 'dur', totem: 'dur', poison: 'pow dur', hex: 'pow', charge: 'pow', hide: 'dur', feast: 'dur', swarm: 'pow', drain: 'pow dur', undying: 'pow', reap: 'pow', oath: 'dur', banner: 'dur', sand: 'pow dur', bless: 'dur', wrath: 'pow', stomp: 'pow', stone: 'dur', sink: 'pow dur', eye: 'dur', judge: 'pow', chain: 'pow', gale: 'pow', moon: 'dur', rebirth: 'dur', roots: 'pow dur', thorns: 'dur', grasp: 'pow', fan: 'pow', snare: 'pow dur', hunt: 'dur' };
  // hrdina má čo robiť (vybrať bonus, schopnosť, minúť bod) – jeho panel v HUD pri stavaní žiari
  const heroTodo = () => emptySlots() > 0 || (attrFree() > 0 && ATTRS.some(a => attr(a.id) < ATTR_MAX)) || kingMeta.slots.some(sid => sid && abilPending(sid) > 0);
  function gainKingXp(n) {
    if (kingMeta.lvl >= KING_MAX_LVL) return 0;
    n = Math.round(n * heroXpMul()); // učenlivosť hrdinu
    kingMeta.xp += n;
    while (kingMeta.lvl < KING_MAX_LVL && kingMeta.xp >= kingXpNeed(kingMeta.lvl)) { kingMeta.xp -= kingXpNeed(kingMeta.lvl); kingMeta.lvl++; }
    if (kingMeta.lvl >= KING_MAX_LVL) kingMeta.xp = 0;
    saveKing();
    return n;
  }
  // každá misia má 3 úrovne: medená → strieborná → zlatá; ďalšia sa odomkne až za 3 hviezdy na predošlej
  const TIERS = [
    { name: 'Medená',     col: '#e0905a', hi: '#f8c08a', hp: 1,    extra: 0, xp: 1 },
    { name: 'Strieborná', col: '#c8ccd8', hi: '#ffffff', hp: 1.3,  extra: 2, xp: 1.4 },
    { name: 'Zlatá',      col: '#f8d048', hi: '#fff070', hp: 1.65, extra: 4, xp: 1.8 },
  ];
  const starsOf = (m, t) => (meta.stars[m - 1] || [])[t] || 0;
  const tierOpen = (m, t) => t === 0 ? m <= st.unlocked : starsOf(m, t - 1) >= 3;
  const starSpan = (n, t) => '<span style="color:' + TIERS[t].col + '">' + '★'.repeat(n) + '</span><i>' + '★'.repeat(3 - n) + '</i>';
  const starsTotal = () => meta.stars.reduce((a, b) => a + (b || []).reduce((x, y) => x + (y || 0), 0), 0);
  // hviezdy sa míňajú podľa druhu: úrovne 1–3 bonusu stoja medené, 4–6 strieborné, 7–9 zlaté (každá 1 hviezdu)
  const tierStars = t => meta.stars.reduce((a, b) => a + ((b || [])[t] || 0), 0);
  const tierSpent = t => Object.values(meta.perks).reduce((a, l) => a + Math.max(0, Math.min(PERK_STEP, l - PERK_STEP * t)), 0);
  const tierFree = t => tierStars(t) - tierSpent(t);
  const starsFree = () => [0, 1, 2].reduce((a, t) => a + Math.max(0, tierFree(t)), 0);
  const starsFor = ratio => ratio >= 0.8 ? 3 : ratio >= 0.4 ? 2 : 1;
  const costOf = kind => kind === 'wall' ? Math.max(4, Math.round(BUILD.wall.cost * (1 - 0.05 * perk('masons')) * (landDone('long') ? 0.9 : 1))) : BUILD[kind].cost; // Dlhý ostrov: hradby −10 %
  const gateCost = () => Math.max(6, Math.round(GATE_COST * (1 - 0.05 * perk('masons'))));
  const sellShare = () => 0.5 + 0.04 * perk('dealers'); // koľko z vloženého zlata vráti predaj

  const HALL = { hall: true };
  const st = {
    phase: 'title', hero: 'king', wave: 0, gold: 0, hallLvl: 1, hallHp: 400, volleyLvl: 1, volleyT: 0, bolts: [],
    blds: [], occ: [], paving: {}, dist: null, enemies: [], soldiers: [], king: null,
    proj: [], eproj: [], drops: [], parts: [], texts: [], marks: [],
    spawnQ: [], spawnT: 0, speed: 1, shake: 0, best: 0, boss: null,
    tool: null, sel: null, soldierN: 0,
  };
  // postup na mape: unlocked = najvyššia odomknutá misia (11 = ostrov oslobodený)
  Object.assign(st, { mission: 1, unlocked: 1, mapSel: 1, mapAnim: null, tech: techFor(1) });
  // ---- Výskum: 5 kariet podľa úrovne hradu (I–V). Hráč kupuje výskumy za zlatky z truhlice; karta N+1 sa otvorí, keď má
  // vyskúmané všetky povinné výskumy karty N (opt = nepovinný). Prvý výskum karty je hrad danej úrovne, ostatné až po ňom.
  // V misii sa dá stavať / vylepšovať len to, čo je vyskúmané A na čo má hrad (radnica) v misii dosť vysokú úroveň (= číslo karty).
  // Položka: [druh, úroveň (0 = bez úrovne), cena, nepovinné, len pre rasu] – od 2026-11-18 sú všetky výskumy povinné
  const RES_DEF = [
    [['hall', 1, 0], ['tower', 1, 0], ['wall', 1, 0], ['pit', 1, 80], ['wallArcher', 0, 120], ['paving', 0, 40], ['mine', 1, 120], ['pitch', 1, 120, 0, 'orc|undead'], ['barracks', 1, 120]], // jedový kotol za orkov má aj 1. úroveň (treba ju vyskúmať, povinná ako všetky výskumy); baňa: každý hrad (TH1–5) odomyká jednu jej úroveň
    [['hall', 2, 400], ['tower', 2, 150], ['pitch', 2, 200], ['wall', 2, 150, 0, 'human|undead'], ['mine', 2, 200], ['workshop', 1, 200], ['pit', 2, 120], ['barracks', 2, 200], ['range', 1, 200]],
    [['hall', 3, 900], ['tower', 3, 300], ['pitch', 3, 300], ['mage', 3, 450], ['wall', 3, 300], ['firepit', 1, 250], ['pit', 3, 220],
      ['barracks', 3, 300], ['range', 2, 300], ['hedge', 0, 150, 0, 'human|orc'], ['mine', 3, 300], ['workshop', 2, 300], ['chapel', 1, 400],
      ['siegeRam', 0, 450], ['spear', 0, 350], ['gobknife', 0, 250, 0, 'orc'], ['stables', 1, 450]], // stajne od karty III (2026-12-12)
    [['hall', 4, 1800], ['tower', 4, 550], ['pitch', 4, 550], ['mage', 4, 650], ['ice', 0, 400, 0, 'human'], ['wall', 4, 500, 0, 'human|undead'], ['pit', 4, 350], ['firepit', 2, 400],
      ['barracks', 4, 500], ['stables', 2, 500], ['stables', 3, 550], ['range', 3, 550], ['range', 4, 500],
      ['falconry', 1, 700], ['falconry', 2, 500], ['falconry', 3, 550], ['mine', 4, 450], ['workshop', 3, 450], ['chapel', 2, 500], ['siegeCat', 0, 800]],
    [['hall', 5, 3200], ['tower', 5, 900], ['pitch', 5, 900], ['mage', 5, 1000], ['ballista', 1, 1200], ['wall', 5, 800], ['pit', 5, 550], ['firepit', 3, 600],
      ['barracks', 5, 900], ['range', 5, 900], ['stables', 4, 800], ['stables', 5, 900], ['falconry', 4, 800], ['falconry', 5, 900],
      ['mine', 5, 700], ['workshop', 4, 700], ['chapel', 3, 800]],
  ];
  const RES = []; // všetky položky: { id, kind, lvl, cost, opt, c (karta 1–5) }
  RES_DEF.forEach((card, ci) => card.forEach(([kind, lvl, cost, opt, race]) => RES.push({ id: kind + (lvl || ''), kind, lvl, cost, opt: !!opt, c: ci + 1, race })));
  const DESERT_SKIP = new Set(['wall2', 'wall3', 'wall5', 'ice', 'hedge']); // púštni majú len 2 podoby hradieb (DW1, DW2): úroveň 1 a 4, vylepšia sa raz; ľadový plameň ani živý plot nemajú
  const resOn = r => !(isDesert() && DESERT_SKIP.has(r.id)) && !((isElf() || isNordic()) && r.id === 'ice') && /* svetlušková ani runová veža sa na ľad neprepína */ (!r.race || r.race.split('|').includes(isDesert() || isElf() || isNordic() ? 'human' : landRace())); // púštni stavajú ako ľudia, majú teda ľudské výskumy // výskum len pre niektoré rasy ('orc|undead'; goblin s nožíkom len za orkov)
  const RES_BY = Object.fromEntries(RES.map(r => [r.id, r]));
  st.res = new Set(); // vyskúmané (kúpené) položky; zadarmo (cena 0) platia vždy
  const resHas = id => !!RES_BY[id] && (RES_BY[id].cost === 0 || st.res.has(id));
  // druh stavby → druh vo výskume: za orkov je jedový kotol na mieste smolnej veže a bahno na mieste živého plota; zbrojnica ide s kasárňami
  const resKindOf = kind => kind === 'icetower' && isOrc() ? 'pitch' : kind === 'mud' ? 'hedge' : kind === 'armory' ? 'barracks' : kind;
  const resLevels = kind => RES.filter(r => r.kind === resKindOf(kind) && r.lvl > 0 && resOn(r)).sort((a, b) => a.lvl - b.lvl);
  // najvyššia vyskúmaná úroveň druhu (úrovne idú za sebou); 0 = nevyskúmané
  const resLvl = kind => { let l = 0; for (const r of resLevels(kind)) { if (!resHas(r.id)) break; l = r.lvl; } return l; };
  const resMax = kind => { const L = resLevels(kind); return L.length ? L[L.length - 1].lvl : MAX_LVL; }; // najvyššia úroveň druhu v hre
  // ďalšia úroveň stavby: orkské hradby majú len 3 podoby (úr. 1 → 3 → 5, odomknú sa s TH1, TH3, TH5)
  const nextLvl = (kind, l) => { const n = resLevels(kind).find(r => r.lvl > l); return n ? n.lvl : l + 1; };
  const dispLvl = (kind, l) => kind === 'wall' && isOrc() ? Math.ceil(l / 2) : kind === 'wall' && isDesert() ? (l >= 4 ? 2 : 1) : kind === 'mage' && (isOrc() || isDesert()) ? Math.max(1, l - 2) : kind === 'pitch' && isDesert() ? Math.max(1, l - 1) : l; // číslo úrovne, ako ho vidí hráč
  const resMin = kind => { const L = resLevels(kind); return L.length ? L[0].lvl : 1; };                    // úroveň, na ktorej sa stavba stavia (smolná veža 2, ohnivá 3)
  // najvyššia úroveň stavby v tejto misii: vyskúmaná a zároveň na ňu stačí úroveň hradu
  function kindCap(kind) {
    const L = resLevels(kind);
    if (!L.length) return st.hallLvl;
    let cap = 0;
    for (const r of L) { if (!resHas(r.id) || r.c > st.hallLvl) break; cap = r.lvl; }
    return cap;
  }
  // položka výskumu, ktorá stojí za odomknutím (stavby, strelca na hradbách, režimu, stroja); null = nie je vo výskume
  function resItemOf(id) {
    if (id === 'icetower' && !isOrc()) return RES_BY.ice;
    if (id === 'armory') return RES_BY.spear;
    if (/^lvl\d$/.test(id)) return RES_BY['hall' + id[3]];
    if (id === 'gate' || id === 'stake') return RES_BY.wall1;
    const k = resKindOf(id);
    return RES_BY[k] || resLevels(k)[0] || null;
  }
  const has = id => { const r = resItemOf(id); return id === 'stake' ? isOrc() : (isUndead() && NO_UNDEAD.has(id)) || (isDesert() && NO_DESERT.has(id)) || ((isElf() || isNordic()) && id === 'icetower') ? false : r ? resHas(r.id) : st.tech.has(id); }; // nemŕtvi nemajú živý plot
  const needHall = id => { const r = resItemOf(id); return r ? r.c : 1; };          // úroveň hradu, ktorú vec v misii potrebuje
  const open = id => has(id) && (isAssault() || st.hallLvl >= needHall(id));     // dá sa práve teraz v misii použiť (pri útoku na hrad radnica nie je)
  const hallWord = () => isOrc() ? 'pevnosť' : isDesert() ? 'chrám' : isElf() ? 'strom' : 'hrad';
  // meno hlavnej budovy v textoch: radnica ľudí (aj nemŕtvych), pevnosť orkov, chrám slnka púštnych
  const hallName = () => isOrc() ? 'Pevnosť' : isDesert() ? 'Chrám slnka' : isElf() ? 'Kráľovský strom' : isNordic() ? 'Kráľovská sieň' : 'Radnica';
  const hallAcc = () => isOrc() ? 'pevnosť' : isDesert() ? 'chrám slnka' : isElf() ? 'kráľovský strom' : isNordic() ? 'kráľovskú sieň' : 'radnicu'; // 4. pád (vylepšiť …)
  const hallFell = () => isOrc() ? 'Pevnosť padla!' : isDesert() ? 'Chrám slnka padol!' : isElf() ? 'Kráľovský strom padol!' : isNordic() ? 'Kráľovská sieň padla!' : 'Radnica padla!';
  // karta výskumu je otvorená, keď sú vyskúmané všetky povinné výskumy predošlej karty
  const resCardOpen = c => c <= 1 || RES.every(r => r.c !== c - 1 || r.opt || !resOn(r) || resHas(r.id));
  // prečo sa položka nedá kúpiť (null = dá sa)
  function resBlock(r) {
    if (!resCardOpen(r.c)) return 'Najprv dokonči kartu ' + ROMAN[r.c - 1];
    if (r.kind !== 'hall' && !resHas('hall' + r.c)) return 'Najprv vyskúmaj ' + hallWord() + ' ' + r.c;
    const prev = resLevels(r.kind).filter(q => q.lvl < r.lvl).pop(); // predošlá úroveň (orkské hradby preskakujú 2 a 4)
    if (prev && !resHas(prev.id)) return 'Najprv vyskúmaj úroveň ' + dispLvl(r.kind, prev.lvl);
    return null;
  }
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const saveRes = () => saveJSON(sk('research'), [...st.res]);
  // načítanie pozície: hráč, ktorý hral pred zavedením výskumu, dostane vyskúmané všetko po úroveň, ktorú už mal odomknutú postupom
  function loadRes() {
    const v = loadJSON(sk('research'), null);
    st.res = new Set(Array.isArray(v) ? v.filter(id => RES_BY[id]) : []);
    if (st.res.has('pitch2') && !st.res.has('pitch1')) st.res.add('pitch1'); // kotol 1 pribudol neskôr – kto má 2. úroveň, má aj 1.
    if (!Array.isArray(v) && st.unlocked > 1) {
      let l = 1; while (l < MAX_LVL && st.unlocked >= LVL_FROM_OLD[l + 1]) l++;
      for (const r of RES) if (r.c <= l && r.cost) st.res.add(r.id);
      saveRes();
    }
  }
  const LVL_FROM_OLD = [0, 1, 2, 4, 6, 9]; // pôvodné odomykanie úrovní podľa misie (len na prevod starých pozícií)
  // novinky: odomknutá stavba / vylepšenie / hrdina, na ktoré hráč ešte neťukol – jeho karta a záložka sa lesknú
  const SHINE_TECH = { gate: 1, wallArcher: 1, spec: 1, lvl2: 1, lvl3: 1, lvl4: 1, lvl5: 1 };
  let seenNew = [];
  function loadSeen() { // prvé spustenie: všetko doteraz odomknuté berie ako videné, lesknú sa až ďalšie novinky;
    // úplne nový hráč (len 1. misia) má ako novinky aj všetky stavby z prvej misie, aby sa s nimi zoznámil
    seenNew = loadJSON(sk('seenNew'), null);
    if (!Array.isArray(seenNew)) {
      seenNew = Object.keys(BUILD).concat(Object.keys(SHINE_TECH), Object.keys(RES_BY)).filter(id => has(id) && (st.unlocked > 1 || !BUILD[id]));
      saveJSON(sk('seenNew'), seenNew);
    }
  }
  const isNew = id => (!!BUILD[id] || !!SHINE_TECH[id] || !!RES_BY[id]) && has(id) && !seenNew.includes(id);
  function markSeen(id) { if (seenNew.includes(id)) return; seenNew.push(id); saveJSON(sk('seenNew'), seenNew); }
  // čo hráč už videl zamknuté (zámok v stavebnom paneli) – len pri tom sa po odomknutí zámok otvorí; vec dostupná od začiatku len zabliká
  let lockSeen = null;
  const lockSeenSet = () => lockSeen || (lockSeen = new Set(loadJSON(sk('lockSeen'), [])));
  function markLocked(id) { if (!id) return; const L = lockSeenSet(); if (L.has(id)) return; L.add(id); saveJSON(sk('lockSeen'), [...L]); }
  // novo odomknutý hrdina (pre celý účet)
  const HEROES_SEEN_KEY = 'fortward.heroesSeen';
  function heroesSeen() {
    let v = loadJSON(HEROES_SEEN_KEY, null);
    if (!Array.isArray(v)) { v = ownedHeroes(); saveJSON(HEROES_SEEN_KEY, v); }
    return v;
  }
  const heroIsNew = id => ownsHero(id) && !heroesSeen().includes(id);
  function markHeroSeen(id) { const v = heroesSeen(); if (!v.includes(id)) { v.push(id); saveJSON(HEROES_SEEN_KEY, v); } }
  // karta novinky v paneli: raz neónovo modro zabliká vo vnútri rámu; ak sa panel medzitým prekreslí,
  // zablikanie na novej karte plynule pokračuje (záporné oneskorenie) a potom sa už neopakuje
  const FLASH_MS = 2800, flashedNew = new Map();
  function flashIf(el, on, id, seen) {
    if (!el || !on) return el;
    el.addEventListener('click', seen, true);
    const now = performance.now();
    if (!flashedNew.has(id)) { // po dobliknutí je novinka videná a jej záložka sa prestane lesknúť
      flashedNew.set(id, now);
      setTimeout(() => { seen(); refreshTabShine(); }, FLASH_MS);
    }
    const age = now - flashedNew.get(id);
    if (age < FLASH_MS) {
      el.classList.add('newFlash'); el.querySelector('.face').style.animationDelay = (-age) + 'ms';
      const pic = el.querySelector('.pic');
      if (pic && age < 1100 && lockSeenSet().has(id)) { // zámok, ktorý tu doteraz bol, sa otvorí a odletí – hráč vidí, čo sa práve odomklo
        const fx = document.createElement('img'); fx.className = 'unlockFx'; fx.src = FINE_ICONS.lockOpen; fx.alt = '';
        fx.style.animationDelay = (-age) + 'ms'; pic.appendChild(fx);
      }
    }
    return el;
  }
  // lesk (.shine): dráha prúžku siaha za pravý okraj prvku a dĺžka cyklu rastie so šírkou – každý prvok prejde celý
  // a rovnakým tempom (na dlhšom ho vidieť dlhšie); prepočíta sa pri každom prebehnutí (prvok mohol zmeniť šírku)
  function fitShine(el) {
    const w = el.offsetWidth;
    if (!w) return;
    const travel = w + 128, move = travel / 150; // priemerne 150 px/s, pohyb zaberá 45 % cyklu
    el.style.setProperty('--shine-end', (w + 64) + 'px');
    el.style.setProperty('--shine-dur', Math.max(3.5, move / 0.45).toFixed(2) + 's');
  }
  for (const ev of ['animationstart', 'animationiteration']) document.addEventListener(ev, e => {
    if (e.animationName !== 'shine') return;
    fitShine(e.target);
    // prvok sa práve ukázal (napr. ťuk na záložku Nákupy): prvé čakanie sa preskočí, prúžok sa pohne do 0,5 s
    if (e.type === 'animationstart') {
      const dur = parseFloat(e.target.style.getPropertyValue('--shine-dur')) || 4;
      e.target.style.setProperty('--shine-delay', -(dur * 0.55 - 0.5).toFixed(2) + 's');
    }
  }, true);
  // zablokovanie ovládania počas automatického posunu obrazovky (výskum, karta hrdinu, prekreslenie mapy po víťazstve):
  // priehľadná vrstva cez celú obrazovku zachytí ťuky, ťahanie aj koliesko; viac dôvodov naraz (kľúče), poistka 15 s
  const inputLockEl = document.createElement('div');
  inputLockEl.id = 'inputLock'; inputLockEl.hidden = true;
  for (const ev of ['wheel', 'touchmove']) inputLockEl.addEventListener(ev, e => e.preventDefault(), { passive: false });
  for (const ev of ['pointerdown', 'pointerup', 'click', 'mousedown', 'touchstart']) inputLockEl.addEventListener(ev, e => { e.stopPropagation(); e.preventDefault(); }, { passive: false });
  document.body.appendChild(inputLockEl);
  const inputHolds = new Map();
  function inputHold(key, on) {
    if (!on === !inputHolds.has(key)) return;
    if (on) inputHolds.set(key, setTimeout(() => inputHold(key, false), 15000)); else { clearTimeout(inputHolds.get(key)); inputHolds.delete(key); }
    inputLockEl.hidden = !inputHolds.size;
  }
  let lockSeq = 0;
  const lockInput = ms => { const k = 't' + (++lockSeq); inputHold(k, true); setTimeout(() => inputHold(k, false), ms); };
  // pridá lesk na kartu, kým na ňu hráč neťukne
  function shineIf(el, on, seen) {
    if (!el || !on) return el;
    el.classList.add('shine');
    el.addEventListener('click', seen, true);
    return el;
  }
  // úroveň radnice, stavieb a strelcov podľa misie: 1 → úr. 1, 2–3 → úr. 2, 4–5 → úr. 3, 6–8 → úr. 4, 9–10 → úr. 5
  const LVL_FROM = [0, 1, 2, 4, 6, 9];
  const lvlMission = l => LVL_FROM[l];
  // platí najvyššia odomknutá misia, takže aj v skoršej misii má hráč všetky úrovne, ktoré už odomkol
  // úroveň radnice (hradu) je obmedzená výskumom: najvyššia vyskúmaná úroveň hradu
  const lvlCap = () => Math.max(1, resLvl('hall'));
  const hallCap = lvlCap;
  // stavby majú najviac úroveň radnice (podrobne podľa druhu: kindCap)
  const bCap = () => Math.min(lvlCap(), st.hallLvl);
  const LVL_NAME = ['', 'drevo', 'kameň', 'kameň s kovaním', 'tmavé opevnenie', 'kráľovský kameň'];
  const DESERT_LVL_NAME = ['', 'kočovný tábor', 'veľký stan', 'pieskovcový chrám', 'zlatý chrám', 'biely chrám']; // podoby chrámu slnka (DTH1–5)
  const ELF_LVL_NAME = ['', 'lesný tábor', 'lesná sieň', 'sieň pod stromom', 'elfský palác', 'kráľovský strom']; // podoby elfského hradu (ETH1–5)
  const NORDIC_LVL_NAME = ['', 'banícky tábor', 'drevená sieň', 'žulová sieň', 'medená pevnosť', 'trón pod horou']; // podoby hradu trpaslíkov (TTH1–5)
  const lvlName = l => (isDesert() ? DESERT_LVL_NAME : isElf() ? ELF_LVL_NAME : isNordic() ? NORDIC_LVL_NAME : LVL_NAME)[l];
  const saveProgress = () => { try { localStorage.setItem(sk('unlocked'), String(st.unlocked)); } catch (e) { } };
  // načíta postup zvolenej pozície do hry
  function loadSlot(n) {
    if (slotLoaded && st.hero) saveMetaOf(st.hero, kingMeta); // hrdina doterajšej pozície sa uloží do nej, nie do novej
    st.hero = null;
    SLOT = n;
    meta.stars = loadJSON(sk('stars'), []).map(v => Array.isArray(v) ? v : [v || 0, 0, 0]); // staré uloženie (číslo) = medená úroveň
    for (const k in meta.perks) delete meta.perks[k];
    Object.assign(meta.perks, loadJSON(sk('perks9'), {})); // sieň s 9 úrovňami; staré bonusy (sk 'perks') sa nepreberú – hviezdy sa vrátia
    for (const k in meta.perks) if (!PERKS.some(p => p.id === k)) delete meta.perks[k];
    st.race = loadJSON(sk('race'), 'Ľudia'); applyRace();
    st.chest = Math.max(0, Math.round(loadJSON(sk('chest'), 0)) || 0); // truhlica zlatiek na útok na hrad (pozícia = jedna rasa)
    st.hero = null; setActiveHero(loadJSON(sk('hero'), 'king'));
    Object.assign(stats, { kills: 0, builds: 0, bosses: 0, orcKings: 0, perfect: 0, maxGold: 0 }, loadJSON(sk('stats'), {}));
    for (const k in ach) delete ach[k];
    Object.assign(ach, loadJSON(sk('ach'), {}));
    achSeen = loadJSON(sk('achSeen'), 0);
    st.unlocked = Math.max(1, Math.min(MAX_MISSION + 1, parseInt(localStorage.getItem(sk('unlocked')) || '1', 10) || 1));
    lockSeen = null; // zoznam vecí videných zamknuté patrí pozícii
    loadRes(); // výskum pozície (pred novinkami – tie sa rátajú z vyskúmaného)
    loadSeen();
    // prejdené misie bez záznamu hviezd (vyhrané pred zavedením hviezd) dostanú 1 bronzovú – víťazstvo dáva vždy aspoň 1
    let fixed = false;
    for (let m = 1; m < st.unlocked && m <= MAX_MISSION; m++) {
      const a = meta.stars[m - 1];
      if (!a || !a.some(v => v > 0)) { meta.stars[m - 1] = [1, 0, 0]; fixed = true; }
    }
    if (fixed) saveJSON(sk('stars'), meta.stars);
    st.mapSel = null; st.mapTierFor = null; st.mapAnim = null; st.provAnim = null; st.world = false; st.sail = null; st.sailTo = null; st.wwave = null;
    { const seen = loadJSON(sk('lands'), [LANDS[0].id]), target = landOfMission(Math.min(st.unlocked, MAX_MISSION));
      if (seen.includes(target.id)) setLand(target.id);
      else { setLand(LANDS[Math.max(0, LANDS.indexOf(target) - 1)].id); st.sailTo = target.id; } }
    mapStyle = 'live'; // pozícia sa otvára so živou mapou
    slotLoaded = true;
  }
  // súhrn pozície pre menu (bez prepnutia)
  function slotInfo(n) {
    const get = k => { try { return localStorage.getItem(slotKey(n, k)); } catch (e) { return null; } };
    const race = get('race'), unl = get('unlocked');
    if (!race && !unl) return null;
    // poškodený záznam nesmie zhodiť menu ani spraviť z rozohranej pozície „prázdnu“ (tá by sa pri ťuku vymazala)
    const parse = (v, def) => { try { const x = JSON.parse(v); return x == null ? def : x; } catch (e) { return def; } };
    const stars = [].concat(parse(get('stars'), [])).reduce((a, v) => a + (Array.isArray(v) ? v.reduce((x, y) => x + (y || 0), 0) : (v || 0)), 0);
    const king = parse(get('king'), {});
    return { race: race ? parse(race, 'Ľudia') : 'Ľudia', won: Math.min(MAX_MISSION, Math.max(0, (parseInt(unl || '1', 10) || 1) - 1)), stars, king: king.lvl || 1 };
  }
  // vymaže všetko, čo patrí pozícii (aj zvoleného hrdinu, skúsenosti a schopnosti paladina a čarodejky, videné novinky);
  // gemy a kúpení hrdinovia patria hráčovi, nie pozícii, a ostanú
  function clearSlot(n) {
    try {
      const pre = slotKey(n, '');
      for (const k of Object.keys(localStorage)) if (k.startsWith(pre)) localStorage.removeItem(k);
    } catch (e) { }
    // hrdina v pamäti patril vymazanej pozícii – loadSlot ho už nesmie uložiť späť (nová hra by inak začala so starým hrdinom)
    if (n === SLOT) slotLoaded = false;
  }
  let island = null;
  // mapa ostrova má pevné rozmery (rovnaký ostrov pre všetkých); na obrazovke sa vycentruje, okolo pokračuje more
  const MAP_PAD = 32, MW = 190; // ostrov 190 × 400 a nad aj pod ním pás mora
  let MH = 400 + 2 * MAP_PAD; // výška mapy práve zobrazeného územia (ostrovčeky sú nižšie)
  // mapa sa vycentruje; námornícka mapa širšia ako obrazovka sa posúva do strán (mapCamX)
  const mapOX = () => !st.world && island && island.seaMap && island.w > W ? -Math.round(mapCamX) : Math.round((W - (!st.world && island && island.w || MW)) / 2);
  // výška spodného panela mapy v bodoch obrazovky: pozadie panela začína 28 bodov pod vrchom riadku kariet (karty z neho vyčnievajú),
  // mapa je preto viditeľná až po túto hranu – podľa nej sa ráta výška máp aj posun
  const mapBarH = () => Math.max(0, ($('mapBar').offsetHeight || 86) - 28);
  const mapViewBottom = () => mapCamMax() + H - mapBarH() * DPR / S; // najnižší viditeľný riadok mapy (pri posunutí nadol)
  const isOrc = () => st.race === 'Orkovia';
  const isUndead = () => st.race === 'Nemŕtvi'; // nemŕtvi: zatiaľ stavajú a bojujú ako ľudia, vlastná je citadela a duchová veža
  const isElf = () => st.race === 'Elfovia'; // elfovia (2026-12-21): stavajú a bojujú ako ľudia v zelenom, vlastný je kráľovský strom
  const isNordic = () => st.race === 'Trpaslíci'; // severskí trpaslíci (2026-12-25): zatiaľ stavajú a bojujú ako ľudia, farba je ľadová biela
  const isDesert = () => st.race === 'Púštny ľud'; // púštni (2026-12-12): stavajú a bojujú ako ľudia, vlastný je chrám slnka a púštne jednotky
  const landRace = () => isOrc() ? 'orc' : isUndead() ? 'undead' : isDesert() ? 'desert' : isElf() ? 'elf' : isNordic() ? 'nordic' : 'human'; // rasa vlastného územia (začína sa na ňom)
  // územie, ktorého mapa je práve zobrazená (st.land); poradie území aj čísla misií závisia od rasy hráča (orderLands vo world.js)
  const curLand = () => landById(st.land) || LANDS[0];
  const nodeOf = m => m - curLand().first;    // index uzla (provincie) mapy pre misiu m
  const missionAt = i => curLand().first + i; // misia na uzle i
  // popis misie: územie inej rasy, než je hráč, má vlastný text z pohľadu útočníka (fdesc)
  const missionDef = m => {
    const l = landOfMission(m), d = l.home ? MISSIONS[m - l.first] : WORLD_MISSIONS[l.id][m - l.first];
    return d.fdesc && l.race !== myRace() ? d._f || (d._f = Object.assign({}, d, { desc: d.fdesc })) : d;
  };
  const missionWaves = m => missionDef(m).waves || MISSION_WAVES;
  const isAssaultM = m => !!missionDef(m).assault;
  const dispNum = m => m - landOfMission(m).first + 1; // číslo misie v rámci územia
  const landDone = id => { const l = landById(id); return !!l && st.unlocked > landLast(l); };
  // rozloženie tábora z editora hradov: každá misia krajiny má vlastnú mapu (sever a roj si požičiavajú mapy orkov, za orkov ľudí)
  // prvých 5 misií hry (vlastné územie rasy) je obrana bez tábora
  const castleLay = m => {
    if (m <= HOME_PROVINCES || typeof CASTLES === 'undefined') return null;
    const C = CASTLES[campRace(m)];
    const L = C && C[isAssaultM(m) ? Math.max(...Object.keys(C)) : m - landOfMission(m).first + 1]; // útok na hrad = posledná mapa rasy (aj v požičanej krajine)
    return L && L.some(q => q.k !== 'paving') ? L : null; // prázdna mapa = misia bez hradu
  };
  const hasCamp = m => !!castleLay(m);
  // jednotky hráča za orkov: rovnaké roly, orkský vzhľad (rytier → ork, kopijník → surovec, jazdec → vlčí jazdec, …)
  const ORC_SPR = { soldier: 'orc', spear: 'brute', rider: 'wolf', footArcher: 'garcher', monk: 'shaman', monkCast: 'shaman', craft: 'gobrepair',
    archer: 'garcher', knight: 'orc', siegeRam: 'oSiegeRam', siegeCat: 'oSiegeCat' };
  const UNDEAD_SPR = { footArcher: 'uarcher', archer: 'uarcher', soldier: 'uphantom', knight: 'uphantom', spear: 'ulancer', rider: 'urider', falcon: 'ughost', craft: 'ugrave', monk: 'unec', monkCast: 'unec', siegeRam: 'uSiegeRam', siegeCat: 'uSiegeCat' }; // jednotky hráča za nemŕtvych: kostlivec lukostrelec, prízračný rytier (vznáša sa), čierny kopijník
  const DESERT_PLAY_SPR = { soldier: 'desertwar', knight: 'desertwar', spear: 'dualblade', footArcher: 'rifleman', archer: 'rifleman', falcon: 'dspider', rider: 'dbeast', monk: 'dpriest', monkCast: 'dpriest', craft: 'dmason', siegeRam: 'dSiegeRam', siegeCat: 'dSiegeCat' }; // púštni: zatiaľ traja z PixelLabu, ostatné ako ľudia
  const raceSpr = k => isElf() ? elfSprKey(k === 'monkCast' ? 'monk' : k) : isNordic() ? nordicSprKey(k === 'monkCast' ? 'monk' : k) : (isOrc() && ORC_SPR[k]) || (isUndead() && UNDEAD_SPR[k]) || (isDesert() && DESERT_PLAY_SPR[k] && SPR[DESERT_PLAY_SPR[k] + '8'] && DESERT_PLAY_SPR[k]) || k;
  // za orkov útočia ľudia: rovnaké druhy nepriateľov, vzhľad ľudských jednotiek (goblin → rytier, ork → kopijník, …)
  // surovec = ťažký rytier (tmavá oceľ), vojvodca a veľkráľ = kapitán jazdy v pozlátenej zbroji
  // stará hrubá kresba (hknight, captain, warlord, orcKing, bear, sapper) sa už nepoužíva: bossov hrajú hrdinovia a zlatí vojaci v jemnej kresbe
  const FOE_SPR = { goblin: 'soldier', orc: 'spear', brute: 'soldierG', warlord: 'paladin', orcKing: 'riderG', garcher: 'footArcher', bat: 'falcon',
    shaman: 'monk', wolf: 'rider', bear: 'rider', sapper: 'craft', ram: 'siegeRam', giantRam: 'siegeRam', mammoth: 'siegeTower' };
  const HORDE_SPR = { sapper: 'gobrepair', goblin: 'gobknife', warlord: 'chief', orcKing: 'bearlord' }; // za ľudí: goblin s nožíkom, vojvodca = náčelník, veľkráľ = medvedí vojvoda (jemná kresba z PixelLabu)
  // piesočný ostrov: vlastní nakazení piesoční ľudia (zatiaľ dve jednotky z PixelLabu), ostatné druhy ešte orkovia
  const DESERT_SPR = { goblin: 'dualblade', orc: 'desertwar', garcher: 'rifleman', brute: 'dspider', shaman: 'dpriest', wolf: 'dbeast', bear: 'dbeast', sapper: 'dmason', warlord: 'djackal', orcKing: 'dking', ram: 'dSiegeRam', giantRam: 'dSiegeRam' };
  // Pralesný ostrov: nakazení elfovia (netopiere nahradil roj červených svetlušiek – drawEnemy)
  const ELF_FOE_SPR = { goblin: 'eguard', orc: 'eglaive', brute: 'eglaive', garcher: 'earcher', shaman: 'edruid', wolf: 'estag', bear: 'estag', sapper: 'estump', warlord: 'eking', orcKing: 'eking', ram: 'eSiegeRam', giantRam: 'eSiegeRam' };
  // Severná krajina: nakazení trpaslíci (kto ešte nemá vlastnú kresbu, je zatiaľ ork či človek)
  const NORDIC_FOE_SPR = { goblin: 'nberserk', orc: 'nshield', brute: 'nshield', garcher: 'nxbow', wolf: 'nram', bear: 'nram', shaman: 'ncook', sapper: 'nsmith', bat: 'nheli', ram: 'nSiegeRam', giantRam: 'nSiegeRam' };
  const KIN_SPR = { desert: DESERT_SPR, elf: ELF_FOE_SPR, nordic: NORDIC_FOE_SPR };
  // ---- jednotky protivníka sa správajú ako tie isté jednotky hráča: vlastnosti sa berú podľa kresby (rasy), nie podľa orkského druhu ----
  const foeK = e => foeSpr(e.d.spr, e);
  const isGun = e => { const k = foeK(e); return k === 'rifleman' || k === 'dbeast'; }; // púštny strelec aj jazdec na zveri strieľajú z pušky: zásah hneď pri výstrele, bez strely
  const FOE_POKE = { spear: 1, dualblade: 1 }, FOE_RIDER = { rider: 1, riderG: 1, wolf: 1, urider: 1, estag: 1, nram: 1 }, FOE_GHOST = { uphantom: 1, ulancer: 1 }; // kopijníci; jazda (nápor po rozbehu); z koho po smrti vyletí duch
  const foeClimbs = e => foeK(e) === 'dspider'; // pavúk prelezie hradby
  const JACKAL_R = 60; // šakalí mág (vojvodca púštnych) čaruje na diaľku ako hrdina hráča
  const foeRange = e => { const k = foeK(e); return k === 'dbeast' ? GUN.reach : k === 'djackal' ? JACKAL_R : k === 'earcher' ? Math.round(e.d.ranged * ELF_ARCHER.range / ARCHER_RANGE) : e.d.ranged || 0; };
  const foeReach = (e, u) => { if (u.siege) return 17; const k = foeK(e); return 12 + (FOE_POKE[k] ? 4 : k === 'eglaive' ? 6 : 0); };
  const foeCd = e => { const k = foeK(e); return k === 'brute' ? BRUTE_CD : k === 'dbeast' ? GUN.cd : k === 'nheli' ? HELI.cd : e.d.atkCd * (e.soupT > 0 ? SOUP.haste : 1) * (k === 'nberserk' ? furyMul(e) : k === 'nxbow' ? DWARF.bowCd : 1); };
  // sila úderu: surovec bije pomalšie, no silnejšie; ťažký jazdec na zveri strieľa slabšie, než by sekal; šaman totemom posilňuje
  const foeMul = e => { const k = foeK(e); return (k === 'brute' ? BRUTE_CD / e.d.atkCd : k === 'dbeast' && e.d.charge ? 0.55 : k === 'djackal' ? 0.6 : k === 'nxbow' ? DWARF.bowDmg : 1) * (e.auraT > 0 ? TOTEM.dmg : 1); };
  // úder zblízka na jednotku či hrdinu
  function foeStrike(e, u, dmg) {
    const k = foeK(e), run = e.run || 0, foot = !u.isKing && !u.siege && !u.fly; e.run = 0;
    if (k === 'nheli') { if (u.fly) hitUnit(u, dmg * 2); else dropBomb(e, u, dmg * HELI.dmg, true); return; } // vrtuľník zhodí bombu
    if (e.d.fly) { // letec: letcov roztrhá; roj svetlušiek každým tretím zásahom uspí
      hitUnit(u, dmg * (u.fly ? 2 : 1));
      if (lookOf(e) === 'elf') { e.bites = (e.bites || 0) + 1; const now = performance.now(); if (!u.dead && !u.isKing && !u.siege && e.bites % ELF_SWARM.every === 0 && !(u.lullAt > now)) { u.lullAt = now + ELF_SWARM.again * 1000; u.stunT = Math.max(u.stunT || 0, ELF_SWARM.sleep); } }
      return;
    }
    if (k === 'brute') { // kyj omráči
      hitUnit(u, dmg); if (foot && !u.dead) u.stunT = Math.max(u.stunT || 0, BRUTE_STUN);
      AUDIO.play('thud'); st.shake = Math.max(st.shake, 0.05);
      for (let q = 0; q < 7; q++) part(u.x + (Math.random() - 0.5) * 8, u.y - 1, (Math.random() - 0.5) * 30, -Math.random() * 16, 0.4, q % 2 ? '#a88a5a' : '#c6a272', 80);
      return;
    }
    if (FOE_POKE[k]) { hitUnit(u, dmg * (u.ktype === 'rider' ? SPEAR_VS_CAV : 1)); return; } // kopija proti jazde
    if (k === 'eglaive') { // široký sek: ostatní pred ním na 60 %
      const dx = u.x - e.x, dy = u.y - e.y; e.sweepAt = performance.now(); e.sweepA = Math.atan2(dy, dx);
      hitUnit(u, dmg * (u.ktype === 'rider' ? GLAIVE.cav : 1));
      for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (o !== u && !o.dead && !o.fly && Math.hypot(o.x - e.x, o.y - e.y) < GLAIVE.reach && (o.x - e.x) * dx + (o.y - e.y) * dy > 0 && !campWallBetween(e, o)) hitUnit(o, dmg * GLAIVE.side * (o.ktype === 'rider' ? GLAIVE.cav : 1));
      return;
    }
    if (FOE_RIDER[k] && run >= CHARGE_RUN) { // nápor po rozbehu
      hitUnit(u, dmg * RIDER_CHARGE);
      if (k === 'urider') { // desivý nápor: vojaci okolo na chvíľu utečú
        (st.bells || (st.bells = [])).push({ foe: true, x: u.x, y: u.y, R: DREAD_RUSH.r, at: performance.now(), dmg: 0, fear: DREAD_RUSH.fear, hold: DREAD_RUSH.hold, hit: new Set() });
      } else if (k === 'estag') { // jeleň odhodí a omráči
        for (const o of st.soldiers) if (!o.dead && !o.fly && !o.siege && Math.hypot(o.x - u.x, o.y - u.y) <= STAG_HIT.r) {
          const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy) || 1;
          o.kb = { vx: dx / d * STAG_HIT.push / 0.22, vy: dy / d * 0.7 * STAG_HIT.push / 0.22, t: 0.22 }; o.stunT = Math.max(o.stunT || 0, STAG_HIT.stun);
        }
        for (let q = 0; q < 10; q++) part(u.x, u.y - 5, (Math.random() - 0.5) * 46, -Math.random() * 28, 0.4, ['#ffffff', '#c8ccd0', '#a8ec8c'][q % 3], 60);
        st.shake = Math.max(st.shake, 0.05); AUDIO.play('thud');
      } else if (k === 'nram') { // baran omráči
        for (const o of st.soldiers) if (!o.dead && !o.fly && !o.siege && Math.hypot(o.x - u.x, o.y - u.y) <= GOAT_HIT.r) o.stunT = Math.max(o.stunT || 0, GOAT_HIT.stun);
        ramFx(u);
      } else for (let q = 0; q < 6; q++) part(u.x, u.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.35, q % 2 ? '#f8d048' : '#ffffff', 60);
      return;
    }
    hitUnit(u, dmg);
  }
  // výstrel na jednotku, stavbu (tgt.kind) či hrad
  function foeShoot(e, tgt, tx, ty) {
    const k = foeK(e), now = performance.now();
    if (k === 'djackal') { // červené ožiarenie priamo pod cieľom, slabšie zraní aj tých tesne pri ňom
      const unit = tgt !== HALL && !tgt.kind;
      if (tgt === HALL) hitHall(e.d.atk, tx); else if (tgt.kind) { if (st.blds.includes(tgt)) hitBuilding(tgt, e.d.atk); }
      else if (!tgt.dead) { hitUnit(tgt, e.d.atk); for (const o of st.soldiers) if (o !== tgt && !o.dead && !o.fly && Math.hypot(o.x - tgt.x, (o.y - tgt.y) / 0.7) < 7) hitUnit(o, e.d.atk * 0.35); }
      (st.drainFx || (st.drainFx = [])).push({ e: unit ? tgt : null, x: unit ? tgt.x : tx, y: unit ? tgt.y : ty, at: now, big: true, red: true, hx: e.x, hy: e.y - 14, sparks: drainSparks(18, 10) });
      AUDIO.play('fire'); return;
    }
    if (isGun(e)) { gunShot(e, tgt, tx); return; }
    const mo = acidMouth(e), p = { x: e.x + mo.dx, y: e.y + mo.dy, tx, ty, tgt, dmg: e.d.atk * foeMul(e) * (k === 'earcher' ? ELF_ARCHER.dmg : 1), acid: !!e.d.acid, pierce: k === 'nxbow' ? DWARF.pierce : 0 };
    if (k === 'earcher' && (e.shots = (e.shots || 0) + 1) % ELF_ARCHER.twin === 0) { // každý tretí výstrel dva šípy: druhý na inú jednotku v dosahu, inak na toho istého
      let o = null, bd = foeRange(e);
      for (const u of st.soldiers) if (u !== tgt && !u.dead) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < bd) { bd = d; o = u; } }
      st.eproj.push(Object.assign({}, p, { x: p.x + 2.5, y: p.y - 2.5 }, o ? { tgt: o, tx: o.x, ty: o.y - (o.fly ? 16 : 6) } : {}));
    }
    st.eproj.push(p);
  }
  // liečenie hordy: jedného lieči naraz len jeden zdroj (mendBy) – liečenia sa nesčítajú
  const FOE_HEAL = { monk: 0.12, totem: 0.08, bloom: 0.07, guard: 0.18 }; // podiel z healBase za sekundu; guard = koľko z toho platí pri obrancoch hradu (stoja pohromade)
  const foeHurt = (e, o) => !o.dead && o !== e && !o.d.heals && !o.d.mends && !o.d.fly && healable(o) && o.hp < o.max;
  function mendFoe(o, by, rate, dt) {
    if (o.mendT > 0 && o.mendBy !== by) return false;
    o.mendBy = by; o.mendT = 0.2; o.hp = Math.min(o.max, o.hp + healBase(o) * rate * dt); return true;
  }
  const foePlanted = e => e.totemT > 0 || e.sowT > 0 || e.castT > 0; // liečiteľ stojí a čaruje
  // liečiteľ hordy podľa rasy; vráti true, ak práve čaruje (stojí na mieste)
  function foeHealer(e, dt) {
    const k = foeK(e), gm = e.guard ? FOE_HEAL.guard : 1;
    e.healT = (e.healT == null ? 1.5 : e.healT) - dt;
    if (k === 'unec') return foeNecro(e, dt);
    if (k === 'edruid') { // druidka: pri zranenom zasadí kvet, zem okolo neho sa premení a lieči, kto na nej stojí
      if (e.sowT > 0) { e.sowT -= dt; e.plantT += dt; return true; }
      if (e.healT > 0) return false;
      let tg = null, worst = 1;
      for (const o of st.enemies) if (foeHurt(e, o) && !o.entry && Math.hypot(o.x - e.x, o.y - e.y) <= HEAL_RANGE && o.hp / o.max < worst && !bloomAt(o, true)) { worst = o.hp / o.max; tg = o; }
      if (!tg) { e.healT = 0.4; return false; }
      e.sowT = BLOOM.sow; e.plantT = 0; e.healT = BLOOM.sow + BLOOM.cd; e.totemFace = dir8(tg.x - e.x, tg.y - e.y);
      (st.blooms || (st.blooms = [])).push({ foe: true, x: tg.x + (tg.x < e.x ? -8 : 8), y: tg.y, r: BLOOM.r, t: BLOOM.t, age: -BLOOM.delay, heal: FOE_HEAL.bloom * gm, seed: Math.random() * 6 });
      AUDIO.play('build'); return true;
    }
    if (k === 'ncook') { // kuchár: podáva porcie polievky najviac zranenému
      const ok = o => !!o && foeHurt(e, o) && st.enemies.includes(o) && Math.hypot(o.x - e.x, o.y - e.y) <= HEAL_RANGE + 6;
      if (!ok(e.healTgt)) { let tg = null, worst = 1; for (const o of st.enemies) if (ok(o) && o.hp / o.max < worst) { worst = o.hp / o.max; tg = o; } e.healTgt = tg; }
      if (!e.healTgt) { e.ladle = 0; return false; }
      ladleStep(e, e.healTgt, dt, o => mendFoe(o, e, FOE_HEAL.monk * (e.guard ? 0.5 : 1), SOUP.every), true);
      return true;
    }
    if (k === 'monk' || k === 'dpriest') { // mních a kňaz slnka: jedného, najviac zraneného, kým ho nevyliečia (viacerí si nevyberú toho istého)
      const ok = o => !!o && foeHurt(e, o) && st.enemies.includes(o) && !st.enemies.some(q => q !== e && !q.dead && q.healTgt === o);
      if (!ok(e.healTgt) || Math.hypot(e.healTgt.x - e.x, e.healTgt.y - e.y) > HEAL_RANGE + 6) {
        let tg = null, worst = 1;
        for (const o of st.enemies) if (ok(o) && Math.hypot(o.x - e.x, o.y - e.y) <= HEAL_RANGE && o.hp / o.max < worst) { worst = o.hp / o.max; tg = o; }
        e.healTgt = tg;
      }
      const tg = e.healTgt; if (!tg) return false;
      mendFoe(tg, e, FOE_HEAL.monk, dt);
      if (Math.random() < 0.2) part(tg.x + (Math.random() - 0.5) * 8, tg.y - 4 - Math.random() * 10, (Math.random() - 0.5) * 6, -14, 0.6, Math.random() < 0.5 ? '#bfe3ff' : '#ffffff', 0);
      return true;
    }
    // orkský šaman: zapichne palicu a stojí – aura lieči a posilňuje bojovníkov okolo; keď padne, aura zhasne
    if (e.totemT > 0) {
      e.totemT -= dt; e.plantT += dt;
      for (const o of st.enemies) {
        if (o.dead || o === e || o.d.heals || o.d.fly || Math.hypot(o.x - e.x, (o.y - e.y) * 1.4) > TOTEM.r) continue;
        o.auraT = 0.25; if (o.hp < o.max && healable(o)) mendFoe(o, e, FOE_HEAL.totem * gm, dt);
      }
      if (Math.random() < dt * 14) { const a = Math.random() * 6.28, r = Math.random() * TOTEM.r; part(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r / 1.4, 0, -10 - Math.random() * 8, 0.7, Math.random() < 0.5 ? '#5aff8a' : '#b8ffcc', 0); }
      if (e.totemT <= 0) e.healT = TOTEM.cd;
      return e.totemT > 0;
    }
    if (e.healT > 0) return false;
    const tg = st.enemies.find(o => foeHurt(e, o) && !(o.mendT > 0) && Math.hypot(o.x - e.x, (o.y - e.y) * 1.4) < TOTEM.r * 0.8);
    if (!tg) { e.healT = 0.4; return false; } // nikto zranený nablízku – ide ďalej s hordou
    e.totemT = TOTEM.t; e.plantT = 0; e.totemFace = diag8(tg.x - e.x, tg.y - e.y); AUDIO.play('thud');
    return true;
  }
  // nekromant hordy nelieči: z padlých v dosahu (vojaci hráča aj horda) dvíha kostlivcov, najviac FOE_NECRO.max naraz; za zdvihnutých sa neplatí
  const FOE_NECRO = { cd: 4, max: 3, hp: 0.8 };
  function foeCorpse(x, y) {
    if (st.phase !== 'battle' || !st.enemies.some(e => e.d.heals && !e.dead && foeK(e) === 'unec')) return;
    (st.foeCorpses || (st.foeCorpses = [])).push({ x, y, at: performance.now(), dead: false });
  }
  function foeSkeleton(x, y, hpMul, by) {
    const o = spawnEnemy({ type: 'goblin', hpMul }); o.x = x; o.y = y; o.entry = false; o.look = 'undead'; o.raised = true; o.riseT = OSSUARY.rise; o.necro = by;
    if (by && by.guard) o.guard = { x: by.guard.x + (Math.random() - 0.5) * 16, y: by.guard.y + 4 };
    for (let k = 0; k < 12; k++) part(x + (Math.random() - 0.5) * 8, y - Math.random() * 2, (Math.random() - 0.5) * 12, -6 - Math.random() * 16, 0.6, k % 2 ? '#6aff5a' : '#d8ccb0', -8);
    return o;
  }
  function foeNecro(e, dt) {
    const now = performance.now();
    if (st.foeCorpses) st.foeCorpses = st.foeCorpses.filter(c => !c.taken && now - c.at < NECRO.life * 1000);
    if (e.castT > 0) {
      const c = e.tgt; e.castT -= dt;
      if (Math.random() < dt * 20) part(c.x + (Math.random() - 0.5) * 8, c.y - Math.random() * 2, (Math.random() - 0.5) * 6, -8 - Math.random() * 10, 0.5, Math.random() < 0.6 ? '#6aff5a' : '#c8ffb0', -6);
      if (e.castT <= 0) { foeSkeleton(c.x, c.y, Math.max(1, e.max / ENEMY.shaman.hp * FOE_NECRO.hp), e); AUDIO.play('build'); e.tgt = null; e.healT = FOE_NECRO.cd; }
      return true;
    }
    if (e.healT > 0 || !st.foeCorpses || st.enemies.filter(o => o.necro === e && !o.dead).length >= FOE_NECRO.max) return false;
    let best = null, bd = NECRO.r;
    for (const c of st.foeCorpses) { const d = Math.hypot(c.x - e.x, c.y - e.y); if (d < bd) { bd = d; best = c; } }
    if (!best) return false;
    best.taken = true; e.tgt = best; e.castT = NECRO.cast; e.face8 = dir8(best.x - e.x, best.y - e.y); AUDIO.play('unlock');
    return true;
  }
  // vojak odhodený jeleňom či vystrašený náporom kosteného jazdca (cez hradby neprejde); true = tento krok nič iné nerobí
  function unitShoved(s, dt) {
    const go = (x, y) => { const t = tileAt(x, y); if (x > 4 && x < W - 4 && knightPass(t.c, t.r)) { s.x = x; s.y = y; } };
    if (s.kb) { go(s.x + s.kb.vx * dt, s.y + s.kb.vy * dt); if ((s.kb.t -= dt) <= 0) s.kb = null; return true; }
    const f = s.fear; if (!f) return false;
    s.flash = Math.max(0, s.flash - dt); s.swing = 0;
    if (f.t > 0) { f.t -= dt; const dx = s.x - f.fx, dy = s.y - f.fy, d = Math.hypot(dx, dy) || 1, sp = (s.spd || 26) * dt; go(s.x + dx / d * sp, s.y + (dy / d || 0.5) * sp); s._walkT = performance.now(); s.anim += dt * 4; return true; }
    if ((f.hold -= dt) > 0) return true;
    s.fear = null; return false;
  }
  function gunShot(e, tgt, tx) {
    e._shotAt = performance.now(); // snímky výstrelu (záblesk, spätný ráz) podľa času výstrelu
    const mo = acidMouth(e);
    for (let k = 0; k < 5; k++) part(e.x + mo.dx, e.y + mo.dy, (Math.random() - 0.5) * 10, -4 - Math.random() * 8, 0.5 + Math.random() * 0.3, ['#d8d0c0', '#a8a090', '#f8d860'][k % 3], -4); // dym z hlavne
    if (tgt === HALL) hitHall(e.d.atk, tx);
    else if (tgt.kind) { if (st.blds.includes(tgt)) hitBuilding(tgt, e.d.atk); }
    else if (!tgt.dead) hitUnit(tgt, e.d.atk, true);
    e.run = 0; if (foeK(e) === 'dbeast') AUDIO.play('bullet');
  }
  // nemŕtvi nepriatelia (Popolavý ostrov, tábory nemŕtvych): jednotky nemŕtvych z PixelLabu (kostlivec, prízračný rytier, čierny kopijník, …)
  const UNDEAD_FOE_SPR = { goblin: 'skel', orc: 'uphantom', brute: 'ulancer', garcher: 'uarcher', bat: 'ughost', shaman: 'unec', wolf: 'urider', bear: 'urider', sapper: 'ugrave',
    warlord: 'udk', orcKing: 'uking', ram: 'uSiegeRam', giantRam: 'uSiegeRam' };
  // vzhľad nepriateľa podľa rasy: kto vyjde z budovy tábora, je rasy tábora (e.look); kto príde zhora, je rasy územia (ľudské budovy – len ľudia, orkské – orkovia …)
  const foeLook = (m = st.mission) => { const r = m ? landOfMission(m).race : null; return r === 'desert' || r === 'undead' || r === 'elf' || r === 'nordic' ? r : foeRace(m); };
  const lookOf = e => foeLook() === 'nordic' ? 'nordic' : (e && e.look) || foeLook(); // na severe aj z požičaného tábora vychádzajú trpaslíci (vlastný hrad ešte nemajú)
  const foeSpr = (k, e) => { const L = lookOf(e);
    return (KIN_SPR[L] && SPR[KIN_SPR[L][k] + '8'] && KIN_SPR[L][k]) || (L === 'undead' && UNDEAD_FOE_SPR[k] && SPR[UNDEAD_FOE_SPR[k] + '8'] && UNDEAD_FOE_SPR[k]) || ((L === 'nordic' ? foeRace() : L) === 'human' ? FOE_SPR[k] : SPR[HORDE_SPR[k] + '8'] && HORDE_SPR[k]) || k; };
  // nové druhy nepriateľov podľa čísla misie; veľkráľ (kľúč 10) prichádza v hlavnom meste vlastného územia (jeho posledná misia)
  const enemyIntro = m => {
    const D = foeRace(m) === 'human' ? (isOrc() ? ORC_ENEMY_INTRO : HUMAN_FOE_INTRO) : (isOrc() ? ORC_FOE_INTRO : ENEMY_INTRO), cap = landLast(LANDS[0]);
    let v = m === 10 && cap !== 10 ? null : D[m];
    if (m === cap && cap !== 10) v = [].concat(v || [], D[10]);
    if (v && foeLook(m) === 'desert') v = [].concat(v).map(q => q.id === 'bat' ? { id: 'spider', name: 'Pavúky', desc: 'malé a rýchle – prelezú hradby priamo k radnici' } : q);
    if (INSECT_INTRO[m]) v = [INSECT_INTRO[m]].concat(v || []); // hmyz roja na vlastnom ostrove od začiatku
    return v;
  };
  const bossName = d => d.guardian || d.colossus ? d.title : foeRace() === 'human' ? (d.king ? 'Veliteľ jazdy' : d.giant ? (d.howdah ? 'Obliehacia veža' : 'Veľké baranidlo') : 'Kapitán')
    : d.king ? 'Veľkráľ' : d.title || 'Vojvodca';

  // ---------------- Mriežka ----------------
  const tileX = c => G.gx0 + c * T;
  const tileY = r => G.gy0 + r * T;
  const HALL_ROWS = 2; // hrad zaberá 3 stĺpce × 2 riadky (spodok na tom istom mieste ako pri pôvodnom 3 × 3)
  const hallTile = (c, r) => c >= G.hc0 && c < G.hc0 + 3 && r >= G.hr0 && r < G.hr0 + HALL_ROWS;
  const inHall = hallTile;
  const zoneTopRow = () => G.rows - zoneRows();
  // ---- zlatá ruda: v každej misii 5 náhodných políčok najviac 10 radov odspodu, vždy mimo najväčšej stavebnej zóny (9 × 6),
  // nie na ceste ani pri vode (breh s kamienkami); bane sa dajú postaviť len na ne – teda len za stavebnou zónou.
  // Náhoda je daná misiou a obtiažnosťou – po reštarte misie je ruda na tých istých miestach ----
  const ORE_N = 5, ORE_ROWS = 10;
  // stavebná zóna (podľa hradu) platí len pre podlahy, veže a hradby; ostatné budovy a obliehacie stroje sa stavajú kdekoľvek
  // najviac FREE_ROWS radov odspodu (bane len na zlatú rudu)
  const FREE_ROWS = 10;
  const ZONE_KINDS = { paving: 1, wall: 1, tower: 1, mage: 1, pitch: 1, icetower: 1, ballista: 1 }; // plot, bahno a koly idú kamkoľvek do 10. radu
  const freeRow0 = () => Math.max(0, G.rows - FREE_ROWS);
  const inFree = (c, r) => c >= 0 && c < G.cols && r >= freeRow0() && r < G.rows;
  const placeOk = (kind, c, r) => kind === 'mine' ? oreAt(c, r) : ZONE_KINDS[kind] ? inZone(c, r) : inFree(c, r); // kam sa druh stavby smie postaviť
  const oreAt = (c, r) => !!(st.ore && st.ore.has(c + ',' + r));
  function makeOre() {
    let a = (st.mission * 7919 + (st.tier || 0) * 104729 + (st.endless ? 31337 : 0)) >>> 0; // mulberry32
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const hc = G.hc0 + 1, wMax = Math.max(...ZONE_SIZE.map(z => z[0])), hMax = ZONE_MAX_ROWS;
    const c0 = Math.max(0, hc - Math.floor((wMax - 1) / 2)), c1 = Math.min(G.cols, c0 + wMax);
    const inMaxZone = (c, r) => c >= c0 && c < c1 && r >= G.rows - hMax;
    const wet = (c, r) => { // voda alebo breh s kamienkami (3 body okolo)
      const w = scene && scene.water; if (!w) return false;
      for (let y = tileY(r) - 3; y < tileY(r) + T + 3; y++) for (let x = tileX(c) - 3; x < tileX(c) + T + 3; x++) if (x >= 0 && y >= 0 && x < W && y < FH && w[y * W + x]) return true;
      return false;
    };
    // more na okraji: ruda len poriadne na pevnine (aspoň 14 bodov za pieskom pobrežia)
    const sea = (c, r) => { const sx = scene && scene.seaX; if (!sx) return false; for (let y = tileY(r) - 4; y <= tileY(r) + T + 4; y += 2) if (tileX(c) < sx(y) + 14) return true; return false; };
    const road = (c, r) => scene && scene.roadD && [[4, 4], [12, 4], [8, 8], [4, 12], [12, 12]].some(([dx, dy]) => scene.roadD(tileX(c) + dx, tileY(r) + dy) < 3);
    const cand = [];
    for (let r = Math.max(0, G.rows - ORE_ROWS); r < G.rows; r++) for (let c = 0; c < G.cols; c++) if (!inMaxZone(c, r) && !hallTile(c, r) && !wet(c, r) && !sea(c, r) && !road(c, r)) cand.push(c + ',' + r);
    st.ore = new Set();
    while (st.ore.size < ORE_N && cand.length) st.ore.add(cand.splice(Math.floor(rnd() * cand.length), 1)[0]);
  }
  // kresba rudy (16 × 16 bodov, jemná kresba 2×): kamene s vrúbkami zlata
  const oreCache = {};
  function oreImg(c, r) {
    const key = (c * 7 + r * 13) % 4;
    if (oreCache[key]) return oreCache[key];
    const S = 2 * T, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
    const x = cv.getContext('2d');
    let a = 977 + key * 131;
    const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    const rocks = [[9, 19, 7, 5], [19, 21, 6, 4], [14, 13, 6, 5], [23, 14, 4, 3], [6, 25, 4, 3]];
    for (const [cx, cy, rx, ry] of rocks) {
      const dx = Math.round((rnd() - 0.5) * 3), dy = Math.round((rnd() - 0.5) * 2);
      for (let py = -ry - 1; py <= ry + 1; py++) for (let px = -rx - 1; px <= rx + 1; px++) {
        const d = (px * px) / ((rx + 1) * (rx + 1)) + (py * py) / ((ry + 1) * (ry + 1));
        if (d > 1) continue;
        const inner = (px * px) / (rx * rx) + (py * py) / (ry * ry) <= 1;
        x.fillStyle = !inner ? '#1c140e' : py < -ry * 0.35 ? '#6a6a7a' : py > ry * 0.4 ? '#26262e' : '#44444f';
        x.fillRect(cx + dx + px, cy + dy + py, 1, 1);
      }
      for (let k = 0; k < 4; k++) { // zlaté žilky
        const gx = cx + dx + Math.round((rnd() - 0.5) * rx * 1.2), gy = cy + dy + Math.round((rnd() - 0.6) * ry);
        x.fillStyle = '#b88420'; x.fillRect(gx, gy, 2, 2);
        x.fillStyle = '#f8d048'; x.fillRect(gx, gy, 1, 1);
      }
    }
    return (oreCache[key] = cv);
  }
  const drawOre = () => { if (st.ore) for (const k of st.ore) { const [c, r] = k.split(',').map(Number); g.drawImage(oreImg(c, r), tileX(c), tileY(r), T, T); } };
  const inZone = (c, r) => c >= zoneCol0() && c < zoneCol1() && r >= zoneTopRow() && r <= G.rows - 1;
  const tileAt = (x, y) => ({
    c: Math.max(0, Math.min(G.cols - 1, Math.floor((x - G.gx0) / T))),
    r: Math.max(0, Math.min(G.rows - 1, Math.floor((y - G.gy0) / T))),
  });
  const occAt = (c, r) => (c < 0 || r < 0 || c >= G.cols || r >= G.rows) ? null : st.occ[r * G.cols + c];
  const blocks = o => o && o !== HALL && BUILD[o.kind].block;
  const hallRect = () => ({ x0: tileX(G.hc0), x1: tileX(G.hc0 + 3), y0: G.hallTop, y1: G.hallBot });
  // telo hradu, cez ktoré horda neprejde: kresba z PixelLabu siaha predným múrom kúsok pod svoje políčka
  const hallBody = () => ({ ...hallRect(), y1: G.hallBot + (bsprOf('hall', st.hallLvl).hd ? 5 : 0) + hallDY() });
  const inHallBody = (x, y) => { if (isAssault() || x <= tileX(G.hc0) || x >= tileX(G.hc0 + 3) || y <= G.hallTop) return false; return y < hallBody().y1; };

  function rebuildOcc() {
    st.occ = new Array(G.cols * G.rows).fill(null);
    if (!isAssault()) for (let r = G.hr0; r < G.hr0 + HALL_ROWS; r++) for (let c = G.hc0; c < G.hc0 + 3; c++) st.occ[r * G.cols + c] = HALL; // pri útoku na hrad radnica nie je
    for (const b of st.blds) for (let k = 0; k < bW(b); k++) if (b.c + k < G.cols) st.occ[b.r * G.cols + b.c + k] = b;
    for (const b of st.blds) if (b.kind === 'wall') {
      let nb = 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = occAt(b.c + dc, b.r + dr); if (o && o !== HALL && o.kind === 'wall') nb++; }
      if (nb !== (b.nb || 0)) { const old = bMaxHp(b); b.nb = nb; b.hp = b.hp * bMaxHp(b) / old; }
    }
    computeFlow();
    if (st.king || (st.soldiers && st.soldiers.length)) keepOutOfWalls(); // stavba pod hrdinom či vojakom: vyjdú z nej hneď
  }

  // políčka pod stojacimi hradbami tábora (brána je priechodná) – horda nimi neprejde
  // gate = true: aj brána (vojsko hráča ňou neprejde, horda áno)
  function campBlocks(gate) {
    const b = new Uint8Array(G.cols * G.rows);
    if (st.camp) for (const o of st.camp.parts) if (o.hp > 0 && o.role === 'wall' && (gate || o.kind !== 'gatehouse')) {
      const [w, h] = campSize(o.skin);
      for (let r = o.r; r < o.r + h; r++) for (let c = o.c; c < o.c + w; c++) if (c >= 0 && r >= 0 && c < G.cols && r < G.rows) b[r * G.cols + c] = 1;
    }
    return b;
  }
  // políčka hradieb a brán tábora pre vojsko hráča (pamätá sa, kým sa nezbúra niektorá hradba)
  function campWallAt(c, r) {
    if (!st.camp || c < 0 || r < 0 || c >= G.cols || r >= G.rows) return false;
    if (!st.pBlk || st.pBlk.v !== st.campV || st.pBlk.camp !== st.camp) st.pBlk = { v: st.campV, camp: st.camp, b: campBlocks(true) };
    return !!st.pBlk.b[r * G.cols + c];
  }
  // poistka: vojak hráča (aj stroj a hrdina) nikdy neostane v hradbe – vlastnej (mimo brány) ani tábora, ani v radnici;
  // keď ho tam niečo zatlačí (odtláčanie v tlačenici, odhodenie), vráti sa na posledné voľné miesto – hradbami sa chodí len bránou
  // more nie je brod: kto chodí po zemi, ostane na pevnine (najviac na piesku pri vode)
  function keepAshore(list) {
    const sx = scene && scene.seaX;
    if (!sx) return;
    for (const o of list) {
      if (!o || o.dead || o.fly || (o.d && o.d.fly)) continue;
      const lim = sx(o.y);
      if (o.x < lim) o.x = lim;
    }
  }
  // hradby tábora pre hordu (bez brány) – pamätá sa, kým sa nezbúra niektorá hradba
  // je medzi dvoma bodmi hradba tábora (bez brány)? cez múr sa nebojuje – vojak aj nepriateľ musia obísť bránou
  function campWallBetween(a, b) {
    if (!st.camp) return false;
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 3);
    for (let k = 1; k < n; k++) { const t = tileAt(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n); if (campWallFoe(t.c, t.r)) return true; }
    return false;
  }
  function campWallFoe(c, r) {
    if (!st.camp || c < 0 || r < 0 || c >= G.cols || r >= G.rows) return false;
    if (!st.eBlk || st.eBlk.v !== st.campV || st.eBlk.camp !== st.camp) st.eBlk = { v: st.campV, camp: st.camp, b: campBlocks() };
    return !!st.eBlk.b[r * G.cols + c];
  }
  // poistka aj pre hordu: kto po zemi skončí v hradbe tábora (odtlačenie v tlačenici pri bráne, šikmý krok), vráti sa na posledné
  // voľné miesto – hradbami tábora sa chodí len bránou (letci ponad ne, nepriateľ, ktorý sa v hradbe objavil v liahni, z nej vyjde)
  function keepFoesOutOfCamp() {
    if (!st.camp) return;
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.unstuck > 0 || foeClimbs(e)) continue;
      const t = tileAt(e.x, e.y);
      if (!campWallFoe(t.c, t.r)) { e.okX = e.x; e.okY = e.y; }
      else if (e.okX != null) { e.x = e.okX; e.y = e.okY; e.kb = null; }
    }
  }
  // hradby a stavby hráča: kto ide po zemi, cez ne neprejde, kým stoja – ani keď ho do nich zatlačí tlačenica či odhodí výbuch;
  // zosunie sa popri nich, inak ostane na poslednom voľnom mieste (letci ponad ne, vrtár popod ne)
  function keepFoesOutOfWalls() {
    for (const e of st.enemies) {
      if (e.dead || e.d.fly) continue;
      const climb = foeClimbs(e), bl = (c, r) => { const o = occAt(c, r); return !!blocks(o) && !(climb && o.kind === 'wall'); }; // pavúk hradby prelieza
      const t = tileAt(e.x, e.y), p = e.wX == null ? null : tileAt(e.wX, e.wY), okP = p && !bl(p.c, p.r);
      const corner = okP && Math.abs(t.c - p.c) === 1 && Math.abs(t.r - p.r) === 1 && bl(t.c, p.r) && bl(p.c, t.r); // škárou medzi dvoma hradbami rohom k sebe sa neprejde
      if (bl(t.c, t.r) || corner) {
        if (okP) {
          const a = tileAt(e.x, e.wY), b = tileAt(e.wX, e.y);
          if (!bl(a.c, a.r)) e.y = e.wY; else if (!bl(b.c, b.r)) e.x = e.wX; else { e.x = e.wX; e.y = e.wY; }
        } else { // stavba vyrástla priamo pod ním: vyjde na najbližšie voľné políčko, radšej na to ďalej od hradu
          let best = null, bs = 1e9;
          for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
            const c = t.c + dc, r = t.r + dr;
            if (c < 0 || r < 0 || c >= G.cols || r >= G.rows || occAt(c, r) === HALL || bl(c, r) || campWallFoe(c, r)) continue;
            const s = Math.hypot(dc, dr) * 10 - Math.min(9, (st.dist[r * G.cols + c] || 0) * 0.1); if (s < bs) { bs = s; best = { c, r }; }
          }
          if (best) { e.x = tileX(best.c) + T / 2; e.y = tileY(best.r) + T / 2; }
        }
      }
      if (inHallBody(e.x, e.y)) { // ani hradom: tlačenica by predných pretlačila na nádvorie
        const free = (x, y) => { const q = tileAt(x, y); return !inHallBody(x, y) && !bl(q.c, q.r); };
        if (e.wX != null && free(e.wX, e.wY)) { if (free(e.x, e.wY)) e.y = e.wY; else if (free(e.wX, e.y)) e.x = e.wX; else { e.x = e.wX; e.y = e.wY; } }
        else { // objavil sa priamo v hrade: vyjde najbližšou voľnou stranou
          const h = hallBody(), out = [[e.x, h.y0 - 1], [h.x0 - 1, e.y], [h.x1 + 1, e.y], [e.x, h.y1 + 1]].filter(q => free(q[0], q[1])).sort((a, b) => Math.hypot(a[0] - e.x, a[1] - e.y) - Math.hypot(b[0] - e.x, b[1] - e.y))[0];
          if (out) { e.x = out[0]; e.y = out[1]; }
        }
      }
      e.wX = e.x; e.wY = e.y;
    }
  }
  // stojí medzi nepriateľom a jeho cieľom stavba hráča? (cieľ za hradbou nevidí – ide cestou hordy a hradbu búra)
  function wallBetween(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 3), e = tileAt(b.x, b.y);
    for (let k = 1; k < n; k++) { const t = tileAt(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n); if ((t.c !== e.c || t.r !== e.r) && blocks(occAt(t.c, t.r))) return true; }
    return false;
  }
  // poistka proti zaseknutiu hordy (v tábore, pri bráne, v tlačenici medzi hradbami tábora): kto sa 3 s nepohne o viac ako 2 body,
  // hoci nebojuje, nebúra a nestojí na stráži, dostane iné miesto v rade (jx, jy) a na 1,5 s smie prejsť hradbou tábora
  const STUCK_T = 3, UNSTUCK_T = 1.5;
  function unstickFoes(dt) {
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.d.egg) continue;
      if (e.unstuck > 0) { e.unstuck -= dt; if (e.unstuck <= 0) { const t = tileAt(e.x, e.y); if (campWallFoe(t.c, t.r) && e.guard == null) e.unstuck = 0.3; } continue; } // nezastane uprostred hradby
      const idle = enemyFights(e) || e.bash || e.entry || (e.guard && !e.foe && Math.hypot(e.x - e.guard.x, e.y - e.guard.y) < 8) || (e.stunT > 0) || (e.chainT > 0);
      if (idle || e.stX == null || Math.hypot(e.x - e.stX, e.y - e.stY) > 2) { e.stX = e.x; e.stY = e.y; e.stT = 0; continue; }
      if ((e.stT += dt) < STUCK_T) continue;
      e.stT = 0; e.unstuck = UNSTUCK_T; e.jx = (Math.random() - 0.5) * 7; e.jy = (Math.random() - 0.5) * 5; e.kb = null;
    }
  }
  // najbližšie políčko, kadiaľ vojsko prejde (nie hradba ani radnica) – stred políčka, mierne pod stred ako stanovištia
  function freeTileNear(c, r) {
    const seen = new Set([r * G.cols + c]), q = [[c, r]];
    while (q.length) {
      const [qc, qr] = q.shift();
      if (knightPass(qc, qr) && occAt(qc, qr) !== HALL) return { x: tileX(qc) + T / 2, y: tileY(qr) + T / 2 + 2 };
      for (const [dc, dr] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
        const nc = qc + dc, nr = qr + dr, k = nr * G.cols + nc;
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows || seen.has(k)) continue;
        seen.add(k); q.push([nc, nr]);
      }
    }
    return null;
  }
  function keepOutOfWalls() {
    const us = st.king && !st.king.dead ? st.soldiers.concat([st.king]) : st.soldiers;
    keepAshore(us);
    for (const u of us) {
      if (u.dead || u.fly || u.climb) continue; // pavúk smie stáť aj na hradbe
      const t = tileAt(u.x, u.y);
      if (knightPass(t.c, t.r)) { u.okX = u.x; u.okY = u.y; continue; }
      const ok = u.okX != null ? tileAt(u.okX, u.okY) : null;
      const p = ok && knightPass(ok.c, ok.r) ? { x: u.okX, y: u.okY } : freeTileNear(t.c, t.r); // hradbu postavili priamo pod neho: vyjde na najbližšie voľné políčko
      if (!p) continue;
      if (u === st.king) { u.escape = freeTileNear(t.c, t.r) || p; continue; } // hrdina odkráča na najbližšie voľné políčko (heroEscape), vojak sa len presunie
      u.x = p.x; u.y = p.y; u.okX = p.x; u.okY = p.y; u.next = null; u.repath = 0;
    }
    const k = st.king; // domov hrdinu (či jeho stanovište) v hradbe: presunie sa na najbližšie voľné políčko
    if (k) for (const key of ['home', 'post']) {
      const h = key === 'home' ? { x: k.hx, y: k.hy } : k.post;
      if (!h || h.x == null) continue;
      const t = tileAt(h.x, h.y);
      if (knightPass(t.c, t.r) && occAt(t.c, t.r) !== HALL) continue;
      const p = freeTileNear(t.c, t.r);
      if (!p) continue;
      if (key === 'home') { k.hx = p.x; k.hy = p.y; } else { k.post.x = p.x; k.post.y = p.y; }
    }
  }
  // Dijkstra od radnice; budovy na ceste sú drahé (treba ich rozbiť), takže horda radšej obchádza.
  function computeFlow() {
    const n = G.cols * G.rows;
    const dist = new Float32Array(n).fill(1e9), done = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (st.occ[i] === HALL || (isAssault() && hallTile(i % G.cols, (i / G.cols) | 0))) dist[i] = 0;
    const cb = campBlocks(); // hradby tábora horda neprejde – obchádza ich bránou
    for (;;) {
      let bi = -1, bd = 1e9;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      const c = bi % G.cols, r = (bi / G.cols) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
        const ni = nr * G.cols + nc, o = st.occ[ni];
        const cost = cb[ni] ? 400 : blocks(o) ? 1 + o.hp / 30 : 1;
        if (bd + cost < dist[ni]) dist[ni] = bd + cost;
      }
    }
    st.dist = dist;
  }

  // ---------------- Rozmery ----------------
  function resize() {
    if (window.innerWidth < 50 || window.innerHeight < 100) return; // okno ešte nemá rozmer
    const dpr = window.devicePixelRatio || 1;
    DPR = dpr;
    const cssW = Math.min(window.innerWidth, Math.floor(window.innerHeight * 0.6));
    const physW = Math.floor(cssW * dpr), physH = Math.floor(window.innerHeight * dpr);
    S = Math.max(1, Math.floor(physW / 180));
    W = Math.floor(physW / S); H = Math.floor(physH / S);
    screen.width = W * S; screen.height = H * S;
    const cw = W * S / dpr, ch = H * S / dpr;
    screen.style.width = cw + 'px'; screen.style.height = ch + 'px';
    const game = $('game');
    game.style.width = cw + 'px'; game.style.height = ch + 'px';
    setLand(st.land || LANDS[0].id); // ostrov má pevné rozmery – na každom zariadení rovnaký
    layoutField();
  }
  // mapy území sa vyrobia raz (domovský ostrov má pevné rozmery 190 × 400, ostrovčeky vlastnú výšku a tvar)
  const islandCache = {};
  // domovský ostrov: provincie, cesty, pena a ohne z buildIsland, podklad v jemnej grafike (bgR = 2 pixely na bod)
  function homeIsland() {
    const I = buildIsland(MW, 400, 21, MAP_PAD);
    if (typeof buildIslandHD === 'function') { const hd = buildIslandHD(MW, 400, 21, MAP_PAD, {}, 2); I.bg = hd.bg; I.bgR = 2; I.provR = hd.provR; }
    return I;
  }
  function landIsland(id) {
    const l = landById(id) || LANDS[0];
    const c = islandCache[l.id];
    if (!c || (c.seaMap && c.builtH !== H)) islandCache[l.id] = l.home ? homeIsland() : paperLand(l); // mapa územia sa prispôsobí výške obrazovky
    return islandCache[l.id];
  }
  function setLand(id) {
    st.land = (landById(id) || LANDS[0]).id;
    island = landIsland(st.land);
    MH = island.seaMap ? island.h : island.bg.height / (island.bgR || 1);
    island.baseKey = island.borderKey = island.paperKey = island.paperNextKey = null;
  }
  // mriežka a krajina bojiska (výška závisí od misie)
  // terén bojiska misie (podľa rozmerov, provincie a tábora protivníka); posledné tri sa pamätajú a terén vybranej misie
  // sa vyrobí vopred, kým hráč číta jej popis na mape – ťuk na Do boja je potom okamžitý
  // kľúč nesie rasu hráča: misia 1 je za každú rasu na inom území (inak by nová hra za elfov dostala púštnu krajinu z predošlej pozície)
  const sceneCache = new Map();
  const HD_GROUND = () => true; // terén všetkých misií v jemnej kresbe (2 pixely na bod)
  function fieldGeom(m, endless) {
    const fh = H + TOP_PAD + (hasCamp(m) && !endless ? Math.round(H * CAMP_EXTRA) : 0), g2 = Object.assign({}, G);
    g2.cols = Math.min(GRID_COLS, Math.floor(W / T)); g2.gx0 = Math.floor((W - g2.cols * T) / 2);
    g2.rows = Math.floor((fh - GROUND_PAD - TOP_PAD) / T); g2.gy0 = fh - GROUND_PAD - g2.rows * T;
    g2.hc0 = Math.floor(g2.cols / 2) - 1; g2.hr0 = g2.rows - HALL_ROWS;
    g2.hallCx = g2.gx0 + g2.hc0 * T + 1.5 * T; g2.hallTop = g2.gy0 + g2.hr0 * T; g2.hallBot = g2.hallTop + HALL_ROWS * T;
    g2.zoneTopMax = g2.gy0 + (g2.rows - ZONE_MAX_ROWS) * T;
    return { fh, g2 };
  }
  function sceneFor(m, endless) {
    const { fh, g2 } = fieldGeom(m, endless), key = W + 'x' + fh + ':' + landRace() + ':' + m + (endless ? ':endless' : '');
    if (sceneCache.has(key)) return sceneCache.get(key);
    if (endless) { // nekonečná obrana: vlastná krajina, nádvorie radnice ako v obranných misiách
      const sc = buildScene(W, fh, g2, 977, ENDLESS_THEME, [], 'none', null, true); // pod radnicou tráva – dlažbu si hráč postaví sám
      sceneCache.set(key, sc);
      if (sceneCache.size > 3) sceneCache.delete(sceneCache.keys().next().value);
      return sc;
    }
    const ml = landOfMission(m), lay = castleLay(m), ti = ml.home ? HOME_THEMES[m - ml.first] : missionDef(m).theme, sd = ml.home ? m - ml.first + 1 : m;
    const sc = buildScene(W, fh, g2, 7 + sd * 13, ti, campClearRects(lay, g2), 'none', landOfMission(m).terrain, HD_GROUND(m)); // bez nádvoria: dlažbu (orkovia dosky) si hráč postaví sám
    sceneCache.set(key, sc);
    if (sceneCache.size > 3) sceneCache.delete(sceneCache.keys().next().value);
    return sc;
  }
  let prepT = 0;
  function prepareScene(m) {
    clearTimeout(prepT);
    prepT = setTimeout(() => { if (st.phase === 'map' && st.mapSel === m) sceneFor(m); }, 250);
  }
  function layoutField() {
    FH = H + TOP_PAD + (hasCamp(st.mission) && !st.endless ? Math.round(H * CAMP_EXTRA) : 0); // misie s táborom: dlhšie bojisko, posúva sa prstom; navrchu pás krajiny pod horný panel
    sizeBuf(W, FH);
    const oldHc = G.hc0, oldHr = G.hr0, had = !!scene;
    // pevný počet stĺpcov na každom zariadení (zmestí sa aj do najužšej plochy 180 px) – zmena okna tak mriežku neposúva
    G.cols = Math.min(GRID_COLS, Math.floor(W / T)); G.gx0 = Math.floor((W - G.cols * T) / 2);
    G.rows = Math.floor((FH - GROUND_PAD - TOP_PAD) / T); G.gy0 = FH - GROUND_PAD - G.rows * T; // mriežka začína pod pásom TOP_PAD
    G.hc0 = Math.floor(G.cols / 2) - 1; G.hr0 = G.rows - HALL_ROWS;
    G.hallCx = tileX(G.hc0) + 1.5 * T; G.hallTop = tileY(G.hr0); G.hallBot = G.hallTop + HALL_ROWS * T;
    G.zoneTopMax = tileY(G.rows - ZONE_MAX_ROWS);
    scene = sceneFor(st.mission, st.endless);
    if (had) { // posuň stavby, ak sa zmenila mriežka
      const dc = G.hc0 - oldHc, dr = G.hr0 - oldHr;
      for (const b of st.blds) { b.c += dc; b.r += dr; }
      for (const sn of undoStack) for (const b of sn.blds) { b.c += dc; b.r += dr; }
      // stavby, ktoré sa do užšej mriežky nezmestia, sa presunú na najbližšie voľné políčko (nikdy nezmiznú)
      const fits = b => b.c >= 0 && b.c < G.cols && b.r >= 0 && b.r < G.rows && !inHall(b.c, b.r);
      const out = st.blds.filter(b => !fits(b));
      if (out.length) {
        st.blds = st.blds.filter(fits);
        rebuildOcc();
        for (const b of out) {
          let best = null, bd = 1e9;
          for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) {
            if (inHall(c, r) || occAt(c, r)) continue;
            const d = Math.hypot(c - b.c, r - b.r) + (inZone(c, r) ? 0 : 100); // radšej v zóne
            if (d < bd) { bd = d; best = { c, r }; }
          }
          if (best) { b.c = best.c; b.r = best.r; st.blds.push(b); rebuildOcc(); }
          else st.gold += b.spent; // mriežka je plná – vráť zlato
        }
        undoStack = []; // staré snímky by mali stavby mimo mriežky
      }
      for (const o of st.enemies.concat(st.soldiers)) { o.x += dc * T; o.y += dr * T; }
    }
    if (st.king) { st.king.hx = G.hallCx; st.king.hy = G.hallTop - 12 - T; }
    rebuildOcc();
  }

  // ---------------- Hra ----------------
  // rieka spomalí každého, kto ňou brodí (po moste nie); plytčina na brode spomalí menej
  // to isté pre živý plot a bahno: kto sa nimi prediera (pešo, nie letci), ide pomalšie
  const WATER_MUL = [1, 0.5, 0.75], HEDGE_MUL = 0.7, MUD_MUL = 0.6; // bahno spomalí viac ako živý plot (nohy sa v ňom boria)
  const slowAt = (c, r) => { const o = occAt(c, r); return !!o && o !== HALL && (o.kind === 'hedge' || o.kind === 'mud') ? (o.kind === 'mud' ? MUD_MUL : HEDGE_MUL) : 0; };
  // jednotka po zemi v bahne: kreslí sa o kúsok nižšie a nohy sú zaborené (spodok postavy sa oreže), okolo nôh tmavý lem blata
  const inMud = o => !o.fly && !(o.d && o.d.fly) && (q => !!q && q !== HALL && q.kind === 'mud')(occAt(Math.floor((o.x - G.gx0) / T), Math.floor((o.y - G.gy0) / T)));
  function sunk(o, draw) {
    if (o.dead || !inMud(o)) { draw(); return; }
    const D = 2.5;
    g.save(); g.beginPath(); g.rect(-1e4, -1e4, 2e4, 1e4 + o.y - 0.5); g.clip(); g.translate(0, D); draw(); g.restore();
    const w = o.siege ? 9 : o.d && o.d.giant ? 12 : 4.5; // lem blata okolo nôh (kolies)
    g.fillStyle = '#2c1e12'; g.fillRect(Math.round((o.x - w) * 2) / 2, Math.round((o.y - 1) * 2) / 2, w * 2, 1);
    g.fillStyle = '#5c4228'; g.fillRect(Math.round((o.x - w + 1) * 2) / 2, Math.round((o.y - 1) * 2) / 2, w * 2 - 2, 0.5);
  }
  function waterMul(o) {
    const w = scene && scene.water, x = Math.round(o.x), y = Math.round(o.y);
    const hm = !o.fly && !(o.d && o.d.fly) && slowAt(Math.floor((o.x - G.gx0) / T), Math.floor((o.y - G.gy0) / T)) || 1;
    if (!w || x < 0 || y < 0 || x >= W || y >= FH) return hm;
    const k = w[y * W + x];
    if (k && Math.random() < 0.06) part(o.x + (Math.random() - 0.5) * 6, o.y - 1, (Math.random() - 0.5) * 12, -8 - Math.random() * 8, 0.35, Math.random() < 0.5 ? '#bcd8f0' : '#ffffff', 60); // čľapot
    return WATER_MUL[k] * hm;
  }

  // šírka stavby v políčkach (BUILD[k].w; dnes majú všetky budovy jedno políčko, širšia by zaberala políčka vpravo od b.c)
  const bW = b => BUILD[b.kind].w || 1;
  function bCenter(b) { return { x: tileX(b.c) + bW(b) * T / 2, y: tileY(b.r) + T / 2 }; }

  function addBuilding(kind, c, r) {
    const b = { kind, c, r, lvl: resMin(kind), hp: 0, cd: 0.5, spent: costOf(kind), flash: 0, spawnT: 1 }; // smolná veža sa stavia od úrovne 2, ohnivá od 3
    b.hp = bMaxHp(b);
    st.blds.push(b);
    rebuildOcc();
    return b;
  }

  // časovač viazaný na misiu: po reštarte či odchode na mapu sa nespustí a počas pauzy počká
  function later(fn, ms) {
    const run = st.run;
    const go = () => { if (st.run !== run) return; if (st.paused) { setTimeout(go, 200); return; } fn(); };
    setTimeout(go, ms);
  }
  // postavička nasadeného hrdinu pri radnici
  const makeHero = () => ({ x: G.hallCx, y: G.hallTop - 12 - T, hx: G.hallCx, hy: G.hallTop - 12 - T, // pred radnicou o políčko ďalej k horde
 hp: kingMax(), cd: 0, tgt: null, down: 0, anim: 0, flash: 0, isKing: true, spd: heroDef().spd * HERO_SPD * attrMul('move') });
  // výmena hrdinu pred vlnou: padnutý zostáva padnutý (až do oživenia), ostatní idú do boja zdraví
  function switchHero(id) {
    if (st.phase !== 'build' || id === st.hero || !ownsHero(id)) return;
    st.heroDead[st.hero] = !!(st.king && st.king.dead);
    setActiveHero(id);
    st.king = makeHero();
    if (st.heroDead[id]) Object.assign(st.king, { dead: true, deadT: 9, fadeT: null }); // porazený leží pred radnicou, kým ho hráč neoživí
    undoStack.length = 0; // späť by vrátilo stav s iným hrdinom
    for (let q = 0; q < 16; q++) part(st.king.x, st.king.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 30, 0.6, ['#f8d048', '#ffffff'][q % 2], 40);
    AUDIO.play('upgrade'); renderBuild(); updateHud();
  }
  // podoba stavieb trpaslíkov podľa krajiny (SNOW_MODE v buildings.js): sever sneh, Piesočný ostrov piesok, inde bez snehu
  function setSnow(land) {
    const gr = land && land.terrain && land.terrain.ground, mode = gr === 'snow' ? 'snow' : gr === 'desert' ? 'sand' : 'bare';
    if (mode === SNOW_MODE) return;
    SNOW_MODE = mode;
    if (!isNordic()) return;
    for (const k in previewCache) delete previewCache[k]; // náhľady a ikony stavieb v novej podobe
    if (ICONS.tower) buildingIcons();
  }
  function startMission(m, tier, endless) {
    st.run = (st.run || 0) + 1;
    st.mission = m;
    st.tier = tier || 0;
    st.endless = !!endless; // nekonečná obrana: vlny bez konca, kým radnica stojí
    st.tech = techFor(Math.max(m, st.unlocked)); // platí všetko, čo hráč už odomkol
    setSnow(st.endless ? null : landOfMission(m)); // stavby trpaslíkov: sneh, piesok alebo holé strechy
    layoutField(); // každá misia má vlastnú krajinu
    $('map').hidden = true;
    newGame();
    banner(st.endless ? 'Nekonečná obrana' : 'Misia ' + dispNum(m) + ': ' + missionDef(m).name + (st.tier ? ' · ' + TIERS[st.tier].name : ''));
  }
  // ---- nekonečná obrana: odomkne sa po dobytí hradu ostrova; vlny silnejú bez konca, rekord = najvyššia prežitá vlna ----
  const ENDLESS_THEME = 19; // len hnedá hlina ako v Oblasti orkov (THEMES v scene.js)
  const endlessOpen = () => st.unlocked > landLast(LANDS[0]);
  const endlessBest = () => loadJSON(sk('endlessBest'), 0);
  const startEndless = () => startMission(landLast(LANDS[0]), 0, true);

  // ---- tábor hordy (od misie 6): stavby protivníka hore na bojisku, mimo dostrelu veží (CAMP_ROLES a CAMP_PIECES sú v js/camp.js) ----
  // rasa protivníka v misii m: ľudia či orkovia podľa územia (na vlastnom ostrove nakazená vlastná rasa); ostatné územia zatiaľ opačná rasa hráča
  campLand = () => st.mission ? landOfMission(st.mission).race : null; // rasa územia pre stavby tábora (camp.js)
  // rasa tábora: na území nemŕtvych ich vlastné stavby (hrady z editora, CASTLES.undead), kým ich editor nemá, orkský tábor
  const OWN_CAMP = { undead: 1, desert: 1, elf: 1, nordic: 1 }; // územia, na ktorých stoja hrady vlastnej rasy (keď sú v js/castles.js)
  function campRace(m = st.mission) { const r = m ? landOfMission(m).race : null; return OWN_CAMP[r] && typeof CASTLES !== 'undefined' && CASTLES[r] && Object.values(CASTLES[r]).some(L => L.length) ? r : foeRace(m); }
  function foeRace(m = st.mission) { const r = m ? landOfMission(m).race : null; return r === 'human' || r === 'orc' ? r : isOrc() ? 'human' : 'orc'; }
  const CAMP_DRUM = 1.2, CAMP_TOTEM = 0.015; // bubon: horda o 20 % rýchlejšia; totem: lieči 1,5 % zdravia za sekundu
  const campLive = () => st.camp ? st.camp.parts.filter(o => o.hp > 0 && o.role !== 'trap') : []; // pasce nie sú cieľ
  const campHas = role => !!st.camp && st.camp.parts.some(o => o.role === role && o.hp > 0);
  const campPow = () => (1 + 0.2 * (diffM(st.mission) - HOME_PROVINCES - 1)) * Math.sqrt(TIERS[st.tier || 0].hp);
  // jednotka vlny vyjde z liahne svojho druhu v tábore; keď tábor také liahne mal a všetky padli, ten druh už nepríde
  function spawnFromCamp(item) {
    const bat = item.type === 'bat' && (st.camp ? campRace() : foeLook()) === 'desert'; // púštni nemajú netopiere: z pavúčieho hniezda vybehne jeden pavúk
    if (bat) item = Object.assign({}, item, { type: 'brute' });
    const pack = bat ? 1 : SPIDER_PACK;
    const all = st.camp ? st.camp.parts.filter(o => o.role === 'spawn' && (o.units || [].concat(o.skin.unit)).includes(item.type)) : []; // liaheň môže vypúšťať aj viac druhov
    const kind = foeKind(item.type, all.length ? campRace() : foeLook());
    if (kind !== item.type) { // pavúky vybehnú dva naraz
      const live = all.filter(o => o.hp > 0); if (all.length && !live.length) return;
      const o = live[Math.floor(Math.random() * live.length)], x0 = o ? o.x : null; let first = null;
      for (let k = 0; k < pack; k++) {
        const e = spawnEnemy(Object.assign({}, item, { type: kind })); if (!first) first = e;
        if (o) { e.look = campRace(); e.x = x0 + (k - 0.5) * 8; e.y = o.y + 3; const t = tileAt(e.x, e.y); if (campWallFoe(t.c, t.r)) { e.x = x0; e.y = o.y - 2; } }
        else e.x = Math.max(scene.spawn[0] + 8, Math.min(scene.spawn[1] - 8, first.x + k * 12));
      }
      if (o) for (let k = 0; k < 6; k++) part(o.x, o.y, (Math.random() - 0.5) * 24, -Math.random() * 12, 0.4, '#c6a272', 40);
      return;
    }
    if (!all.length) { spawnEnemy(item); return; }
    const live = all.filter(o => o.hp > 0);
    if (!live.length) return;
    const o = live[Math.floor(Math.random() * live.length)], e = spawnEnemy(item);
    e.look = campRace(); // z budovy tábora vyjde jednotka rasy tábora
    e.x = o.x + (Math.random() - 0.5) * 6; e.y = o.y + 3;
    { const t = tileAt(e.x, e.y); if (campWallFoe(t.c, t.r)) e.y = o.y - 2; } // liaheň tesne za hradbou: vyjde na svojom políčku, nie v hradbe
    for (let k = 0; k < 6; k++) part(o.x, o.y, (Math.random() - 0.5) * 24, -Math.random() * 12, 0.4, '#c6a272', 40);
  }
  // tábor misie z hradov editora (js/castles.js): stavby stoja v mriežke bojiska ako budovy hráča
  function makeCamp() {
    if (st.endless) return null; // nekonečná obrana je bez tábora
    const race = campRace(), lay = castleLay(st.mission);
    if (!lay || !lay.some(q => CAMP_PIECES[race][q.k])) return null;
    const pieces = CAMP_PIECES[race], mm = (1 + 0.2 * (diffM(st.mission) - HOME_PROVINCES - 1)) * TIERS[st.tier || 0].hp;
    return {
      rocks: [], race, paving: campPaving(lay),
      parts: lay.filter(q => pieces[q.k]).map((q, i) => {
        const pc = pieces[q.k], lvl = pc.fixed ? 1 : q.l || 1, hp = CAMP_ROLES[pc.role].hp * (pc.hp || 1) * mm * campHpMul(lvl), [w, h] = campSize(pc);
        return { kind: q.k, role: pc.role, skin: pc, units: pc.role === 'spawn' ? campUnits(pc, q) : null, lvl, c: q.c, r: q.r, x: tileX(q.c) + w * T / 2, y: tileY(q.r + h), hp, max: hp, cd: 3 + i * 1.5, flash: 0, fired: 0,
          mask: CAMP_WALLS[q.k] ? campWallMask(lay, q) : null, bld: CAMP_WALLS[q.k] ? campWallBld(lay, q) : 0 }; // hradby a palisády sa spájajú ako v hre (aj s vežami)
      }),
    };
  }
  function nearestCampPart(x, y) {
    let best = null, bd = 1e9;
    for (const o of campLive()) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  const campAim = o => ({ x: o.x, y: o.y - Math.min(12, o.skin.spr(o, 0).h * 0.4) });
  // zásah stavby tábora; zničená stavba prinesie zlato
  function hitCamp(o, dmg) {
    if (!o || o.hp <= 0 || o.role === 'trap') return; // pasce sa zničiť nedajú
    o.hp -= dmg * (o.hardT > 0 ? HARD.mul : 1); o.flash = 0.08; // spevnená kováčom
    if (o.role === 'keep' && isAssault()) updateHud(); // pruh srdca hradu
    for (let k = 0; k < 2; k++) part(o.x + (Math.random() - 0.5) * 10, o.y - 8, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.4, '#4a2e1a', 90);
    if (o.hp > 0) return;
    AUDIO.play('crumble'); st.shake = Math.max(st.shake, 0.2);
    for (let k = 0; k < 26; k++) part(o.x + (Math.random() - 0.5) * 16, o.y - Math.random() * 18, (Math.random() - 0.5) * 60, -Math.random() * 50, 0.9, ['#3c3846', '#22202a', '#4a2e1a', '#f89838'][k % 4], 110);
    const gold = Math.round(CAMP_ROLES[o.role].gold * (1 + 0.1 * (st.mission - HOME_PROVINCES)));
    if (!isAssault()) { st.gold += gold; st.chestRun += gold; st.texts.push({ x: o.x, y: o.y - 22, s: '+' + gold, life: 1.4, max: 1.4 }); }
    if (o.role === 'wall') { st.campV++; computeFlow(); } // zbúraná hradba či brána otvorí cestu
    if (CAMP_JOIN[o.kind] && st.camp) { // susedné hradby sa preskladajú bez zbúranej stavby – zvislý úsek dostane koncovku, nie odseknutý koniec
      const live = st.camp.parts.filter(q => q.hp > 0);
      for (const q of live) if (CAMP_WALLS[q.kind]) { q.mask = campWallMask(live, q); q.bld = campWallBld(live, q); }
    }
    if (o.role === 'keep') { st.shake = 0.6; for (const q of campLive()) hitCamp(q, q.hp + 1); } // srdce padlo – zrúti sa celý tábor
    updateHud();
  }
  // pasca tábora: jama s ostňami zraní, ohnivá jama zapáli, medvedia pasca zraní a na chvíľu chytí (potom sa nastavuje)
  function campTrap(o, dt) {
    o.armT = Math.max(0, (o.armT || 0) - dt);
    const V = o.victims || (o.victims = new Map()); // kto už pascu spustil: jama zraní každého raz, ohnivá jama znova až o 3 s
    for (const [u, t] of V) if (t !== Infinity) { if (t - dt <= 0) V.delete(u); else V.set(u, t - dt); }
    const [w, h] = campSize(o.skin), x0 = tileX(o.c), y0 = tileY(o.r), x1 = x0 + w * T, y1 = y0 + h * T, pw = campPow();
    const us = st.king && !st.king.dead ? st.soldiers.concat([st.king]) : st.soldiers;
    for (const u of us) {
      if (u.dead || u.fly || V.has(u) || u.x < x0 + 2 || u.x >= x1 - 2 || u.y < y0 + 2 || u.y >= y1 - 2) continue;
      if (o.kind === 'pit') { V.set(u, Infinity); hitUnit(u, 10 * pw); for (let k = 0; k < 4; k++) part(u.x, u.y - 2, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, '#bcc0cc', 80); }
      else if (o.kind === 'firepit') { V.set(u, 3); u.burnT = 3; u.burnDps = 4 * pw; AUDIO.play('fire'); }
      else if (o.kind === 'beartrap' && !(o.armT > 0)) { V.set(u, Infinity); hitUnit(u, 6 * pw); u.stunT = 2.5; o.armT = 6; o.flash = 0.1; AUDIO.play('clang'); }
    }
  }
  // medzi vlnami horda stojace stavby tábora čiastočne opraví (zbúrané už nepostaví)
  const repairCamp = () => { for (const o of campLive()) o.hp = Math.min(o.max, o.hp + o.max * 0.25); };
  // opravár protivníka: z každej stojacej dielne hradu jeden, ďalší vyjde až keď ho hráč zabije (ako remeselník hráča);
  // opravuje najviac poškodenú stavbu hradu, ku ktorej sa dostane, inak stojí pri dielni
  function masonHome(o, dt) {
    if (st.phase !== 'battle' || st.enemies.some(e => e.d.mends && e.home === o && !e.dead)) return;
    if (o.masonT == null) o.masonT = 0.6;
    if ((o.masonT -= dt) > 0) return;
    o.masonT = HELPER_RESPAWN;
    const e = spawnEnemy({ type: 'mason', hpMul: isAssault() ? st.assaultHp : st.waveHp || 1 }), t = tileAt(o.x, o.y + 3);
    e.home = o; e.look = campRace(); e.entry = false; e.x = o.x + 1; e.y = campWallFoe(t.c, t.r) ? o.y - 2 : o.y + 3; e.hx = e.x; e.hy = e.y;
    for (let k = 0; k < 4; k++) part(o.x, o.y, (Math.random() - 0.5) * 20, -Math.random() * 10, 0.3, '#c6a272', 40);
  }
  // miesto pri stavbe hradu, kam opravár dôjde (radšej zvnútra hradu – nad stavbou alebo vedľa nej); null = nedostane sa k nej
  function masonSpot(e, o, dist) {
    const [w, h] = campSize(o.skin); let best = null, bd = 1e9;
    for (let r = o.r - 1; r <= o.r + h; r++) for (let c = o.c - 1; c <= o.c + w; c++) {
      if (c < 0 || r < 0 || c >= G.cols || r >= G.rows || campWallFoe(c, r)) continue;
      if ((c === o.c - 1 || c === o.c + w) === (r === o.r - 1 || r === o.r + h)) continue; // len políčka pri hranách, nie rohy ani stavba sama
      const d = dist[r * G.cols + c] + (r === o.r + h ? 4 : 0);
      if (d < bd) { bd = d; best = { x: tileX(c) + T / 2, y: tileY(r) + T / 2 + 3 }; }
    }
    return best;
  }
  function updateMason(e, dt) {
    e.attacking = false; e.foe = null; e.mending = false;
    const hurt = o => o.hp > 0 && o.hp < o.max && o.role !== 'trap';
    if (e.fix && (!hurt(e.fix) || e.fixV !== st.campV)) e.fix = null;
    if (!e.fix && (e.fixT = (e.fixT || 0) - dt) <= 0) {
      e.fixT = 0.5;
      const L = st.camp ? st.camp.parts.filter(hurt).sort((a, b) => a.hp / a.max - b.hp / b.max) : [];
      if (L.length) {
        const a = tileAt(e.x, e.y), dist = distField(a.r * G.cols + a.c, campBlocks().map(v => v ? 0 : 1));
        for (const o of L) { const s = masonSpot(e, o, dist); if (s) { e.fix = o; e.fixAt = s; e.fixV = st.campV; break; } }
      }
    }
    const o = e.fix, tx = o ? e.fixAt.x : e.hx, ty = o ? e.fixAt.y : e.hy, d = Math.hypot(tx - e.x, ty - e.y);
    if (d > (o ? (e.atFix ? 12 : 4) : 2)) { e.atFix = false; campStep(e, tx, ty, e.spd * (e.chillT > 0 ? 0.5 : 1), dt); return; }
    if (!o) return;
    e.atFix = e.mending = true;
    o.hp = Math.min(o.max, o.hp + MASON_RATE * campPow() * dt); if (foeK(e) === 'nsmith') o.hardT = HARD.t;
    const prev = e.hamT || 0; e.hamT = prev - dt;
    if (prev >= 0.13 && e.hamT < 0.13) { // kladivo dopadá: úder a iskry
      AUDIO.play('thud');
      for (let k = 0; k < 4; k++) part(e.x + (o.x - e.x) * 0.5 + (Math.random() - 0.5) * 8, e.y - 6, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.35, k % 2 ? '#f8d048' : '#c6a272', 80);
    }
    if (e.hamT <= 0) e.hamT = 0.5;
  }
  const MASON_RATE = 6; // koľko zdravia za sekundu (ako remeselník hráča na 1. úrovni; rastie so silou hradu)
  // opravár stojí v hrade: vojsko, vtáky a veže si ho nevšímajú, kým nie sú pri ňom
  const masonFar = (e, x, y) => !!e.d.mends && Math.hypot(e.x - x, e.y - y) > 40;
  function updateCamp(dt) {
    const C = st.camp;
    if (!C) return;
    const pw = campPow(), a = st.mission - HOME_PROVINCES;
    for (const u of st.soldiers) if (u.burnT > 0 && !u.dead) { // vojak horí (ohnivá jama tábora)
      u.burnT -= dt; u.hp -= u.burnDps * dt;
      if (Math.random() < 0.3) part(u.x + (Math.random() - 0.5) * 4, u.y - Math.random() * 10, 0, -12, 0.4, Math.random() < 0.5 ? '#f89838' : '#d83818', -10);
      if (u.hp <= 0) hitUnit(u, 1);
    }
    for (const o of C.parts) {
      o.flash = Math.max(0, o.flash - dt); o.fired = Math.max(0, o.fired - dt);
      if (o.hp <= 0) continue;
      if (o.role === 'trap') { campTrap(o, dt); continue; }
      if (o.kind === 'workshop') masonHome(o, dt);
      o.cd -= dt;
      if (o.role === 'bombard' && o.cd <= 0) { // balvan na budovu najbližšie k táboru (hradby, veže…), inak na radnicu
        o.cd = Math.max(5, 8 - 0.5 * a);
        let b = null, bd = 1e9;
        for (const q of st.blds) { if (!BUILD[q.kind].hp || TRAPS[q.kind]) continue; const c = bCenter(q), d = Math.hypot(c.x - o.x, c.y - o.y); if (d < bd) { bd = d; b = q; } }
        let u = null; // pri útoku na hrad mieri na najbližší oddiel vojska
        if (isAssault()) for (const q of st.soldiers) if (!q.dead && !q.fly && (!u || Math.hypot(q.x - o.x, q.y - o.y) < Math.hypot(u.x - o.x, u.y - o.y))) u = q;
        if (u) b = null;
        const tx = u ? u.x : b ? bCenter(b).x : G.hallCx + (Math.random() - 0.5) * 20, ty = u ? u.y : b ? tileY(b.r) + 8 : G.hallTop + 6, sx = o.x, sy = o.y - (o.kind === 'ballista' && OBSPR.trebFrames && campRace() === 'orc' ? 34 : o.kind === 'ballista' && campRace() === 'nordic' ? o.skin.spr(o, 0).h - 8 : 14); // trebuchet z PixelLabu je vysoký – balvan vyletí z vrchu ramena
        C.rocks.push({ sx, sy, x: sx, y: sy, gy: sy, tx, ty, t: 0, dur: 1.4 + Math.hypot(tx - sx, ty - sy) / 240, h: 50, tgt: u ? null : b || HALL, dmg: 26 * pw * campPowMul(o.lvl), ball: campRace() === 'nordic' });
        o.fired = 0.8; AUDIO.play('clang');
        if (campRace() === 'nordic') for (let k = 0; k < 9; k++) part(sx + (Math.random() - 0.5) * 4, sy, (tx - sx) * 0.08 + (Math.random() - 0.5) * 14, 4 + Math.random() * 10, 0.4 + Math.random() * 0.3, ['#f8d048', '#f89838', '#787d8a'][k % 3], -6); // výstrel z dela
      } else if (o.role === 'tower' && o.cd <= 0) { // šíp na najbližšiu jednotku hráča v dosahu
        let tg = null, td = 84;
        for (const u of st.soldiers) { if (u.dead) continue; const d = Math.hypot(u.x - o.x, u.y - (o.y - 24)); if (d < td) { td = d; tg = u; } }
        const kk = st.king; if (kk && !kk.dead && !(kk.tpBack > 0) && Math.hypot(kk.x - o.x, kk.y - (o.y - 24)) < td) tg = kk; // aj na hrdinu
        if (!tg) { o.cd = 0.3; continue; }
        o.cd = 1.5;
        st.eproj.push({ x: o.x, y: o.y - 28, tx: tg.x, ty: tg.y - (tg.fly ? 16 : 6), tgt: tg, dmg: 5 * pw * campPowMul(o.lvl) });
      } else if (o.role === 'totem') { // horda sa pomaly lieči
        for (const e of st.enemies) if (!e.dead && e.hp < e.max && healable(e)) {
          e.hp = Math.min(e.max, e.hp + healBase(e) * CAMP_TOTEM * (1 + 0.25 * (o.lvl - 1)) * dt); // vyšší totem lieči rýchlejšie
        }
        // bez svetielok (kaplnka v dedine nič neprská) – liečenie je opísané v ponuke tábora
      } else if (o.role === 'drum' && o.cd <= 0) { // údery bubna (len efekt, zrýchlenie hordy platí stále)
        o.cd = 0.5;
        for (let k = 0; k < 3; k++) part(o.x + (Math.random() - 0.5) * 10, o.y - 12, (Math.random() - 0.5) * 30, -8 - Math.random() * 8, 0.3, '#ccb08a', 30);
      }
    }
    for (const r of C.rocks) { // balvany z orkských katapultov
      r.t += dt / r.dur;
      const t = Math.min(1, r.t);
      r.x = r.sx + (r.tx - r.sx) * t; r.gy = r.sy + (r.ty - r.sy) * t; r.y = r.gy - Math.sin(Math.PI * t) * r.h;
      if (r.t < 1) continue;
      r.done = true;
      if (r.tgt === HALL) hitHall(r.dmg * 0.6, r.tx);
      else if (st.blds.includes(r.tgt)) hitBuilding(r.tgt, r.dmg);
      for (const u of st.soldiers) if (!u.dead && !u.fly && Math.hypot(u.x - r.tx, u.y - r.ty) < 12) hitUnit(u, r.dmg * 0.4);
      st.shake = Math.max(st.shake, 0.12);
      for (let k = 0; k < 12; k++) part(r.tx, r.ty - 2, (Math.random() - 0.5) * 50, -Math.random() * 35, 0.5, ['#3c3846', '#625a6c', '#967048'][k % 3], 100);
      if (st.phase !== 'battle') return;
    }
    C.rocks = C.rocks.filter(r => !r.done);
  }

  // ---- obliehacie stroje hráča: kupujú sa v záložke Stroje, vyrazia so začiatkom vlny a ostávajú na bojisku ----
  const SIEGE = {
    ram:   { hp: 340, spd: 11, dmg: 70, cd: 1.6,  armor: 0.5, spr: 'siegeRam' },                // ide rovno na tábor a rozbíja ho
    cat:   { hp: 170, spd: 13, dmg: 55, cd: 3.6,  armor: 0.8, spr: 'siegeCat', range: 105 },   // balvany na stavby tábora
  };
  function spawnSiege(kind, x, y) {
    const d = SIEGE[kind], a = Math.max(0, diffM(st.mission) - HOME_PROVINCES - 1), sm = 1 + 0.06 * perk('siege'), hp = d.hp * (1 + 0.15 * a) * sm;
    st.soldiers.push({ siege: kind, x: x != null ? x : G.hallCx + (Math.random() - 0.5) * 10, y: y != null ? y : G.hallTop - 4, hx: x, hy: y, hp, max: hp, dmg: d.dmg * (1 + 0.15 * a) * sm, spd: d.spd, armor: d.armor, spr: d.spr, cd: 0.5, fired: 0, tgt: null, anim: 0, flash: 0, dead: false, slot: st.soldierN++ });
    const u = st.soldiers[st.soldiers.length - 1];
    for (let k = 0; k < 8; k++) part(u.x, u.y - 2, (Math.random() - 0.5) * 30, -Math.random() * 14, 0.4, '#c6a272', 40);
  }
  const GIANT_HUNT = 140; // do tejto vzdialenosti idú obliehacie stroje po obrovi
  function nearestGiant(x, y, rad) {
    let best = null, bd = rad;
    for (const e of st.enemies) if (!e.dead && e.d.giant) { const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  // katapult: balvan na bod; campT = stavba tábora, ktorú má zasiahnuť
  function catRock(u, tx, ty, dmg, campT) {
    u.aimP = { x: tx, y: ty }; // natočí sa k cieľu
    if (isNordic()) { // poľné delo trpaslíkov: železná guľa letí plochejšie a rýchlejšie, pri dopade vybuchne
      const up = ty <= u.y, x = u.x, y = u.y + (up ? -19 : 3), d = Math.hypot(tx - x, ty - y);
      st.proj.push({ k: 'rock', arc: true, cannon: true, sx: x, sy: y, x, y, tx, ty, t: 0, dur: Math.max(0.35, d / 190), h: 6 + d * 0.1, dmg, splash: 20, campT, siege: true });
      u.cd = SIEGE.cat.cd; u.fired = 1.0; u.muz = { x, y, d: up ? -1 : 1 }; cannonBlast(x, y, up ? 6 : 2); AUDIO.play('boom');
      return;
    }
    const sx = u.x, sy = u.y - (isUndead() ? 17 : isDesert() ? 22 : isElf() ? 21 : 12), dist = Math.hypot(tx - sx, ty - sy); // lebka vyletí z lyžice lebkometu (vyššie ako balvan z katapultu)
    st.proj.push({ k: 'rock', arc: true, sx, sy, x: sx, y: sy, tx, ty, t: 0, dur: Math.max(0.5, dist / 120), h: 14 + dist * 0.25, dmg, splash: 20, campT, siege: true, fire: isOrc(), skull: isUndead(), sun: isDesert(), seed: isElf() }); // púštny vrhač hádže pieskovcový balvan so zlatým slnkom // orkský vrhač hádže sud horiacej smoly, lebkomet nemŕtvych lebku v tyrkysovom ohni
    u.cd = SIEGE.cat.cd; u.fired = 1.0; AUDIO.play('bolt');
  }
  // úder baranidla: kmeň sa napriahne a vyrazí, náraz (hit) padne RAM_HIT pred koncom
  const RAM_SWING = 0.55, RAM_HIT = 0.12;
  function ramStrike(u, hit) { u.cd = SIEGE.ram.cd; u.swing = RAM_SWING; u.ramHit = () => { AUDIO.play('crumble'); hit(); }; }
  // miesto baranidla pri tábore: baranidlo útočí len zdola alebo zhora, preto stojí na voľnom políčku pod políčkom stavby
  // (alebo nad ním) a na jedno políčko stavby útočí najviac jedno baranidlo; vyberie najbližšie voľné a drží ho, kým stavba stojí
  function ramSlot(u) {
    if (u.ramV !== st.campV || !u.ramBad) { u.ramV = st.campV; u.ramBad = new Set(); } // zbúraná hradba otvorila cestu – nedostupné skúsi znova
    if (u.ramSlot && u.ramSlot.o.hp > 0) return u.ramSlot;
    const live = campLive(), full = new Set(), taken = new Set(), rams = [];
    for (const o of live) { const [w, h] = campSize(o.skin); for (let k = 0; k < w; k++) for (let j = 0; j < h; j++) full.add((o.c + k) + ',' + (o.r + j)); }
    for (const q of st.soldiers) if (q !== u && q.siege === 'ram' && !q.dead && q.ramSlot && q.ramSlot.o.hp > 0) { taken.add(q.ramSlot.key); rams.push(q.ramSlot); }
    let best = null, bd = 1e9;
    for (const o of live) {
      const [w, h] = campSize(o.skin);
      for (let k = 0; k < w; k++) {
        const c = o.c + k, key = c + ',' + o.r;
        if (taken.has(key) || u.ramBad.has(key)) continue;
        for (const up of [true, false]) { // up = stojí pod stavbou a búši nahor
          const r = up ? o.r + h : o.r - 1;
          if (r < 0 || r >= G.rows || full.has(c + ',' + r)) continue;
          const x = tileX(c) + T / 2, y = up ? o.y + 6 : tileY(o.r) - 6, d = Math.hypot(x - u.x, y - u.y) + (rams.some(q => Math.hypot(q.x - x, q.y - y) < SIEGE_GAP) ? 1000 : 0); // tesne vedľa iného baranidla len keď iné miesto nie je
          if (d < bd) { bd = d; best = { o, key, up, x, y }; }
        }
      }
    }
    return (u.ramSlot = best);
  }
  // obliehacie stroje útočia len na stavby (tábor hordy) a na obrov (ich slabina), na bežnú hordu nie:
  // baranidlo ide na tábor, katapult ho ostreľuje z dostrelu; bez tábora čakajú pri šíku
  // tlačidlo obrana/útok ich neovplyvňuje – tábor hordy idú búrať vždy
  // obliehací stroj sa nešmýka do boku: keď ide iným smerom, ako je natočený, najprv sa na mieste otočí (po osminách) a až potom sa pohne
  const SIEGE_GAP = 26; // odstup medzi strojmi hráča (kresba stroja je široká asi 24 bodov)
  // stroj tesne pred týmto na jeho ceste: počká, kým sa pohne ďalej (najviac 2 s, potom ho obíde)
  function siegeAhead(u, dx, dy, dt) {
    const d = Math.hypot(dx, dy) || 1;
    const block = st.soldiers.some(o => { if (o === u || !o.siege || o.dead) return false;
      const ox = o.x - u.x, oy = o.y - u.y, q = Math.hypot(ox, oy);
      return q < SIEGE_GAP && q > 0.1 && (ox * dx + oy * dy) / (d * q) > 0.6 && o.siegeGo && (o.gox * dx + o.goy * dy > 0 || o.slot < u.slot); });
    if (!block) { u.waitS = Math.max(0, (u.waitS || 0) - dt); return false; }
    u.waitS = (u.waitS || 0) + dt;
    return u.waitS < 2;
  }
  // poradie stroja medzi strojmi jeho druhu (0, 1, …): podľa neho stoja vedľa seba
  const siegeIdx = u => st.soldiers.filter(o => o.siege === u.siege && !o.dead).indexOf(u);
  const SIEGE_TURN = 0.12; // s na jednu osminu otočky
  function siegeFace(u, want, dt) { // natočí stroj k smeru want postupne; true = už je natočený
    if (u.face8 == null) u.face8 = want;
    if (u.face8 === want) { u.turnT = 0; return true; }
    u.turnT = (u.turnT || 0) + dt;
    if (u.turnT >= SIEGE_TURN) { u.turnT = 0; u.face8 = (u.face8 + ((want - u.face8 + 8) % 8 <= 4 ? 1 : 7)) % 8; }
    return u.face8 === want;
  }
  function siegeMove(u, tx, ty, spd, dt) {
    const a = tileAt(u.x, u.y), b = tileAt(tx, ty);
    let wx = tx, wy = ty;
    if (a.c !== b.c || a.r !== b.r) { // cesta po políčkach ako vojaci (brány, hradby)
      u.repath = (u.repath || 0) - dt;
      if (u.repath <= 0 || !u.at || u.at.c !== a.c || u.at.r !== a.r || !u.goal || u.goal.c !== b.c || u.goal.r !== b.r) { u.next = knightStep(a, b); u.at = a; u.goal = b; u.repath = 0.3; }
      if (!u.next) return false;
      wx = tileX(u.next.c) + T / 2; wy = tileY(u.next.r) + T / 2 + 3;
    }
    const dx = wx - u.x, dy = wy - u.y;
    if (Math.hypot(dx, dy) < 0.5) return true;
    if (u.face8 == null) u.face8 = dir8(dx, dy);
    const want = Math.atan2(dy, dx), cur = u.face8 * Math.PI / 4, diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    u.siegeGo = true; u.gox = dx; u.goy = dy;
    if (Math.abs(diff) > Math.PI / 6) { siegeFace(u, dir8(dx, dy), dt); return false; } // iný smer: otáča sa na mieste
    u.turnT = 0;
    if (st.phase === 'battle' && siegeAhead(u, dx, dy, dt)) return false;
    return moveTo(u, wx, wy, spd, dt);
  }
  function updateSiege(u, dt) {
    u.flash = Math.max(0, u.flash - dt); u.cd = Math.max(0, u.cd - dt); u.fired = Math.max(0, u.fired - dt);
    if (u.swing > 0) { u.swing = Math.max(0, u.swing - dt); if (u.ramHit && u.swing <= RAM_HIT) { const hit = u.ramHit; u.ramHit = null; hit(); } } // náraz padne ku koncu úderu
    else u.ramHit = null;
    u.siegeGo = false; // či práve ide (odstupy strojov)
    const fm = st.form || { inf: { x: G.hallCx, y: musterYOf() }, arc: { x: G.hallCx, y: musterYOf() + 16 } };
    const nth = siegeIdx(u), side = (nth % 2 ? 1 : -1) * (18 + 28 * Math.floor(nth / 2)); // stroje jedného druhu stoja vedľa seba s medzerou
    const clampX = x => Math.max(G.gx0 + 8, Math.min(G.gx0 + G.cols * T - 8, x));
    const spd = u.spd * 1.5 * waterMul(u), go = (x, y) => siegeMove(u, x, y, spd * backMul(u, x, y), dt); // po vlastnej ceste rýchlejšie, aby stačili šíku; otáča sa na mieste
    if (st.phase !== 'battle' && u.hx != null) { // po vlne dôjde sám (rýchlejšie, ako hrdina) na svoje štartové miesto pred zónou a otočí sa k horde
      if (Math.hypot(u.hx - u.x, u.hy - u.y) > 1) siegeMove(u, u.hx, u.hy, Math.max(30, spd * 1.4), dt); else siegeFace(u, 6, dt);
      return;
    }
    let giant = nearestGiant(u.x, u.y, GIANT_HUNT); // obor nablízku má prednosť pred táborom aj pred šíkom
    let camp = !giant ? nearestCampPart(u.x, u.y) : null; // tábor hordy je ich prednostný cieľ – tlačidlo obrana/útok sa ich netýka
    if (u.siege === 'ram') {
      if (giant) u.tgt = giant;
      if (u.swing > 0) return; // dokončí rozbehnutý úder
      const slot = camp ? ramSlot(u) : null;
      if (slot) { // tábor má prednosť – hordy si nevšíma; postaví sa pod políčko stavby (alebo nad ne) a búši kolmo
        if (Math.hypot(slot.x - u.x, slot.y - u.y) > 1.5) {
          go(slot.x, slot.y);
          const a = tileAt(u.x, u.y), b = tileAt(slot.x, slot.y);
          if (!u.next && (a.c !== b.c || a.r !== b.r)) { u.ramBad.add(slot.key); u.ramSlot = null; } // k tomuto políčku cesta nevedie – skúsi iné
          return;
        }
        if (!siegeFace(u, slot.up ? 6 : 2, dt)) return; // k stavbe sa najprv otočí na mieste
        if (u.cd > 0) return;
        ramStrike(u, () => { st.shake = Math.max(st.shake, 0.08); hitCamp(slot.o, u.dmg); });
        return;
      }
      if (camp) { go(clampX(fm.inf.x + side), fm.inf.y - 6); return; } // všetky políčka sú obsadené inými baranidlami – čaká pri šíku
      if (u.tgt && (u.tgt.dead || !u.tgt.d.giant)) u.tgt = null;
      const t = u.tgt; // bez tábora búši len do obra – na bežnú hordu nejde
      if (!t) { go(clampX(fm.inf.x + side), fm.inf.y - 6); return; }
      const up = u.y >= t.y; // útočí len zdola alebo zhora: postaví sa pod cieľ (nad cieľ) a búši kolmo
      if (Math.abs(t.x - u.x) > 5 || Math.abs(t.y - u.y) > 10) { go(t.x, t.y + (up ? 6 : -6)); return; }
      if (!t.foe) t.foe = u; // horda sa s ním pobije (má hrubé pancierovanie)
      if (!siegeFace(u, up ? 6 : 2, dt)) return; // k obrovi sa najprv otočí na mieste
      if (u.cd > 0) return;
      ramStrike(u, () => { st.shake = Math.max(st.shake, 0.06); if (!t.dead && Math.hypot(t.x - u.x, t.y - u.y) < 16) damage(t, u.dmg * (t.d.giant ? 1 : 0.6), true); });
      return;
    }
    if (u.siege === 'cat') {
      if (giant && foeSpr(giant.d.spr, giant) === 'siegeTower') { giant = null; camp = nearestCampPart(u.x, u.y); } // na obliehaciu vežu nestrieľa
      // strieľa len na cieľ na dostrel a nanajvýš 2 polia vodorovne od svojej osi (nie šikmo cez pol bojiska)
      const reach = (t, add) => t && Math.hypot(t.x - u.x, t.y - u.y) <= SIEGE.cat.range + add && Math.abs(t.x - u.x) <= 2 * T;
      if (u.cd <= 0) { // obor na dostrel, inak stavba tábora – do bežnej hordy nestrieľa
        if (reach(giant, 15)) catRock(u, giant.x, giant.y - 4, u.dmg);
        else if (reach(camp, 6)) catRock(u, camp.x, camp.y - 4, u.dmg, camp);
      }
      if (u.fired > 0.3) return; // kým rameno letí, stojí na mieste
      // cieľ na dostrel: stojí a strieľa – nepresúva sa na presné miesto (susedné katapulty pri jednom cieli by sa odtláčali a krútili)
      const crowded = st.soldiers.some(o => o !== u && o.siege === 'cat' && !o.dead && Math.hypot(o.x - u.x, o.y - u.y) < SIEGE_GAP); // iný katapult tesne vedľa: rozostúpia sa do radov
      if ((giant ? reach(giant, 15) : reach(camp, 6)) && !crowded) return;
      // katapulty stoja v dvoch radoch nad sebou (párne vyššie, nepárne nižšie) – pri presune do boku sa minú, neodtláčajú sa
      const lane = (nth % 2 ? -1 : 1) * 12;
      const gx = giant ? clampX(giant.x + side * 0.8) : camp ? clampX(camp.x + side * 0.8) : clampX(fm.arc.x + side * 1.4);
      const gy = (giant ? Math.max(giant.y + SIEGE.cat.range - 20, fm.inf.y - 20) : camp ? camp.y + SIEGE.cat.range - 12 : fm.arc.y + 18) + lane;
      if (Math.hypot(gx - u.x, gy - u.y) > 5) go(gx, gy); // drobné odtlačenie susedom ho nepohne ani neotočí
    }
  }

  function newGame() {
    undoStack = [];
    Object.assign(st, {
      wave: 0, chestRun: 0, gold: Math.round((DIFF.startGold + DIFF.startGoldMission * (diffM(st.mission) - 1)) * (1 + 0.05 * perk('treasury'))), hallLvl: 1, volleyLvl: 1, volleyT: 0, boss: null, buildTab: 'towers', tool: null, sel: null, shake: 0, soldierN: 0,
      blds: [], paving: {}, enemies: [], soldiers: [], form: null, proj: [], eproj: [], drops: [], parts: [], texts: [], marks: [], spawnQ: [],
      cryT: 0, cryCd: 0, freezeCd: 0, fireCd: 0, boltCd: 0, shieldCd: 0, healCd: 0, fwCd: 0, tpCd: 0, rageCd: 0, roarCd: 0, axeCd: 0, axes: [], curseCd: 0, guardCd: 0, dreadCd: 0, curseFx: [], totemCd: 0, poisonCd: 0, hexCd: 0, totems: [], clouds: [], pools: [], chargeCd: 0, hideCd: 0, feastCd: 0, swarmCd: 0, drainCd: 0, undyCd: 0, soulBeam: null, reapCd: 0, oathCd: 0, bannerCd: 0, banners: [], sandCd: 0, blessCd: 0, wrathCd: 0, sunRays: [], stompCd: 0, stoneCd: 0, sinkCd: 0, quakes: [], sinks: [], eyeCd: 0, judgeCd: 0, chainCd: 0, eyes: [], redChains: [], galeCd: 0, moonCd: 0, rebirthCd: 0, rootsCd: 0, thornsCd: 0, graspCd: 0, fanCd: 0, snareCd: 0, huntCd: 0, fans: [], snares: [], gales: [], moons: [], roots: [], grasps: [], reapFx: [], shields: [], fireWalls: [], heroDead: {},
      spellSel: null, siegeOrder: [], siegePick: null, fallFx: [], blasts: [], healFx: [], bolts: [], hallHolyT: 0, stance: isAssaultM(st.mission) && !st.endless ? 'attack' : 'defend', introPan: null, // v misiách začína armáda v obrane, pri útoku na hrad útočí
    });
    rebuildOcc(); // nová misia: zabudni obsadenie políčok aj cesty hordy z predošlej hry
    makeOre();
    st.camp = makeCamp(); // od misie 6 si horda hore na bojisku rozloží tábor
    Object.assign(st, { deps: [], depN: 0, armyPick: null, assaultSpent: 0, assaultDone: false, assaultKing: false, campV: 0, ePaths: null });
    rebuildOcc(); // cesta hordy už s hradbami tábora (a pri útoku bez radnice)
    if (isAssault()) st.gold = st.chest || 0; // útok na hrad: vojsko sa platí zlatkami z truhlice
    st.hallHp = hallMax();
    st.king = makeHero();
    $('title').hidden = true; $('over').hidden = true;
    $('hud').hidden = false;
    enterBuild();
  }

  // ---- obtiažnosť (laďené simuláciou celej kampane) ----
  // zdravie rastie v rámci misie (hpWave) aj s misiou (hpMission), zloženie hordy sa posúva o typeShift vĺn na misiu
  const DIFF = {
    // sila nepriateľov podľa misie (násobok zdravia v 1. vlne) – misia 1 je úvodná a ľahká, misia 10 skúška
    missionHp: [0.95, 1.5, 2.3, 2.55, 2.55, 2.7, 2.9, 3.4, 3.2, 4.0, // 6–10 silnejšie: hráč má stajne, zbrojnicu a sokoly
      3.6, 3.8, 4.0, 4.2, 4.4, 4.6, 4.8, 5.0, 5.2], // misie 11–19 (všetky misie majú 10 vĺn)
    copperHp:  [1, 1, 1, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15], // medená od misie 4 tuhšia (hrdina má schopnosti)
    hpWave: 1.10, hpWaveMission: 0.006, hpMission: 0.25,   // rast zdravia počas misie (neskoršie misie rastú rýchlejšie)
    countWave: 2, countMission: 1,                         // počet nepriateľov vo vlne
    typeShift: 0.8, bruteFrom: 5, bruteRate: 0.03,         // ako rýchlo pribúdajú orkovia a surovci
    startGold: 210, startGoldMission: 80, goldMission: 0.15, // ekonomika (každá misia začína od nuly)
    bossBase: 0.6, bossMission: 0.33, bossLast: 1.0,       // sila vojvodcu v 5. a 10. vlne
    pBear: 0.07, pWolf: 0.1,
    pArcher: 0.12, pBat: 0.12, pRam: 0.05, pShaman: 0.04, pSapper: 0.06, // podiel nových nepriateľov
  };
  // obtiažnosť misie: do 19. rastie s číslom misie, ďalej pomalšie (inak by počty a sila hordy pri 76 misiách prerástli všetko)
  const diffM = m => m <= 19 ? m : 19 + (m - 19) * 0.3;
  const missionHpOf = m => DIFF.missionHp[m - 1] || DIFF.missionHp[18] + 0.15 * (diffM(m) - 19);
  const goldMul = () => (1 + DIFF.goldMission * (diffM(st.mission) - 1));
  const ENDLESS_HP = 1.09, ENDLESS_BASE = 0.55; // nekonečná obrana: horda začne na 55 % sily 10. misie a každá vlna pridá 9 % zdravia
  // ---- truhlica: zlatky na útok na hrad; plní sa v obranných misiách (podiel zo zabitých + neminuté zlato pri výhre) ----
  function addChest(n) { n = Math.max(0, Math.round(n)); st.chest = (st.chest || 0) + n; saveJSON(sk('chest'), st.chest); updateChest(); return n; }
  const chestTxt = n => '<img class="chest" src="' + ICONS.chest + '">' + n;
  const updateChest = () => { const c = document.querySelector('#chestBox span'); if (c) c.textContent = st.chest || 0; };

  // nekonečná obrana: len roj – trubce, od 2. vlny pľuvači (šestina až tretina), od 3. roje múch (do 15 %), od 4. štítonoši (do pätiny), od 5. vrtáre (do 12 %), od 6. matka kukiel (od 12. dve), od 7. kyselinové bomby (do 12 %)
  // podiel hmyzu v misiách: 15 % v 1. misii, každou misiou o 2 % viac (najviac 35 %), na ostrove roja takmer všetko
  const insectShare = m => landOfMission(m).race === 'swarm' ? 0.8 : Math.min(0.35, 0.15 + 0.02 * (m - 1));
  // predstavenie hmyzu v misii, v ktorej sa jeho druh objaví prvý raz (swarmType s úrovňou min(vlna, misia))
  const INSECT_INTRO = {
    1: { id: 'drone', name: 'Trubce roja', desc: 'rýchly hmyz v kŕdľoch – ide prednostne po tvojich vojakoch' },
    2: { id: 'spitter', name: 'Pľuvače', desc: 'z diaľky pľujú kyselinu' },
    3: { id: 'swarm', name: 'Roj múch', desc: 'kŕdeľ letí ponad hradby, jednotlivé strely sa často minú' },
    4: { id: 'shieldb', name: 'Štítonoš roja', desc: 'štít spredu zachytí strely – udri z boku alebo zblízka' },
    5: { id: 'burrow', name: 'Vrtáre', desc: 'pred hradbami sa zavŕtajú a vyhrabú sa pri veži či radnici' },
    7: { id: 'acidbomb', name: 'Kyselinové bomby', desc: 'dobehnú k stavbe alebo vojakovi a prasknú' },
  };
  function swarmType(w) {
    const r = Math.random(), pS = w >= 4 ? Math.min(0.2, 0.06 + (w - 4) * 0.015) : 0, pP = w >= 2 ? Math.min(0.35, 0.12 + w * 0.02) : 0, pF = w >= 3 ? Math.min(0.15, 0.06 + (w - 3) * 0.01) : 0, pB = w >= 5 ? Math.min(0.12, 0.05 + (w - 5) * 0.01) : 0, pA = w >= 7 ? Math.min(0.12, 0.05 + (w - 7) * 0.01) : 0;
    return r < pS ? 'shieldb' : r < pS + pP ? 'spitter' : r < pS + pP + pF ? 'swarm' : r < pS + pP + pF + pB ? 'burrow' : r < pS + pP + pF + pB + pA ? 'acidbomb' : 'drone';
  }
  function buildWave(w) {
    const m = st.mission, dm = diffM(m), ew = w + (dm - 1) * DIFF.typeShift;
    const q = [];
    const tr = TIERS[st.tier || 0];
    const n = 6 + Math.round(w * DIFF.countWave + (dm - 1) * DIFF.countMission) + tr.extra;
    const mHp = missionHpOf(m);
    // nekonečná obrana: začne ľahšie ako 10. misia (ENDLESS_BASE) a každá vlna pridá ENDLESS_HP – bez stropu
    const hpMul = (st.endless ? ENDLESS_BASE * Math.pow(ENDLESS_HP, w - 1) : Math.pow(DIFF.hpWave + DIFF.hpWaveMission * (dm - 1), w - 1)) * mHp * (st.tier ? tr.hp : DIFF.copperHp[m - 1] || 1.15);
    const gap = Math.max(0.3, 1.3 - ew * 0.04);
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      const pBrute = ew >= DIFF.bruteFrom ? Math.min(0.3, (ew - DIFF.bruteFrom + 1) * DIFF.bruteRate) : 0;
      const pOrc = ew >= 2 ? Math.min(0.5, 0.15 + ew * 0.04) : 0;
      let type = r < pBrute ? 'brute' : r < pBrute + pOrc ? 'orc' : 'goblin';
      // noví nepriatelia od misie, v ktorej sa predstavia
      const r2 = Math.random();
      const pSap = 0; // podkopník zrušený (stará hrubá kresba); za orkov boli remeselníci s prachom zrušení už skôr
      if (r2 >= 1 - pSap) type = 'sapper';
      const pSh = m >= 6 && w >= 2 ? DIFF.pShaman : 0, pRam = m >= 5 && w >= 3 ? DIFF.pRam : 0, pBat = m >= 4 ? DIFF.pBat : 0, pArc = m >= 3 ? DIFF.pArcher : 0;
      const pBear = m >= 7 && w >= 3 && foeRace(m) === 'human' ? DIFF.pBear : 0, pWolf = m >= 9 && w >= 2 ? DIFF.pWolf : 0;
      if (r2 >= 1 - pSap - pBear && r2 < 1 - pSap) type = 'bear';
      else if (r2 >= 1 - pSap - pBear - pWolf && r2 < 1 - pSap - pBear) type = 'wolf';
      else if (r2 < pSh) type = 'shaman';
      else if (r2 < pSh + pRam) type = 'ram';
      else if (r2 < pSh + pRam + pBat) type = 'bat';
      else if (r2 < pSh + pRam + pBat + pArc) type = 'garcher';
      // roj ovládol ostrovy: popri nakazených prichádza aj hmyz (od 1. misie, s misiami ho pribúda; nové druhy hmyzu podľa misie a vlny)
      if (!st.endless && Math.random() < insectShare(m)) type = swarmType(Math.min(w, m));
      q.push({ type: st.endless ? swarmType(w) : type, gap: gap * (0.6 + Math.random() * 0.8), hpMul }); // nekonečná obrana: len jednotky roja (hmyz)
    }
    if (st.endless && w >= 6) for (let k = 0; k < (w >= 12 ? 2 : 1); k++) q.splice(Math.floor(q.length * (0.25 + k * 0.3)), 0, { type: 'brood', gap: 1.5, hpMul }); // matka kukiel ide v prvej tretine hordy
    if (st.endless && w % 5 === 0) q.splice(Math.floor(q.length * 0.15), 0, { type: w % 10 === 0 ? 'colossus' : 'guardian', gap: 2, hpMul: tr.hp * ENDLESS_BASE * Math.pow(ENDLESS_HP, w - 5) }); // boss roja: v 5., 15. … strážca kryštálu, v 10., 20. … úľový koloss
    if (st.endless) return q;
    const mw = missionWaves(m), bossWave = st.endless || mw >= 10 ? w % 5 === 0 : w === mw; // kratšie misie: boss len v poslednej vlne
    if (bossWave) { // boss v 5. a 10. vlne, v posledných misiách dvaja
      const tenth = st.endless ? w % 10 === 0 : w === mw; // v nekonečnej obrane je každá 10. vlna ako posledná
      const bossMul = (tenth ? DIFF.bossLast : 1) * (DIFF.bossBase + DIFF.bossMission * (dm - 1)) * tr.hp * (st.endless ? ENDLESS_BASE * Math.pow(ENDLESS_HP, w - 5) : 1);
      const giants = st.endless ? (w < 15 ? [] : w < 30 ? [w % 10 === 5 ? 'giantRam' : 'mammoth'] : ['giantRam', 'mammoth']) : (GIANTS[m] || missionDef(m).giants || {})[w] || [];
      const eg = st.endless ? Math.pow(ENDLESS_HP, Math.max(0, w - 15)) : 1; // obri a veľkráľ rastú s vlnou nekonečnej obrany
      for (const type of giants) q.splice(Math.floor(q.length * 0.15), 0, { type, gap: 2.5, hpMul: tr.hp * (1 + 0.15 * (dm - 7)) * eg }); // obri vyrážajú skoro – sú pomalí
      // vojvodca je pomalý – vyrazí už po prvej pätine hordy, aby dorazil spolu s ňou (nie dlho po nej); v 5. vlne s obrom nejde
      if (!(giants.length && !tenth)) q.splice(Math.floor(q.length * 0.2), 0, { type: 'warlord', gap: 1.2, hpMul: bossMul });
      if (tenth && m >= 8) q.splice(Math.floor(q.length * 0.45), 0, { type: 'warlord', gap: 1.2, hpMul: bossMul });
      if (tenth && m === landLast(LANDS[0])) q.splice(Math.floor(q.length * 0.6), 0, { type: 'orcKing', gap: 1.5, hpMul: tr.hp * 0.75 * eg, fromCamp: true }); // veľkráľ vyjde z tábora (popri dvoch vojvodcoch o štvrtinu slabší)
    }
    return q;
  }

  // schopnosti hrdinu po vlne dohasnú – nič z nich (pokrik, štít, ohnivá stena, padajúca guľa, zvolené kúzlo) sa neprenesie do ďalšej vlny
  function clearHeroFx() {
    st.cryT = 0; st.spellSel = null;
    st.fireWalls = []; st.pitchFires = []; st.sunFlashes = []; st.shields = []; st.fallFx = []; st.bolts = []; st.blasts = []; st.healFx = []; st.castFx = [];
    st.clouds = []; st.totems = []; st.pools = []; st.curseFx = []; st.ghosts = []; st.bells = []; st.foeCorpses = []; st.soulBeam = null; st.banners = []; st.reapFx = []; st.sunRays = []; st.quakes = []; st.hits = []; st.sinks = []; st.eyes = []; st.redChains = []; st.gales = []; st.thickets = []; st.blooms = []; st.soups = []; st.hbombs = []; st.flies = []; st.springWaves = []; st.fans = []; st.snares = []; st.moons = []; st.roots = []; st.grasps = []; st.corpses = []; st.acidPools = []; st.axes = [];
    const k = st.king; // zúrivosť, medvedia koža, hostina a rozbehnutý nápor sa do ďalšej vlny neprenesú
    if (k) { k.revived = false; k.rageT = 0; k.hideT = 0; k.sunT = 0; k.stoneT = 0; k.moonT = 0; k.thornT = 0; k.huntT = 0; k.feastT = 0; k.charge = null; k.stunT = 0; k.kb = null; k.tpFrom = null; k.post = null; } // po vlne sa hrdina vráti k radnici (stanovište platí len počas vlny)
    syncHeroHome();
    st.hallHolyT = 0; for (const b of st.blds) b.holyT = 0;
    for (const s of st.soldiers) { s.stunT = 0; s.kb = null; s.fear = null; }
    st.soldiers = st.soldiers.filter(s => !s.skel); // kostlivci sa po vlne rozpadnú
  }
  function enterBuild() {
    st.phase = 'build';
    st.moving = null;
    AUDIO.music('build');
    st.tool = null; st.sel = null;
    $('bottom').hidden = true;
    // rytieri a kráľ sa vrátia a vyliečia
    for (const s of st.soldiers) { s.hp = s.max; s.tgt = null; }
    clearHeroFx();
    if (st.king && st.king.dead) st.king.deadT = Math.max(st.king.deadT, 1); // padnutý hrdina ostane omráčený ležať aj počas stavby, kým ho hráč neoživí
    if (st.king && st.king.dead) st.sel = HALL; // padnutý hrdina: stavanie začne s otvorenou radnicou (tam sa oživuje)
    if (st.king && !st.king.dead) { st.king.hp = kingMax(); st.king.down = 0; st.king.tgt = null; st.king.flash = 0; st.king.swing = 0; st.king.tpBack = 0; } // domov dôjde sám (heroWalkHome)
    for (const b of st.blds) b.flash = 0;
    if (st.camp) for (const o of st.camp.parts) o.flash = 0; // zásah z boja by stavbu tábora triasol aj počas stavania
    $('build').hidden = false;
    renderBuild();
    updateHud();
    st.viewUp = 0;
    if (st.wave > 0) repairCamp();
    else if (st.camp) st.introPan = { t: 0 }; // začiatok misie: kamera najprv ukáže tábor hordy, potom sa zvezie k radnici
  }

  function startWave() {
    if (foeLook() === 'elf' || (st.camp && campRace() === 'elf')) grassPx(); // kvety druidiek protivníka: tráva sa pripraví vopred, aby prvý kvet hru nesekol
    undoStack = [];
    for (const id in SPELLS) st[SPELLS[id].cdKey] = 0; // každá vlna začína s nabitými schopnosťami hrdinu
    clearHeroFx();
    st.wave++;
    st.spawnQ = isAssault() ? [] : buildWave(st.wave);
    if (isAssault()) { // vojsko vyrazí: minuté zlatky odídu z truhlice, zvyšok ostane
      st.assaultHp = buildWave(3)[0].hpMul; st.assaultSpent = (st.chest || 0) - st.gold;
      st.chest = st.gold; saveJSON(sk('chest'), st.chest); st.armyPick = null;
    }
    if (st.spawnQ[0]) st.waveHp = st.spawnQ[0].hpMul;
    if (st.camp) for (const o of st.camp.parts) o.masonT = null; // opravári vyjdú hneď na začiatku vlny
    st.spawnT = 1.2;
    st.waveSpan = spawnLeft(); // pásik vlny: čas od začiatku vlny po vstup posledného nepriateľa
    st.phase = 'battle';
    launchSiege();
    st.tool = null; st.sel = null; st.moving = null; bdrag = null;
    AUDIO.play('horn'); AUDIO.music('battle');
    st.viewUp = Math.max(0, (st.viewUp || 0) - panelLow()); // rovnaký pohľad aj bez panela
    $('build').hidden = true; $('bottom').hidden = false;
    for (const b of st.blds) if (homeUnit(b) || b.kind === 'range' || b.kind === 'falconry' || HELPERS[b.kind]) { b.spawnT = helperKey(b) ? 0.6 : 0.3; b.squadUp = true; }
    st.arcPlan = st.blds.reduce((n, b) => n + (b.kind === 'range' ? archerCap(b) : 0), 0); // toľko miest bude mať rad lukostrelcov
    st.formPlan = { knight: 0, spear: 0, rider: 0, monk: 0 }; // a toľko miest šík pešiakov, jazdy a liečiteľov
    for (const b of st.blds) { const k = homeUnit(b) && unitOf(b); if (k) st.formPlan[k === 'gob' ? 'knight' : k] += knightCap(b); else if (b.kind === 'chapel') st.formPlan.monk++; }
    if (st.form) st.form.hold = {}; // rad lukostrelcov sa v novej vlne postaví nanovo
    banner(isAssault() ? 'Do útoku!' : st.endless ? 'Vlna ' + st.wave : st.wave === missionWaves(st.mission) ? 'Posledná vlna!' : 'Vlna ' + st.wave + ' / ' + missionWaves(st.mission));
    syncStance();
    updateHud();
  }

  // hrdina dosiahol novú úroveň: z hrdinu vyjde zlatá žiara (stĺp svetla, kruh na zemi, iskry – drawLvlFx)
  // a jeho panel v HUD pri stavaní žiari, kým si hráč nevyberie bonus a nerozdelí body (heroTodo)
  function heroLevelUp() {
    if (st.king) { st.lvlFx = { t0: null, max: 1.9 }; for (let k = 0; k < 24; k++) part(st.king.x, st.king.y - 8, (Math.random() - 0.5) * 50, -Math.random() * 60, 0.9, ['#f8d048', '#fff070', '#ffffff'][k % 3], 60); }
    AUDIO.play('unlock');
  }
  function drawLvlFx(time) {
    const f = st.lvlFx, k = st.king;
    if (!f || !k) return;
    if (f.t0 == null) f.t0 = time;
    const p = (time - f.t0) / f.max;
    if (p >= 1) { st.lvlFx = null; return; }
    const a = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85, x = Math.round(k.x), y = Math.round(k.y);
    g.save(); g.globalCompositeOperation = 'lighter';
    const w = 5 + 5 * Math.sin(Math.min(1, p * 1.6) * Math.PI); // stĺp svetla nad hrdinom
    const lg = g.createLinearGradient(0, y - 80, 0, y);
    lg.addColorStop(0, 'rgba(255,240,150,0)'); lg.addColorStop(0.55, 'rgba(255,220,90,' + (0.4 * a).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,250,210,' + (0.55 * a).toFixed(3) + ')');
    g.fillStyle = lg; g.fillRect(Math.round(x - w / 2), y - 80, Math.round(w), 80);
    const rg = g.createRadialGradient(x, y - 8, 0, x, y - 8, 24); // žiara okolo hrdinu
    rg.addColorStop(0, 'rgba(255,236,140,' + (0.4 * a).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,236,140,0)');
    g.fillStyle = rg; g.fillRect(x - 24, y - 32, 48, 48);
    const R = 4 + p * 28; // kruh na zemi sa rozširuje
    g.strokeStyle = 'rgba(255,230,120,' + ((1 - p) * 0.9).toFixed(3) + ')'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(x + 0.5, y + 0.5, R, R * 0.45, 0, 0, 6.29); g.stroke();
    g.restore();
    if (Math.random() < 0.6 * a) part(x + (Math.random() - 0.5) * 12, y - Math.random() * 6, (Math.random() - 0.5) * 6, -30 - Math.random() * 30, 0.8, Math.random() < 0.5 ? '#fff070' : '#ffffff', -10); // iskry stúpajú
  }

  function endWave() {
    stats.maxGold = Math.max(stats.maxGold, st.gold); saveStats();
    const bonus = Math.round((10 + st.wave * 4) * goldMul());
    st.gold += bonus; st.chestRun += bonus;
    const lvl0 = kingMeta.lvl;
    st.lastXp = gainKingXp(Math.round((8 + 2 * st.wave + ((st.endless ? st.wave % 10 === 0 : st.wave >= missionWaves(st.mission)) ? 40 : 0)) * TIERS[st.tier || 0].xp));
    if (kingMeta.lvl > lvl0) heroLevelUp();
    let mined = 0;
    for (const b of st.blds) if (b.kind === 'mine') {
      const gm = Math.round(mineGold(b) * goldMul()); mined += gm;
      st.texts.push({ x: bCenter(b).x, y: tileY(b.r) - 4, s: '+' + gm, life: 1.4, max: 1.4 });
    }
    st.gold += mined; st.chestRun += mined;
    st.phase = 'pause';
    st.proj = []; st.eproj = []; st.drops = [];
    if (st.camp) st.camp.rocks = [];
    clearHeroFx();
    // rytieri sa po vlne vrátia do kasární, obliehacie stroje na svoje štartové miesto pred zónou
    for (const sd of st.soldiers) if (!sd.siege) for (let k = 0; k < 5; k++) part(sd.x, sd.y - 5, (Math.random() - 0.5) * 20, -Math.random() * 20, 0.4, '#88b4ff', 30);
    st.soldiers = st.soldiers.filter(s => s.siege);
    for (const o of st.soldiers.concat(st.blds)) o.flash = 0; // posledný zásah z boja by stroj či stavbu nechal bielu
    if (campGone() && st.soldiers.length) { // tábor zničený: obliehacie stroje odídu, hráč dostane časť ich ceny
      const back = st.soldiers.reduce((t, u) => t + Math.floor(BUY[u.siege].cost * sellShare()), 0);
      for (const u of st.soldiers) for (let k = 0; k < 8; k++) part(u.x, u.y - 5, (Math.random() - 0.5) * 24, -Math.random() * 20, 0.4, '#c6a272', 30);
      st.soldiers = []; st.gold += back;
      toast('Tábor je zničený – obliehacie stroje odchádzajú (+' + back + ' zlata)');
    }
    siegeGoHome();
    if (st.wave >= missionWaves(st.mission) && !st.endless) { missionWon(); return; } // nekonečná obrana sa končí až pádom radnice
    AUDIO.play('cleared');
    later(() => { if (st.phase === 'pause') enterBuild(); }, 1000);
    updateHud();
  }

  function showOver(title, text, win) {
    $('overTitle').textContent = title;
    $('overTitle').className = win ? 'win' : '';
    $('overText').innerHTML = text;
    $('overRetry').hidden = win;
    $('overMap').textContent = win ? 'Pokračovať na mapu' : 'Na mapu';
    $('over').hidden = false;
  }

  function missionWon() {
    const m = st.mission;
    if (st.hallHp >= hallMax()) stats.perfect++;
    st.phase = 'won';
    // útok na hrad: hviezdy podľa toho, koľko vojska prežilo (polovica a viac = 3, štvrtina = 2)
    const left = isAssault() ? armyLeft() : 0, kept = isAssault() ? left / Math.max(1, st.assaultSpent) : 0;
    const t = st.tier || 0, stars = isAssault() ? (kept >= 0.5 ? 3 : kept >= 0.25 ? 2 : 1) : starsFor(st.hallHp / hallMax()), prevStars = starsOf(m, t);
    if (stars > prevStars) { const a = (meta.stars[m - 1] || [0, 0, 0]).slice(); a[t] = stars; meta.stars[m - 1] = a; saveJSON(sk('stars'), meta.stars); }
    $('hud-boss').hidden = true; $('bottom').hidden = true;
    const first = t === 0 && m >= st.unlocked;
    if (first) {
      st.provAnim = { i: nodeOf(m), t: 0, from: provState(nodeOf(m)) }; // provincia sa na mape prefarbí na modro
      st.unlocked = Math.min(MAX_MISSION + 1, m + 1); saveProgress();
      const land = landOfMission(m);
      if (m < landLast(land)) st.mapAnim = { seg: m - 1, t: 0 };       // chodník k ďalšiemu hradu na tom istom území
      else if (m < MAX_MISSION) st.sailTo = landOfMission(m + 1).id;  // územie dobyté: na mape sveta sa loď preplaví k ďalšiemu
    }
    banner('Misia splnená!');
    AUDIO.music(null); AUDIO.play('win');
    for (let k = 0; k < 80; k++) part(Math.random() * W, camY + H * 0.3 + Math.random() * 30, (Math.random() - 0.5) * 60, -30 - Math.random() * 60, 1.4, ['#f8d048', '#fff070', '#88b4ff', '#e84838'][k % 4], 60);
    // výsledok misie: len hviezdy a zlatky, ktoré pribudnú do truhlice (len zlato, ktoré ostalo neminuté – za zabitých nepriateľov nič navyše)
    st.assaultDone = true;
    const chestGain = addChest(isAssault() ? left : st.gold); // pri útoku sa vrátia zlatky za vojsko, ktoré prežilo
    const starLine = '<span class="bigStars">' + starSpan(stars, t) + '</span>';
    const chestLine = '<span class="chestGain">+' + chestTxt(chestGain) + '</span><br><small class="dim">do truhlice</small>';
    const wl = landOfMission(m), wonLand = first && m === landLast(wl);
    const rewardLine = wonLand && wl.reward ? '<br><small class="dim">Odmena za ' + wl.name.toLowerCase() + ': ' + wl.reward.txt + '</small>' : '';
    later(() => showOver(wonLand ? (wl === LANDS[0] ? 'Víťazstvo!' : wl.name + ' dobytý!') : 'Misia splnená!', starLine + '<br>' + chestLine + rewardLine, true), 1200);
    saveStats(); later(checkAch, 2200);
    updateHud();
  }

  function gameOver() {
    st.phase = 'over';
    saveStats();
    // po prehre ide do truhlice 10 % zlata zarobeného v misii; pri útoku na hrad sa vráti polovica minutých zlatiek
    const chestGain = isAssault() ? (st.assaultDone ? 0 : addChest(st.assaultSpent * ASSAULT_BACK)) : addChest(st.chestRun * LOSS_SHARE);
    st.assaultDone = true;
    const fell = !isAssault(); // pri útoku na hrad radnica nie je – prehráva sa pádom celého vojska
    if (fell) st.hallHp = 0;
    const survived = st.wave - 1;
    $('hud-boss').hidden = true; $('bottom').hidden = true;
    const hr = hallRect();
    if (fell) for (let k = 0; k < 60; k++) {
      part(hr.x0 + Math.random() * (hr.x1 - hr.x0), hr.y0 - 10 + Math.random() * 40, (Math.random() - 0.5) * 50, -Math.random() * 50, 1.3, ['#6a6a78', '#3e3e4c', '#f89838', '#d83818'][k % 4], 60);
    }
    st.shake = 0.6;
    AUDIO.music(null); AUDIO.play('crumble'); setTimeout(() => AUDIO.play('lose'), 500);
    const chestLine = chestGain ? '<span class="chestGain">+' + chestTxt(chestGain) + '</span><br><small class="dim">späť do truhlice</small>' : '';
    if (st.endless) { // nekonečná obrana: prežité vlny a rekord pozície
      const best = endlessBest(), rec = survived > best;
      if (rec) saveJSON(sk('endlessBest'), survived);
      later(() => showOver(hallFell(), 'Prežité vlny: <b>' + survived + '</b><br>' +
        (rec ? '<span class="newTech">Nový rekord!</span>' : '<small class="dim">Rekord: ' + best + '</small>') +
        (chestGain ? '<br><span class="chestGain">+' + chestTxt(chestGain) + '</span><br><small class="dim">do truhlice</small>' : ''), false), 1200);
    } else if (isAssault()) later(() => showOver(fell ? hallFell() : 'Útok zlyhal!', chestLine, false), 1200);
    else later(() => showOver(hallFell(), 'Misia ' + dispNum(st.mission) + ' · ' + missionDef(st.mission).name + (st.tier ? ' · ' + TIERS[st.tier].name.toLowerCase() + ' úroveň' : '') + '<br>Prežité vlny: <b>' + survived + ' / ' + missionWaves(st.mission) + '</b>' +
      (chestGain ? '<br><span class="chestGain">+' + chestTxt(chestGain) + '</span><br><small class="dim">do truhlice</small>' : ''), false), 1200);
    updateHud();
  }

  // zdravie bossov okrúhle: do tisícky na 50 (300, 350…), od tisícky na 500 (1000, 1500…)
  const bossHp = hp => { const step = hp >= 975 ? 500 : 50; return Math.max(step, Math.round(hp / step) * step); };
  const SPIDER_PACK = 2;
  const foeKind = (type, look) => (type === 'brute' || type === 'bat') && look === 'desert' ? 'spider' : type; // púštni nemajú letca: namiesto netopiera príde pavúk
  // surovec má v púštnej podobe kresbu malého pavúka – dostane aj jeho hodnoty
  function spawnEnemy(item) {
    const d = ENEMY[item.type];
    const spr = d.size ? { w: d.size[0], h: d.size[1] } : SPR[d.spr][0];
    const e = {
      d, x: scene.spawn[0] + spr.w / 2 + Math.random() * Math.max(1, scene.spawn[1] - scene.spawn[0] - spr.w),
      y: -4, entry: true, // nad horným okrajom bojiska: najprv nakráča dole cez pás krajiny na vrch mriežky (updateEnemy), nezjaví sa zrazu uprostred
      hp: d.hp * item.hpMul, max: d.hp * item.hpMul, spd: d.speed * (0.9 + Math.random() * 0.2),
      atk: Math.random() * d.atkCd, anim: Math.random() * 2, flash: 0, lunge: 0,
      jx: (Math.random() - 0.5) * 7, jy: (Math.random() - 0.5) * 5, ph: Math.random() * 6.28,
      w: spr.w, h: spr.h, dead: false, foe: null, trap: null, attacking: false, pow: Math.sqrt(item.hpMul),
    };
    if (d.boss) e.hp = e.max = bossHp(e.max);
    if (d.king) { e.stompT = 3; e.summonT = 4; }
    if (item.fromCamp && st.camp) { const k = st.camp.parts.find(o => o.role === 'keep' && o.hp > 0); e.x = k ? k.x : scene.fortX; e.y = k ? k.y + 4 : G.gy0 + 52; e.entry = false; st.shake = 0.5; } // vyjde z pevnosti tábora (alebo spomedzi stavieb)
    st.enemies.push(e);
    if (d.boss && !(st.boss && st.boss.d.king && !st.boss.dead)) { st.boss = e; AUDIO.play('boss'); }
    return e;
  }

  // siege = zásah obliehacím strojom (obrom ublíži naplno, ostatné ich len škrabne)
  // krv nepriateľa: za orkov sú nepriateľmi ľudia, namiesto zelenej orkskej krvi strieka modrá (drevo a perie ostanú)
  const ORC_BLOOD = { '#62a03a': 1, '#a8482c': 1 };
  const blood = e => foeRace() === 'human' && ORC_BLOOD[e.d.blood] ? (e.d.boss ? '#22337a' : '#3c64c8') : e.d.blood;
  // štít štítonoša roja: strela, ktorá ho trafí spredu (proti smeru, kam hľadí), ho zraní len na SHIELD_MUL;
  // trubce a pľuvači tesne za ním (v tieni štítu) dostanú pri zásahu spredu SHIELD_COVER
  const SHIELD_MUL = 0.33, SHIELD_COVER = 0.6;
  // strážca kryštálu: aura (rýchlosť pohybu aj útoku roja v GUARD_AURA_R), sek do GUARD_CLEAVE, živý štít (3 jednotky roja v GUARD_GUARDS_R = polovičné poškodenie)
  // úľový koloss: pancier, dupnutie (jednotky a stavby v COLOSSUS_STOMP), každých COLOSSUS_FLIES s kŕdeľ múch, pri štvrtine zdravia úľ praskne
  const COLOSSUS_ARMOR = 0.6, COLOSSUS_STOMP = 18, COLOSSUS_FLIES = 6;
  const GUARD_AURA = 1.25, GUARD_AURA_R = 50, GUARD_CLEAVE = 16, GUARD_GUARDS_R = 30;
  let curAtk = null, cleaving = false;
  const FACE8 = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];
  const SWARM_DODGE = 0.5; // roj múch: polovica jednotlivých striel preletí pomedzi muchy (plošné útoky zasiahnu vždy)
  let hitSingle = false;
  let hitDir = null; // smer letiacej strely pri jej zásahu (impact), inak null – údery zblízka a kúzla štít neberie
  const frontal = (s, dir) => { const f = FACE8[s.face8 == null ? 2 : s.face8], n = Math.hypot(dir[0], dir[1]) || 1; return (f[0] * dir[0] + f[1] * dir[1]) / n < -0.35; };
  function shieldMul(e) {
    if (!hitDir) return 1;
    if (e.d.shield) return frontal(e, hitDir) ? SHIELD_MUL : 1;
    for (const s of st.enemies) if (s.d.shield && !s.dead && s !== e && Math.hypot(s.x - e.x, s.y - e.y) < 13 && frontal(s, hitDir)) {
      const f = FACE8[s.face8 == null ? 2 : s.face8]; if (f[0] * (e.x - s.x) + f[1] * (e.y - s.y) < 0) return SHIELD_COVER; // stojí za štítom
    }
    return 1;
  }
  const shieldSpark = u => { for (let k = 0; k < 3; k++) part(u.x + (Math.random() - 0.5) * 5, u.y - 7, (Math.random() - 0.5) * 36, -8 - Math.random() * 18, 0.25, k % 2 ? '#e0e0ea' : '#f8d048', 80); }; // strela sa odrazí od štítu
  function damage(e, dmg, siege) {
    if (e.dead) return;
    if (e.d.giant) dmg *= siege ? GIANT_SIEGE : GIANT_ARMOR;
    if (e.d.swarm && hitDir && hitSingle && Math.random() < SWARM_DODGE) { part(e.x, e.y - 14, (Math.random() - 0.5) * 20, -12, 0.25, '#9c809a', 0); return; } // strela preletí pomedzi muchy
    let sm = shieldMul(e);
    if (e.d.colossus) sm *= COLOSSUS_ARMOR; // hrubý pancier úľového kolosa (horenie a jed idú mimo damage – naplno)
    if (e.d.guardian && st.enemies.filter(o => o !== e && !o.dead && !o.d.egg && Math.hypot(o.x - e.x, o.y - e.y) < GUARD_GUARDS_R).length >= 3) sm *= 0.5; // sprievod roja ho chráni
    if (e.curseT > 0) sm *= CURSE_MUL; // kliatba hrobu: prekliaty dostáva väčšie zranenie
    if (hitDir && hitSingle && foeK(e) === 'nshield') { sm *= DWARF.arrow; shieldSpark(e); } // trpasličí štítonoš: strely uberú polovicu
    if (e.glowT > 0) sm *= 1 + FLY_MARK; // obsadený svetluškami elfov
    if (e.markT > 0) sm *= 1.4; // krvavé oko šakalieho mága
    dmg *= sm;
    e.hp -= dmg;
    e.flash = 0.08;
    AUDIO.play('hit');
    const armored = (e.d.giant && !siege) || sm < 0.5; // pancier či štít: namiesto krvi odletia iskry
    for (let k = 0; k < 3; k++) part(e.x + (Math.random() - 0.5) * e.w * 0.4, e.y - e.h * 0.55, (Math.random() - 0.5) * 50, -Math.random() * 30, 0.35, armored ? (k % 2 ? '#e0e0ea' : '#f8d048') : blood(e), 120);
    if (e.hp <= 0) kill(e);
  }

  function kill(e, quiet) { // quiet = premena zakliatím: bez krvi
    if (e.d.bomb && !e.burst && !quiet) { e.dead = true; bombBurst(e, false); }
    e.dead = true;
    if (e.d.colossus) { (st.acidPools || (st.acidPools = [])).push({ x: e.x, y: e.y, R: 24, t: 6, max: 6, dps: 8 * (e.pow || 1), bdps: 10 * (e.pow || 1), tick: 0 }); st.shake = Math.max(st.shake, 0.6); } // koloss sa rozpadne na veľkú kyselinovú mláku
    if (e.d.guardian) { // kryštály prasknú: roj okolo stratí velenie a je na 2 s omráčený
      for (const o of st.enemies) if (!o.dead && o !== e && !o.d.egg && Math.hypot(o.x - e.x, o.y - e.y) < 70) o.stunT = Math.max(o.stunT || 0, 2);
      for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, v = 20 + Math.random() * 60; part(e.x, e.y - 20, Math.cos(a) * v, Math.sin(a) * v - 10, 0.8, ['#ffb0b8', '#ff5a6a', '#c82040', '#5a0a1e'][k % 4], 100); }
      st.shake = Math.max(st.shake, 0.5);
    }
    AUDIO.play('die'); AUDIO.play('coin');
    if (!quiet) raiseSkeleton(e);
    if (!quiet && !e.d.fly && !e.d.egg && !e.d.bomb && !e.d.ram) addCorpse(e.x, e.y); // nekromant z neho môže zdvihnúť kostlivca
    if (!quiet && !e.d.fly && !e.d.egg && !e.d.bomb && !e.d.ram && !e.raised) foeCorpse(e.x, e.y); // aj nekromant hordy
    if (!quiet && FOE_GHOST[foeK(e)]) (st.ghosts || (st.ghosts = [])).push({ foe: true, x: e.x, y: e.y, t: 0, dmg: Math.min(20, e.d.atk * 0.7 * GHOST_DMG), tgt: null, trail: [] }); // z prízračného rytiera a čierneho kopijníka vyletí o 2 s duch
    if (!quiet && !e.d.boss && foeK(e) === 'uSiegeRam') for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, o = foeSkeleton(e.x + Math.cos(a) * 7, e.y + Math.sin(a) * 4, Math.max(1, e.max / e.d.hp), null); if (e.guard) o.guard = { x: e.guard.x, y: e.guard.y }; } // kostený baran: z trosiek sa vyhrabú 3 kostlivci
    const gain = e.raised ? 0 : Math.round(e.d.gold * goldMul() * (1 + 0.04 * perk('loot')));
    if (!isAssault() && gain) { // pri útoku na hrad sa za zabitých neplatí
      st.gold += gain; st.chestRun += gain; // chestRun = zlato zarobené v misii (po prehre ide 10 % do truhlice)
      st.texts.push({ x: e.x, y: e.y - e.h, s: '+' + gain, life: 0.9, max: 0.9 });
    }
    const cols = [blood(e), foeRace() === 'human' ? '#22337a' : '#305c22', '#6e4422', '#1c140e'];
    const n = quiet ? 0 : e.d.boss ? 50 : 12;
    for (let k = 0; k < n; k++) {
      part(e.x + (Math.random() - 0.5) * e.w * 0.6, e.y - Math.random() * e.h,
        (Math.random() - 0.5) * 60, -20 - Math.random() * 50, 0.5 + Math.random() * 0.4, cols[k % cols.length], 140);
    }
    if (e.d.boss) { if (st.boss === e) st.boss = null; st.shake = e.d.king ? 0.8 : 0.4; }
    stats.kills++; if (e.d.boss) { if (e.d.king) stats.orcKings++; else stats.bosses++; }
    stats.maxGold = Math.max(stats.maxGold, st.gold);
    checkAch();
    updateHud();
  }

  const shieldAt = (x, y) => st.shields && st.shields.some(sh => Math.hypot(x - sh.x, (y - sh.y) / 0.7) < sh.R);
  function hitBuilding(b, dmg, attacker) {
    if (!BUILD[b.kind].hp) return; // ozdoby a pasce sa nedajú zbúrať
    if (curAtk && !cleaving) dmg *= foeMul(curAtk);
    if (attacker && attacker.d && attacker.d.colossus && !cleaving) { // dupnutie úľového kolosa poškodí aj susedné stavby
      cleaving = true;
      for (const o of st.blds.slice()) if (o !== b && BUILD[o.kind].block && st.blds.includes(o) && Math.hypot(bCenter(o).x - attacker.x, bCenter(o).y - attacker.y) < COLOSSUS_STOMP + 8) hitBuilding(o, dmg * 0.6, null);
      cleaving = false; colossusStompFx(attacker);
    }
    if (b.holyT > 0 || shieldAt(bCenter(b).x, tileY(b.r) + T / 2)) { if (Math.random() < 0.3) part(bCenter(b).x, tileY(b.r) + 4, (Math.random() - 0.5) * 20, -10, 0.3, '#fff070', 0); return; }
    b.hp -= dmg * (b.hardT > 0 ? HARD.mul : 1); b.flash = 0.08; // spevnená trpasličím kováčom
    if (b.kind === 'stake' && attacker && !attacker.dead) { damage(attacker, stakeDmg()); part(attacker.x, attacker.y - 6, 0, -10, 0.3, '#c89a5a', 60); } // napichne sa na koly
    AUDIO.play(b.hp <= 0 ? 'crumble' : 'thud');
    const c = bCenter(b);
    for (let k = 0; k < 3; k++) part(c.x + (Math.random() - 0.5) * 10, c.y - 4, (Math.random() - 0.5) * 30, -10 - Math.random() * 25, 0.45, Math.random() < 0.5 ? '#848490' : '#6e4422', 90);
    if (b.hp <= 0) {
      for (let k = 0; k < 18; k++) part(c.x + (Math.random() - 0.5) * 14, c.y - Math.random() * 16, (Math.random() - 0.5) * 50, -Math.random() * 40, 0.8, ['#848490', '#525262', '#6e4422', '#1c140e'][k % 4], 110);
      st.blds = st.blds.filter(x => x !== b);
      if (isSpring(b)) springBurst(b);
      for (const s of st.soldiers) if (s.home === b) s.home = null;
      rebuildOcc();
      st.shake = Math.max(st.shake, 0.12);
    }
  }

  // podkopník vybuchne: zrania stavby v okolí (najviac hradby), sám zahynie bez koristi
  function explode(e) {
    if (e.dead) return;
    e.dead = true;
    const R = 20, dmg = e.d.atk * e.pow;
    AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.2);
    for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, sp = 20 + Math.random() * 55; part(e.x, e.y - 4, Math.cos(a) * sp, Math.sin(a) * sp - 20, 0.3 + Math.random() * 0.35, ['#fff070', '#f89838', '#d83818', '#3e2614', '#525262'][k % 5], 60); }
    for (const b of st.blds.slice()) {
      if (!BUILD[b.kind].block || !st.blds.includes(b)) continue;
      const c = bCenter(b);
      if (Math.hypot(c.x - e.x, c.y - e.y) <= R) hitBuilding(b, b.kind === 'wall' ? dmg : dmg * 0.5, null);
    }
    const hr = hallRect();
    if (e.x > hr.x0 - R && e.x < hr.x1 + R && e.y > hr.y0 - R && e.y < hr.y1) hitHall(dmg * 0.4, e.x);
  }

  function hitHall(dmg, x) {
    if (isAssault()) return; // pri útoku na hrad hráč radnicu nemá
    if (curAtk && !cleaving) dmg *= foeMul(curAtk);
    if (st.hallHolyT > 0 || shieldAt(x, G.hallTop + 4)) { if (Math.random() < 0.3) part(x, G.hallTop + 2, (Math.random() - 0.5) * 20, -10, 0.3, '#fff070', 0); return; }
    st.hallHp -= dmg;
    AUDIO.play('hallHit');
    for (let k = 0; k < 4; k++) part(x + (Math.random() - 0.5) * 6, G.hallTop + 2, (Math.random() - 0.5) * 30, -10 - Math.random() * 25, 0.45, Math.random() < 0.5 ? '#848490' : '#525262', 90);
    if (dmg >= 20) st.shake = Math.max(st.shake, 0.15);
    updateHud();
    if (st.hallHp <= 0) gameOver();
  }

  function part(x, y, vx, vy, life, col, grav) {
    if (st.parts.length > 700) return;
    st.parts.push({ x, y, vx, vy, life, max: life, col, grav: grav || 0 });
  }

  // ---------------- Update ----------------
  // ---- kyselinová bomba roja: beží k najbližšej stavbe (aj hradbe), jednotke či hrdinovi do BOMB_SEEK, pri nich sa nafúkne
  // (BOMB_FUSE s) a praskne: stavbám veľké poškodenie, jednotkám okolo menšie, na zemi ostane kyselinová mláka, ktorá leptá
  // jednotky aj stavby. Zabitá skôr praskne na mieste – mláka ostane, ale stavbám neublíži
  const BOMB_SEEK = 70, BOMB_FUSE = 0.45, BOMB_R = 16, BOMB_BLD = 70, BOMB_UNIT = 14;
  function bombAct(e, dt) {
    if (e.stunT > 0) return false;
    if (e.fuse > 0) { e.fuse -= dt; e.attacking = true; if (e.fuse <= 0) bombBurst(e, true); return true; }
    let tx = 0, ty = 0, td = BOMB_SEEK, near = false;
    for (const b of st.blds) if (BUILD[b.kind].block) {
      const x0 = tileX(b.c), y0 = tileY(b.r), px = Math.max(x0, Math.min(x0 + bW(b) * T, e.x)), py = Math.max(y0, Math.min(y0 + T, e.y)), d = Math.hypot(px - e.x, py - e.y);
      if (d < td) { td = d; tx = px; ty = py; near = d < 3.5; }
    }
    const hr = hallRect(), hx = Math.max(hr.x0, Math.min(hr.x1, e.x)), hy = Math.max(hr.y0, Math.min(hr.y1, e.y)), hd = Math.hypot(hx - e.x, hy - e.y);
    if (!isAssault() && hd < td) { td = hd; tx = hx; ty = hy; near = hd < 3; }
    for (const u of st.soldiers.concat(st.king && !st.king.dead && !(st.king.down > 0) ? [st.king] : [])) if (!u.dead && !u.fly) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < td) { td = d; tx = u.x; ty = u.y; near = d < 9; } }
    if (td >= BOMB_SEEK) return false; // nič nablízku: ide hordou k hradu
    if (near) { e.fuse = BOMB_FUSE; e.aimP = { x: tx, y: ty }; return true; }
    e.attacking = false;
    moveTo(e, tx, ty, e.spd * (e.chillT > 0 ? 0.5 : 1) * (e.aura ? GUARD_AURA : 1), dt);
    return true;
  }
  function bombBurst(e, armed) { // armed = dobehla a nafúkla sa (ublíži stavbám); inak len praskne na mieste
    if (e.burst) return; e.burst = true;
    const p = e.pow || 1;
    AUDIO.play('boom'); st.shake = Math.max(st.shake, armed ? 0.2 : 0.08);
    for (let k = 0; k < 28; k++) { const a = Math.random() * 6.28, sp = 20 + Math.random() * 55; part(e.x, e.y - 4, Math.cos(a) * sp, Math.sin(a) * sp - 20, 0.35 + Math.random() * 0.35, ['#f0ff90', '#c8e838', '#8aa820', '#5a6a18', '#120c10'][k % 5], 60); }
    if (armed) {
      for (const b of st.blds.slice()) {
        if (!BUILD[b.kind].block || !st.blds.includes(b)) continue;
        const x0 = tileX(b.c), y0 = tileY(b.r);
        if (Math.hypot(Math.max(x0 - e.x, 0, e.x - x0 - bW(b) * T), Math.max(y0 - e.y, 0, e.y - y0 - T)) <= BOMB_R * 0.6) hitBuilding(b, BOMB_BLD * p, null);
      }
      const hr = hallRect();
      if (!isAssault() && Math.hypot(Math.max(hr.x0 - e.x, 0, e.x - hr.x1), Math.max(hr.y0 - e.y, 0, e.y - hr.y1)) <= BOMB_R * 0.6) hitHall(BOMB_BLD * p * 0.5, e.x);
      for (const u of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (!u.dead && !u.fly && Math.hypot(u.x - e.x, u.y - e.y) <= BOMB_R) hitUnit(u, BOMB_UNIT * p);
    }
    (st.acidPools || (st.acidPools = [])).push({ x: e.x, y: e.y, R: 11, t: 4, max: 4, dps: 5 * p, bdps: armed ? 8 * p : 0, tick: 0 });
    if (!e.dead) kill(e);
  }
  // kyselinové mláky po bombách: každú pol sekundu leptajú jednotky a hrdinu v nich, po dobehnutej bombe aj stavby
  function updateAcid(dt) {
    if (!st.acidPools || !st.acidPools.length) return;
    for (const a of st.acidPools) {
      a.t -= dt; a.tick -= dt;
      if (a.tick > 0) continue;
      a.tick = 0.5;
      for (const u of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (!u.dead && !u.fly && Math.hypot(u.x - a.x, (u.y - a.y) * 2) < a.R) hitUnit(u, a.dps * 0.5);
      if (a.bdps) for (const b of st.blds.slice()) {
        if (!BUILD[b.kind].block || !st.blds.includes(b)) continue;
        const x0 = tileX(b.c), y0 = tileY(b.r);
        if (Math.hypot(Math.max(x0 - a.x, 0, a.x - x0 - bW(b) * T), Math.max(y0 - a.y, 0, a.y - y0 - T)) < a.R * 0.5) hitBuilding(b, a.bdps * 0.5, null);
      }
    }
    st.acidPools = st.acidPools.filter(a => a.t > 0);
  }
  function colossusStompFx(c0) { // prach a trhlina okolo nôh pri dupnutí
    st.shake = Math.max(st.shake, 0.25); AUDIO.play('thud');
    for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28; part(c0.x + Math.cos(a) * 14, c0.y + Math.sin(a) * 5, Math.cos(a) * 25, -8 - Math.random() * 12, 0.45, ['#6e4422', '#3e2614', '#a86c38'][k % 3], 60); }
  }
  // ---- strážca kryštálu (boss roja): aura pre roj okolo, pri polovici zdravia výkrik a kŕdeľ múch
  function updateGuardians(dt) {
    for (const c0 of st.enemies) if (c0.d.colossus && !c0.dead && !c0.entry) {
      const swarmAt = (n, spread) => { for (let k = 0; k < n; k++) { const f = spawnEnemy({ type: 'swarm', hpMul: c0.max / ENEMY.colossus.hp * 2 }); f.x = c0.x + (Math.random() - 0.5) * spread; f.y = Math.max(G.gy0 + 4, c0.y - 26 + (Math.random() - 0.5) * 8); f.entry = false; } };
      c0.fliesT = (c0.fliesT == null ? COLOSSUS_FLIES * 0.5 : c0.fliesT) - dt;
      if (c0.fliesT <= 0) { c0.fliesT = COLOSSUS_FLIES; swarmAt(1, 10); for (let k = 0; k < 8; k++) part(c0.x, c0.y - 30, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.5, ['#c8e838', '#5a6a18'][k % 2], 20); }
      if (!c0.hiveBurst && c0.hp < c0.max * 0.25) { // úľ praskne: vyhrnie sa veľký roj
        c0.hiveBurst = true; swarmAt(4, 30); st.shake = Math.max(st.shake, 0.4); AUDIO.play('boss');
        for (let k = 0; k < 36; k++) { const a = Math.random() * 6.28, v = 20 + Math.random() * 60; part(c0.x, c0.y - 30, Math.cos(a) * v, Math.sin(a) * v - 10, 0.7, ['#f0ff90', '#c8e838', '#8aa820', '#ff5a6a'][k % 4], 60); }
      }
    }
    const gs = st.enemies.filter(e => e.d.guardian && !e.dead);
    for (const e of st.enemies) e.aura = !e.d.guardian && !e.d.egg && gs.some(g0 => Math.hypot(g0.x - e.x, g0.y - e.y) < GUARD_AURA_R);
    for (const g0 of gs) {
      if (g0.screamT > 0) g0.screamT -= dt;
      if (!g0.screamed && g0.hp < g0.max * 0.5) { // výkrik: kryštály zažiaria, privolá roj múch
        g0.screamed = true; g0.screamT = 0.8; st.shake = Math.max(st.shake, 0.3); AUDIO.play('boss');
        for (let k = 0; k < 3; k++) { const f = spawnEnemy({ type: 'swarm', hpMul: g0.max / ENEMY.guardian.hp }); f.x = g0.x + (k - 1) * 14; f.y = Math.max(G.gy0 + 4, g0.y - 18); f.entry = false; }
        for (let k = 0; k < 30; k++) { const a = Math.random() * 6.28, v = 20 + Math.random() * 50; part(g0.x, g0.y - 20, Math.cos(a) * v, Math.sin(a) * v, 0.6, ['#ffb0b8', '#ff5a6a', '#c82040'][k % 3], 0); }
      }
    }
  }
  // ---- matka kukiel roja: každých BROOD_EVERY s zastane a znesie za seba vajíčko (najviac BROOD_MAX naraz);
  // z vajíčka sa po EGG_HATCH s vyliahne trubec so zdravím podľa sily vlny (vajíčko sa dá skôr rozbiť)
  const BROOD_EVERY = 4.5, BROOD_LAY = 0.6, BROOD_MAX = 4, EGG_HATCH = 3;
  function broodLay(e, dt) {
    if (e.layT == null) e.layT = 2 + Math.random() * 1.5;
    if (e.laying > 0) { // znáša: stojí, sliz kvapká
      e.laying -= dt; e.attacking = false;
      if (Math.random() < dt * 10) part(e.x + (Math.random() - 0.5) * 8, e.y - 6, (Math.random() - 0.5) * 10, -4, 0.4, Math.random() < 0.5 ? '#c8e838' : '#8aa820', 60);
      if (e.laying <= 0) {
        const f = FACE8[e.face8 == null ? 2 : e.face8], egg = spawnEnemy({ type: 'egg', hpMul: e.max / ENEMY.brood.hp });
        egg.x = e.x - f[0] * 10; egg.y = Math.max(G.gy0 + 6, e.y - f[1] * 8); egg.entry = false; egg.hatch = EGG_HATCH; egg.mom = e; egg.ph = Math.random() * 6;
        for (let k = 0; k < 10; k++) part(egg.x, egg.y - 4, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.45, ['#f0ff90', '#c8e838', '#5a6a18'][k % 3], 80);
      }
      return true;
    }
    e.layT -= dt;
    if (e.layT <= 0 && e.y > G.gy0 + 16) {
      e.layT = BROOD_EVERY;
      if (st.enemies.filter(o => o.d.egg && o.mom === e && !o.dead).length < BROOD_MAX) { e.laying = BROOD_LAY; return true; }
    }
    return false;
  }
  function updateEgg(e, dt) {
    e.hatch -= dt;
    if (e.hatch > 0) return;
    e.dead = true; // vyliahne sa (bez zlata, bez krvi)
    const d = spawnEnemy({ type: 'drone', hpMul: e.max / ENEMY.egg.hp });
    d.x = e.x; d.y = e.y; d.entry = false;
    for (let k = 0; k < 12; k++) part(e.x, e.y - 5, (Math.random() - 0.5) * 36, -Math.random() * 26, 0.45, ['#f0ff90', '#c8e838', '#8aa820', '#120c10'][k % 4], 90);
  }
  // ---- vrtár roja: pred hradbami (pri zóne alebo pri stavbe) sa zavŕta, pod zemou ho nič nevidí ani nezastaví
  // (je mimo st.enemies, v st.burrows), vyhrabe sa vedľa najbližšej veže či inej stavby (nie hradby), inak pri hrade, a búra ju
  const BURROW_NEAR = 22, BURROW_DIG = 0.5;
  function burrowDue(e) {
    if (e.y > tileY(zoneTopRow()) - 2 * T) return true;
    for (const b of st.blds) if (BUILD[b.kind].block) { const x0 = tileX(b.c), y0 = tileY(b.r); if (Math.hypot(Math.max(x0 - e.x, 0, e.x - x0 - bW(b) * T), Math.max(y0 - e.y, 0, e.y - y0 - T)) < BURROW_NEAR) return true; }
    return false;
  }
  function burrowSpot(e) { // voľné miesto tesne pri cieľovej stavbe, najbližšie k vrtárovi
    let best = null, bd = 1e9;
    const tryRect = (x0, y0, x1, y1) => {
      for (const [px, py] of [[(x0 + x1) / 2, y0 - 3], [(x0 + x1) / 2, y1 + 3], [x0 - 3, (y0 + y1) / 2 + 2], [x1 + 3, (y0 + y1) / 2 + 2]]) {
        const o = occAt(Math.floor((px - G.gx0) / T), Math.floor((py - G.gy0) / T));
        if (o && o.kind && BUILD[o.kind] && BUILD[o.kind].block) continue; // na stavbe (hradbe) sa nevyhrabe
        const d = Math.hypot(px - e.x, py - e.y); if (d < bd) { bd = d; best = { x: px, y: py }; }
      }
    };
    let tb = null, td = 1e9;
    for (const b of st.blds) if (BUILD[b.kind].block && b.kind !== 'wall' && b.kind !== 'gatehouse' && b.kind !== 'mud') { const d = Math.hypot(bCenter(b).x - e.x, bCenter(b).y - e.y); if (d < td) { td = d; tb = b; } }
    if (tb) tryRect(tileX(tb.c), tileY(tb.r), tileX(tb.c) + bW(tb) * T, tileY(tb.r) + T);
    if (!best) { const h = hallRect(); tryRect(h.x0, h.y0, h.x1, h.y1); }
    return best || { x: G.hallCx, y: G.hallTop - 3 };
  }
  function updateBurrows(dt) {
    const B = st.burrows = (st.burrows || []).filter(e => !e.dead);
    for (const e of st.enemies) if (e.goUnder && !e.dead) { // zavŕta sa: hlina odletí, zmizne pod zem
      e.goUnder = false; e.dug = true; e.under = BURROW_DIG; e.attacking = false; e.foe = null; e.spot = null;
      for (let k = 0; k < 14; k++) part(e.x, e.y - 2, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.5, ['#3e2614', '#6e4422', '#a86c38'][k % 3], 90);
      B.push(e);
    }
    if (B.length) st.enemies = st.enemies.filter(e => !B.includes(e));
    for (const e of B) {
      if (e.under > 0) { e.under -= dt; continue; } // ešte sa zavŕtava
      if (!e.spot || Math.random() < dt * 0.5) e.spot = burrowSpot(e); // cieľ (stavba mohla padnúť či pribudnúť)
      if (Math.random() < dt * 6) part(e.x + (Math.random() - 0.5) * 6, e.y - 1, (Math.random() - 0.5) * 16, -8 - Math.random() * 10, 0.35, ['#3e2614', '#6e4422', '#a86c38'][Math.random() * 3 | 0], 80);
      if (moveTo(e, e.spot.x, e.spot.y, e.spd * 0.85, dt) || Math.hypot(e.spot.x - e.x, e.spot.y - e.y) < 1) { // vyhrabe sa
        e.out = true;
        for (let k = 0; k < 18; k++) part(e.x, e.y - 2, (Math.random() - 0.5) * 50, -Math.random() * 40, 0.55, ['#3e2614', '#6e4422', '#a86c38', '#c8e838'][k % 4], 90);
        AUDIO.play('crumble');
      }
    }
    if (B.some(e => e.out)) { for (const e of B) if (e.out) { e.out = false; st.enemies.push(e); } st.burrows = B.filter(e => !st.enemies.includes(e)); }
  }
  // hromádka hliny nad vrtárom pod zemou (vlní sa, ako sa posúva)
  function drawBurrow(e, time) { // vyvýšená kopa hliny s tmavým obrysom, svetlým vrcholom a hrudkami; pri zavŕtavaní rastie
    const x = Math.round(e.x * 2) / 2, y = Math.round(e.y * 2) / 2, k = e.under > 0 ? 0.4 + 0.6 * (BURROW_DIG - e.under) / BURROW_DIG : 1, wob = Math.round(Math.sin(time * 14 + (e.ph || 0))) * 0.5;
    const rows = [[6, '#3e2614'], [5.5, '#5a3a1e'], [5, '#6e4422'], [4, '#8a5a2e'], [3, '#a86c38'], [1.5, '#c48a50']]; // po pol bode odspodu: polovica šírky, farba
    const ry = r => y - 0.5 - r * 0.5, hw = w => Math.max(0.5, Math.round(w * k * 2) / 2);
    g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(x - hw(6.5), y, hw(6.5) * 2, 1);
    g.fillStyle = '#1c140e'; rows.forEach(([w], r) => g.fillRect(x - hw(w) - 0.5 + (r > 2 ? wob : 0), ry(r) - 0.5, hw(w) * 2 + 1, 1)); // obrys
    rows.forEach(([w, c], r) => { g.fillStyle = c; g.fillRect(x - hw(w) + (r > 2 ? wob : 0), ry(r), hw(w) * 2, 0.5); });
    g.fillStyle = '#2a1a0e'; g.fillRect(x - hw(4), y - 1, 0.5, 0.5); g.fillRect(x + hw(3), y - 1.5, 0.5, 0.5); // hrudky
  }
  function moveTo(o, tx, ty, spd, dt) {
    const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy);
    if (d < 0.5) return true;
    const s = Math.min(d, spd * dt);
    o.x += dx / d * s; o.y += dy / d * s;
    o.anim += dt * spd / 9;
    o._walkT = performance.now(); // ide vlastnými nohami (odtlačenie susedom nie je chôdza)
    return false;
  }

  // ---- orkský veľkráľ (boss 10. misie): vyjde z tábora v poslednej vlne, dupnutím omračuje a privoláva goblinov ----
  const KING_STOMP = { cd: 6, r: 28, stun: 2 }, KING_SUMMON = { cd: 9, n: 3, max: 9 };
  // vráti true, ak veľkráľ tento krok vybavil sám (dupnutie, súboj s vojakom); inak ide ako ostatní k radnici
  function updateOrcKing(e, dt) {
    e.stompT -= dt; e.summonT -= dt;
    if (e.summonT <= 0) {
      e.summonT = KING_SUMMON.cd;
      const mine = st.enemies.filter(o => o.summoned && !o.dead).length;
      for (let k = 0; k < Math.min(KING_SUMMON.n, KING_SUMMON.max - mine); k++) {
        const gob = spawnEnemy({ type: 'goblin', hpMul: missionHpOf(st.mission) * TIERS[st.tier || 0].hp * 1.4 });
        const a = Math.random() * 6.28;
        gob.x = e.x + Math.cos(a) * 12; gob.y = e.y + Math.sin(a) * 6; gob.summoned = true; gob.look = e.look;
        for (let q = 0; q < 8; q++) part(gob.x, gob.y - 4, (Math.random() - 0.5) * 24, -Math.random() * 24, 0.6, q % 2 ? '#5aff8a' : '#305c22', 0);
      }
      AUDIO.play('horn');
    }
    let tg = null, td = 90;
    for (const u of st.soldiers) { if (u.dead || u.helper || u.fly) continue; const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < td) { td = d; tg = u; } }
    if (!tg) return false;
    // dupnutie: zraní a omráči všetkých vojakov okolo
    if (e.stompT <= 0 && td < KING_STOMP.r) {
      e.stompT = KING_STOMP.cd; e.lunge = 0.3;
      AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.35);
      for (let k = 0; k < 28; k++) { const a = k / 28 * 6.28; part(e.x + Math.cos(a) * 6, e.y + Math.sin(a) * 3, Math.cos(a) * 60, Math.sin(a) * 30, 0.45, k % 2 ? '#967048' : '#c6a272', 0); }
      for (const u of st.soldiers) if (!u.dead && !u.helper && !u.fly && Math.hypot(u.x - e.x, u.y - e.y) < KING_STOMP.r) { hitUnit(u, e.d.atk * 0.5 * e.pow); u.stunT = KING_STOMP.stun; }
      return true;
    }
    e.attacking = false;
    if (td > 11) { footTo(e, tg.x, tg.y + 2, e.spd, dt); return true; }
    e.attacking = true;
    e.atk -= dt;
    if (e.atk <= 0) { e.atk = e.d.atkCd; e.lunge = 0.15; AUDIO.play('clang'); curAtk = e; foeStrike(e, tg, e.d.atk * e.pow); curAtk = null; }
    return true;
  }

  // vojnový mamut: goblini z vežičky strieľajú za chôdze na najbližšiu jednotku či budovu, mamut šliape po vojakoch pod sebou
  function mammothAct(e, dt) {
    e.bowT = (e.bowT == null ? 1 : e.bowT) - dt; e.stompT2 = (e.stompT2 || 0) - dt;
    if (e.bowT <= 0) {
      let tg = null, td = 76;
      for (const u of st.soldiers) { if (u.dead || u.fly) continue; const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < td) { td = d; tg = u; } }
      if (!tg) for (const b of st.blds) { if (!BUILD[b.kind].block) continue; const c = bCenter(b), d = Math.hypot(c.x - e.x, c.y - e.y); if (d < td) { td = d; tg = b; } }
      e.bowT = tg ? 0.9 : 0.3;
      if (tg) {
        const sx = e.x + (Math.random() < 0.5 ? -4 : 3), sy = e.y - e.h + 5;
        const tx = tg.kind ? tileX(tg.c) + T / 2 : tg.x, ty = tg.kind ? tileY(tg.r) + 4 : tg.y - 6;
        st.eproj.push({ x: sx, y: sy, tx, ty, tgt: tg, dmg: 6 * e.pow });
      }
    }
    if (e.stompT2 <= 0) {
      e.stompT2 = 0.8;
      for (const u of st.soldiers) if (!u.dead && !u.fly && !u.helper && Math.hypot(u.x - e.x, u.y - e.y) < 11) { hitUnit(u, e.d.atk * 0.4 * e.pow); part(u.x, u.y - 2, (Math.random() - 0.5) * 20, -10, 0.3, '#967048', 60); }
    }
  }
  // medvedí jazdec: nápor do prvého vojaka (odhodí ho a omráči); kopijníci nablízku nápor zastavia
  function bearCharge(e, dt) {
    if (e.charged) { if (!e.foe && !e.attacking) { e.rechargeT = (e.rechargeT || 0) + dt; if (e.rechargeT > 3) e.charged = false; } else e.rechargeT = 0; return; }
    for (const u of st.soldiers) {
      if (u.dead || u.helper || u.siege || u.fly || u.stunT > 0 || Math.hypot(u.x - e.x, u.y - e.y) > 11) continue;
      e.charged = true; e.rechargeT = 0;
      if (st.soldiers.some(s => !s.dead && s.ktype === 'spear' && Math.hypot(s.x - e.x, s.y - e.y) < 22)) { // les kopijí
        e.stunT = 0.9; AUDIO.play('clang');
        st.texts.push({ x: e.x, y: e.y - e.h - 2, s: '!', life: 0.8, max: 0.8 });
        for (let k = 0; k < 6; k++) part(e.x, e.y - 8, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, '#f4f4f8', 60);
        return;
      }
      hitUnit(u, e.d.atk * 0.9 * e.pow); // zraní, ale nezabije čerstvého rytiera
      const d = Math.hypot(u.x - e.x, u.y - e.y) || 1;
      u.x += (u.x - e.x) / d * 12; u.y += (u.y - e.y) / d * 12 + 4; u.stunT = 1.2; // odhodený a omráčený
      AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.15);
      for (let k = 0; k < 10; k++) part(u.x, u.y - 4, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.4, k % 2 ? '#c6a272' : '#967048', 80);
      return;
    }
  }

  // krok nepriateľa k bodu: rovno, a keď je v ceste hradba vlastného tábora, okolo nej bránou (inak by do nej narážal –
  // poistka ho vracia späť a zasekne sa pri hradbe)
  const footTo = (e, tx, ty, sp, dt) => !e.d.fly && st.camp && campWallBetween(e, { x: tx, y: ty }) ? campStep(e, tx, ty, sp, dt) : moveTo(e, tx, ty, sp, dt);
  const SIEGE_AGGRO = 34; // na takú diaľku horda zbadá obliehací stroj a vyrazí naň
  function updateEnemy(e, dt) {
    if (e.d.egg) { updateEgg(e, dt); return; }
    if (e.d.bomb && !e.entry && bombAct(e, dt)) return;
    if (e.d.brood && !e.entry && broodLay(e, dt)) return;
    e.flash = Math.max(0, e.flash - dt);
    e.lunge = Math.max(0, e.lunge - dt); if (e.mendT > 0) e.mendT -= dt; if (e.auraT > 0) e.auraT -= dt;
    if (e.riseT > 0) { e.riseT -= dt; return; } // zdvihnutý kostlivec sa vyhrabáva zo zeme
    { const m = e._rx == null ? 0 : Math.hypot(e.x - e._rx, e.y - e._ry); e._rx = e.x; e._ry = e.y; if (m < 3) e.run = (e.run || 0) + m; } // rozbeh jazdy
    e.attacking = false;
    // horenie a omráčenie
    if (e.burnT > 0) {
      e.burnT -= dt; e.hp -= e.burnDps * dt;
      if (e.burnT <= 0) e.burnDps = 0; // dohorel – ďalšie zapálenie začne odznova
      if (Math.random() < 0.35) part(e.x + (Math.random() - 0.5) * e.w * 0.5, e.y - Math.random() * e.h, 0, -12 - Math.random() * 10, 0.4, Math.random() < 0.5 ? '#f89838' : '#d83818', -10);
      if (e.hp <= 0) { kill(e); return; }
    }
    if (e.kb) { // odhodený tlakovou vlnou: kĺže preč, potom zostane omráčený
      e.x += e.kb.vx * dt; e.y += e.kb.vy * dt; e.kb.t -= dt;
      e.x = Math.max(4, Math.min(W - 4, e.x));
      if (e.kb.t <= 0) e.kb = null;
    }
    if (e.lullT > 0) e.lullT -= dt;
    if (e.stunT > 0) { e.stunT -= dt; return; }
    if (e.fear && fearStep(e, dt)) return; // vystrašený zvonom smrti: cúva, potom stojí
    if (e.curseT > 0) { // prekliaty: spomalený (chôdza aj údery); z prekliateho občas stúpne fialová iskra
      e.curseT -= dt; dt *= CURSE_SLOW;
      if (Math.random() < 0.12) part(e.x + (Math.random() - 0.5) * e.w * 0.5, e.y - Math.random() * e.h, 0, -8 - Math.random() * 6, 0.5, Math.random() < 0.5 ? '#a860e8' : '#5a2a8a', 0);
    }
    if (e.frostT > 0) { // zasiahnutý mrazom: takmer stojí aj neútočí
      e.frostT -= dt; dt *= 0.12;
      if (Math.random() < 0.3) part(e.x + (Math.random() - 0.5) * e.w * 0.6, e.y - Math.random() * e.h, 0, -4, 0.5, Math.random() < 0.5 ? '#e0f4ff' : '#88c8ff', 0);
    }
    if (e.entry) { // príchod zhora: rovno dole cez pás krajiny nad mriežkou, potom už po svojej ceste
      if (e.y < G.gy0 - 2.5 && !moveTo(e, e.x, G.gy0 - 2, e.spd * 1.3 * (e.chillT > 0 ? 0.5 : 1), dt)) return; // moveTo zastaví pol bodu pred cieľom – inak by tam ostal stáť
      e.y = Math.max(e.y, G.gy0 - 2); e.entry = false;
    }
    if (e.d.king && updateOrcKing(e, dt)) return;
    if (e.d.charge && !e.guard && foeK(e) === 'bear') bearCharge(e, dt); // obranca hradu sa nerozbieha cez hradby
    if (e.d.howdah) mammothAct(e, dt);
    if (e.venomT > 0) { // otrávený jedom z kotla: pomaly stráca zdravie, nad ním bublajú zelené bublinky
      e.venomT -= dt; e.hp -= e.venomDps * dt;
      if (e.venomT <= 0) e.venomDps = 0;
      if (Math.random() < 0.3) part(e.x + (Math.random() - 0.5) * e.w * 0.6, e.y - e.h * 0.6 - Math.random() * e.h * 0.4, (Math.random() - 0.5) * 4, -10, 0.45, Math.random() < 0.6 ? '#9cf060' : '#d8ffa0', 0);
      if (e.hp <= 0) { kill(e); return; }
    }
    if (e.chillT > 0) { e.chillT -= dt; if (!(e.venomT > 0) && !(e.brambleT > 0) && Math.random() < 0.2) part(e.x + (Math.random() - 0.5) * e.w * 0.5, e.y - Math.random() * e.h, 0, -6, 0.4, '#e0f4ff', 0); }
    if (e.guard && !armyNear(e, GUARD_R)) { // obranca hradu: kým sa vojsko nepriblíži, stojí na stráži pri svojej stavbe
      if (Math.hypot(e.guard.x - e.x, e.guard.y - e.y) > 2) { if (e.d.fly) moveTo(e, e.guard.x, e.guard.y, e.spd, dt); else campStep(e, e.guard.x, e.guard.y, e.spd, dt); }
      return;
    }
    if (e.d.burrow && !e.dug && !e.entry && burrowDue(e)) { e.goUnder = true; return; } // vrtár sa zavŕta (presun pod zem po slučke nepriateľov)
    const slow = (e.chillT > 0 ? 0.5 : 1) * (campHas('drum') ? CAMP_DRUM : 1) * (e.aura ? GUARD_AURA : 1); // vojnový bubon tábora hordu zrýchli, strážca kryštálu roj okolo seba
    const attackFn = (fn) => {
      if (e.d.heals) { e.attacking = false; return; } // liečiteľ len lieči – neútočí na vojakov ani budovy
      e.attacking = true;
      e.atk -= dt * slow;
      if (e.atk <= 0) { e.atk = foeCd(e); e.lunge = 0.15; curAtk = e; fn(); curAtk = null; }
    };
    // vlčí jazdec: prebehne cez líniu (zastavia ho len kopijníci) a ide po lukostrelcoch mimo hradieb
    if (e.d.flank && !e.guard) {
      if (e.foe && e.foe.ktype !== 'spear' && !e.foe.archer) e.foe = null;
      if (!e.foe) {
        const zoneY = tileY(zoneTopRow());
        let tg = null, td = 1e9;
        for (const u of st.soldiers) if (u.archer && !u.dead && u.y < zoneY) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < td && !wallBetween(e, u)) { td = d; tg = u; } }
        if (tg) {
          if (isGun(e) && td <= foeRange(e)) { e.aimP = { x: tg.x, y: tg.y }; attackFn(() => foeShoot(e, tg, tg.x, tg.y - 6)); return; } // puškár na zveri zastane na dostrel
          if (td < 9) { attackFn(() => foeStrike(e, tg, e.d.atk * e.pow)); return; }
          footTo(e, tg.x, tg.y, e.spd * slow * waterMul(e), dt); // za lukostrelcom, ale nie rovno cez hradbu tábora (zasekol by sa na nej)
          return;
        }
      }
    }
    if (e.d.mends) { updateMason(e, dt); return; } // opravár hradu
    // liečiteľ podľa rasy (mních, šaman, druidka, nekromant, kňaz slnka) – počas kúzla stojí ako liečiteľ hráča
    if (e.d.heals && foeHealer(e, dt) && !(e.guard && e.healTgt)) { e.attacking = false; e.foe = null; return; }
    if (e.guard) { assaultFoe(e, dt, e.spd * slow * (e.d.fly ? 1 : waterMul(e)), e.d.sapper ? () => explode(e) : attackFn); return; } // obranca hradu
    // netopiere letia priamo k radnici ponad všetko
    if (e.d.fly) {
      const hr0 = hallRect();
      const tx = Math.max(hr0.x0 + 4, Math.min(hr0.x1 - 4, G.hallCx + e.jx * 3)), ty = hr0.y0 + 4;
      e.anim += dt * 8;
      if (Math.hypot(tx - e.x, ty - e.y) <= 3) { attackFn(() => foeK(e) === 'nheli' ? dropBomb(e, { x: e.x, y: hr0.y0 + 6 }, e.d.atk * HELI.dmg * foeMul(e), true) : hitHall(e.d.atk, e.x)); return; }
      if (foeK(e) === 'nheli' && (e.bombCd = (e.bombCd == null ? 0.5 : e.bombCd) - dt) <= 0) { // cestou k radnici bombarduje vojakov a stavby pod sebou (hradby nie)
        let t = st.soldiers.find(u => !u.dead && !u.fly && Math.hypot(u.x - e.x, u.y - e.y) < 8);
        if (!t) { const b = st.blds.find(q => q.kind !== 'wall' && BUILD[q.kind].hp && BUILD[q.kind].block && Math.hypot(bCenter(q).x - e.x, bCenter(q).y - e.y) < 8); if (b) t = bCenter(b); }
        if (t) { dropBomb(e, t, e.d.atk * HELI.dmg * e.pow, true); e.bombCd = HELI.cd; }
      }
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy), sp = e.spd * slow * dt;
      e.x += dx / d * sp + Math.sin(e.anim * 0.7 + e.ph) * 0.4; e.y += dy / d * sp;
      return;
    }
    const { c, r } = tileAt(e.x, e.y);
    // pasce
    const here = occAt(c, r);
    let spd = e.spd * slow * waterMul(e);
    if (here && here !== HALL && TRAPS[here.kind] && !e.d.fly) {
      const fresh = e.trap !== here;
      e.trap = here;
      e.trapT = fresh ? 0 : (e.trapT || 0) + dt; // ako dlho na pasci stojí (lučištník na nej zastane a strieľa)
      if (here.kind === 'pit') {
        spd *= 0.5;
        const again = !fresh && e.trapT >= PIT_REPEAT; // kto v jame stojí, ostne ho zrania znova každých PIT_REPEAT s
        if (again) e.trapT = 0;
        if (fresh || again) { damage(e, bDmg(here)); for (let k = 0; k < 4; k++) part(e.x, e.y - 2, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, '#bcc0cc', 80); if (e.dead) return; }
      } else if (here.kind === 'firepit') { // kým v ohni stojí, horí ďalej (horenie sa obnovuje)
        if (fresh) AUDIO.play('fire');
        e.burnT = Math.max(e.burnT || 0, FIRE_BURN); e.burnDps = Math.max(e.burnDps || 0, bDmg(here));
      } else if (here.kind === 'beartrap' && !(here.armT > 0)) { // nabitá pasca chytí aj toho, kto na nej už stojí
        e.stunT = trapStun(here) * (e.d.boss ? 0.4 : 1); here.armT = 6; here.flash = 0.1;
        AUDIO.play('clang'); for (let k = 0; k < 5; k++) part(e.x, e.y - 2, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, '#f4f4f8', 80);
        return;
      }
    } else e.trap = null;

    // liečiteľ sa drží v zadnej línii: stojí kúsok za čelom hordy a dopredu ide, len keď treba niekoho vyliečiť
    if (e.d.heals) {
      let front = -1e9, needs = false;
      for (const o of st.enemies) {
        if (o.dead || o === e || o.d.heals || o.d.mends || o.d.fly) continue;
        if (o.y > front) front = o.y;
        if (o.hp < o.max && healable(o) && Math.hypot(o.x - e.x, o.y - e.y) > 28 && o.y > e.y - 10 && foeK(e) !== 'unec' && !(o.mendT > 0)) needs = true; // zranený spojenec mimo dosahu liečenia
      }
      if (!needs && front > -1e9 && e.y > front - 36) { e.attacking = false; return; } // dosť vpredu – čaká
    }
    // podkopník namiesto úderu vybuchne
    const attack = e.d.sapper ? () => explode(e) : attackFn;

    // súboj s rytierom / kráľom (beranidlo a podkopník rytierov ignorujú)
    if (e.d.ram || e.d.sapper || e.d.heals) e.foe = null; // liečiteľ (šaman, mních) sa nebije – za baranidlom či vojakom nebehá
    if (e.foe && (e.foe.dead || e.foe.down > 0)) e.foe = null;
    if (!e.foe && !e.d.ram && !e.d.sapper && !e.d.heals) for (const s of st.soldiers) if ((s.helper || s.archer || (s.siege && !e.d.fly && !foeRange(e)) || s.hexbat || (s.skel && !(s.riseT > 0))) && (!s.fly || s.hexbat) && !s.dead && Math.hypot(s.x - e.x, s.y - e.y) < (s.siege ? SIEGE_AGGRO : 9)) { e.foe = s; break; } // aj obliehací stroj v okolí
    // čarodejka nikoho nenapadne mečom, preto si ju horda nájde sama, keď je blízko
    const sk0 = st.king;
    if (!e.foe && !e.d.ram && !e.d.sapper && !e.d.heals && !e.d.fly && sk0 && !sk0.dead && heroDef().range && Math.hypot(sk0.x - e.x, sk0.y - e.y) < 14) e.foe = sk0;
    if (e.foe) {
      const fd = Math.hypot(e.foe.x - e.x, e.foe.y - e.y);
      if (campWallBetween(e, e.foe)) e.foe = null; // cez vlastnú hradbu sa nebije – ide ďalej k bráne
      else if (fd < foeReach(e, e.foe)) { attack(() => isGun(e) ? gunShot(e, e.foe, e.foe.x) : foeStrike(e, e.foe, e.d.atk * 0.7)); return; }
      if (e.foe && e.foe.siege && fd < SIEGE_AGGRO + 14 && !wallBetween(e, e.foe)) { footTo(e, e.foe.x + (e.x < e.foe.x ? -10 : 10), e.foe.y + 2, spd, dt); return; } // beží k obliehaciemu stroju
      e.foe = null;
    }
    // lovec (trubec roja): ide prednostne po jednotkách a hrdinovi v okolí, budovy búra až potom;
    // ak sa k cieľu nevie dostať (stojí pred stavbou), chvíľu lov vynechá a búra, čo mu stojí v ceste
    if (e.d.hunt && !e.guard && !(e.huntOff > 0) && e.y > G.gy0) {
      let tg = null, td = HUNT_R;
      for (const s of st.soldiers) if (!s.dead && !s.fly && !(s.down > 0)) { const d = Math.hypot(s.x - e.x, s.y - e.y); if (d < td && !wallBetween(e, s)) { td = d; tg = s; } }
      const hk = st.king; if (hk && !hk.dead && !(hk.down > 0)) { const d = Math.hypot(hk.x - e.x, hk.y - e.y); if (d < td && !wallBetween(e, hk)) { td = d; tg = hk; } }
      if (tg) {
        e.foe = tg;
        if (td < (tg.siege ? 17 : 12)) { e.huntJam = 0; e.aimP = { x: tg.x, y: tg.y }; attack(() => hitUnit(tg, e.d.atk * 0.7)); return; }
        const ox = e.x, oy = e.y;
        footTo(e, tg.x, tg.y + 2, spd, dt);
        e.huntJam = Math.hypot(e.x - ox, e.y - oy) < spd * dt * 0.3 ? (e.huntJam || 0) + dt : 0;
        if (e.huntJam > 0.8) { e.huntOff = 2.5; e.huntJam = 0; } // zaseknutý (stavba v ceste) – najprv ju zbúra
        return;
      }
    }
    if (e.huntOff > 0) e.huntOff -= dt;
    // goblin-lukostrelec: zastaví v dosahu a strieľa
    if (foeRange(e) && e.y > G.gy0 + 10) {
      const R = foeRange(e);
      let tgt = null, td = R;
      for (const b of st.blds) {
        if (!BUILD[b.kind].block) continue;
        const d = Math.hypot(bCenter(b).x - e.x, tileY(b.r) + 2 - e.y); // k stavbe (veža je vysoká), nie k päte jej políčka
        if (d < td) { td = d; tgt = b; }
      }
      const hrr = hallRect();
      const dh = Math.hypot(Math.max(hrr.x0 - e.x, 0, e.x - hrr.x1), Math.max(hrr.y0 - e.y, 0, e.y - hrr.y1));
      if (dh < td) { td = dh; tgt = HALL; }
      for (const u of st.soldiers) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < (u.fly ? R : td * 0.8)) { td = u.fly ? 0 : d; tgt = u; } } // sokoly zostrelí prednostne
      if (st.king && !st.king.dead && !(st.king.down > 0)) { const d = Math.hypot(st.king.x - e.x, st.king.y - e.y); if (d < Math.min(R, td * 0.8)) { td = d; tgt = st.king; } } // aj na hrdinu (každého, nielen čarodejku)
      if (tgt) {
        e.aimP = tgt === HALL ? { x: Math.max(hrr.x0, Math.min(hrr.x1, e.x)), y: hrr.y0 } : tgt.kind ? bCenter(tgt) : { x: tgt.x, y: tgt.y };
        attackFn(() => {
          let tx, ty;
          if (tgt === HALL) { tx = Math.max(hrr.x0 + 2, Math.min(hrr.x1 - 2, e.x)); ty = hrr.y0 + 4; }
          else if (tgt.kind) { tx = bCenter(tgt).x; ty = tileY(tgt.r) + 4; }
          else { tx = tgt.x; ty = tgt.y - (tgt.fly ? 16 : 6); }
          foeShoot(e, tgt, tx, ty);
        });
        return;
      }
    }
    // budova na dosah? horda ničí všetko, čo jej príde pod ruku
    let nearB = null, nd = e.d.colossus ? 13 : 3.5; // úľový koloss je veľký – na stavbu dosiahne z diaľky
    if (e.d.ram) e.ramKey = null;
    const climb = foeClimbs(e);
    for (const b of st.blds) {
      if (!BUILD[b.kind].block || (climb && b.kind === 'wall')) continue; // pavúk hradby nebúra, prelezie ich
      const x0 = tileX(b.c), y0 = tileY(b.r);
      if (e.d.ram) { // baranidlo útočí len zhora alebo zdola (stojí v stĺpci stavby) a na jedno políčko stavby najviac jedno
        if (e.x < x0 - 1 || e.x > x0 + bW(b) * T + 1) continue;
        const key = Math.max(b.c, Math.min(b.c + bW(b) - 1, tileAt(e.x, e.y).c)) + ',' + b.r;
        if (st.enemies.some(o => o !== e && !o.dead && o.d.ram && o.ramKey === key)) continue;
      }
      const d = Math.hypot(Math.max(x0 - e.x, 0, e.x - x0 - bW(b) * T), Math.max(y0 - e.y, 0, e.y - y0 - T));
      if (d < nd) { nd = d; nearB = b; }
    }
    if (nearB) {
      if (e.d.ram) e.ramKey = Math.max(nearB.c, Math.min(nearB.c + bW(nearB) - 1, tileAt(e.x, e.y).c)) + ',' + nearB.r; // toto políčko je jeho
      e.aimP = bCenter(nearB); attack(() => hitBuilding(nearB, e.d.atk, e)); return;
    }
    // podkopník beží rovno k najbližšej hradbe
    if (e.d.sapper && e.y > G.gy0 + 4) {
      let tw = null, td = 1e9;
      for (const b of st.blds) if (b.kind === 'wall') { const d = Math.hypot(tileX(b.c) + T / 2 - e.x, tileY(b.r) + T / 2 - e.y); if (d < td) { td = d; tw = b; } }
      if (tw) { footTo(e, tileX(tw.c) + T / 2, tileY(tw.r) + T / 2, spd, dt); return; }
    }
    // pri radnici?
    const hr = hallRect();
    const qx = Math.max(hr.x0 + 2, Math.min(hr.x1 - 2, e.x)), qy = Math.max(hr.y0 - 1, Math.min(hr.y1 - 1, e.y));
    const nearHall = Math.abs(c - (G.hc0 + 1)) <= 2 && r >= G.hr0 - 1 && r <= G.hr0 + HALL_ROWS;
    if (nearHall) {
      let tx = qx, ty = qy;
      if (e.y < hr.y0) ty = hr.y0 - 1; // zhora
      else if (e.y >= hallBody().y1 - 0.5) ty = hallBody().y1 + 1; // zdola: pred predným múrom
      else if (e.x < hr.x0) tx = hr.x0 - 3; else if (e.x > hr.x1) tx = hr.x1 + 3;
      if (Math.hypot(tx - e.x, ty - e.y) <= 2.5) { e.aimP = { x: qx, y: hr.y0 + 8 }; attack(() => hitHall(e.d.atk, e.x)); return; }
      moveTo(e, tx + e.jx * 0.5, ty, spd, dt);
      return;
    }
    if (climb && e.y > G.gy0) { moveTo(e, G.hallCx + e.jx * 2, G.hallTop, spd, dt); return; } // pavúk ide rovno k hradu cez hradby
    // tlačenica: kto sa dlhšie nepohne dopredu (stojí v rade pred otvorom v hradbe), začne búrať najbližšiu hradbu vedľa seba
    // smerom k hradu – jediný otvor tak nie je dokonalá pasca, horda sa rozleje
    if (e.bash && (e.bash.hp <= 0 || !st.blds.includes(e.bash))) { e.bash = null; e.jamT = 0; }
    if (!e.bash && !e.d.fly) {
      const mv = e._jx == null ? 1 : Math.hypot(e.x - e._jx, e.y - e._jy);
      e._jx = e.x; e._jy = e.y;
      e.jamT = mv < spd * dt * 0.3 ? (e.jamT || 0) + dt : Math.max(0, (e.jamT || 0) - dt * 2);
      if (e.jamT > JAM_T) {
        let pick = null, pd = 1e9;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc, nr = r + dr;
          if ((!dc && !dr) || nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
          const o = st.occ[nr * G.cols + nc];
          if (!blocks(o) || o === HALL) continue;
          const v = st.dist[nr * G.cols + nc] - dr * 2; // radšej hradbu pred sebou (k hradu) než bokom
          if (v < pd) { pd = v; pick = o; }
        }
        if (pick) e.bash = pick; else e.jamT = JAM_T * 0.5; // nič na búranie – skúsi to o chvíľu znova
      }
    }
    if (e.bash) {
      const o = e.bash, bx = tileX(o.c) + T / 2, by = tileY(o.r) + T / 2;
      const ex = Math.max(tileX(o.c) - 1, Math.min(tileX(o.c) + T + 1, e.x)), ey = Math.max(tileY(o.r) - 2, Math.min(tileY(o.r) + T, e.y));
      if (Math.hypot(ex - e.x, ey - e.y) <= 3) { attack(() => hitBuilding(o, e.d.atk, e)); return; }
      moveTo(e, (ex + bx) / 2, (ey + by) / 2 - 2, spd, dt);
      return;
    }
    // ďalšie políčko podľa poľa vzdialeností
    const D = st.dist, i0 = r * G.cols + c;
    let best = -1, bd = D[i0], bc = c, br = r;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
      if (dc && dr && (blocks(occAt(c + dc, r)) || blocks(occAt(c, r + dr)) || blocks(occAt(nc, nr)) || campWallFoe(c + dc, r) || campWallFoe(c, r + dr))) continue; // šikmo nie cez roh hradby (ani tábora)
      const v = D[nr * G.cols + nc] + (dc && dr ? 0.45 : 0);
      if (v < bd) { bd = v; best = nr * G.cols + nc; bc = nc; br = nr; }
    }
    if (best < 0) { moveTo(e, G.hallCx, G.hallTop, spd, dt); return; }
    const o = st.occ[best];
    if (blocks(o)) {
      // treba rozbiť budovu v ceste
      const bx = tileX(bc) + T / 2, by = tileY(br) + T / 2;
      const ex = Math.max(tileX(bc) - 1, Math.min(tileX(bc) + T + 1, e.x));
      const ey = Math.max(tileY(br) - 2, Math.min(tileY(br) + T, e.y));
      if (Math.hypot(ex - e.x, ey - e.y) <= 3) { attack(() => hitBuilding(o, e.d.atk, e)); return; }
      moveTo(e, (ex + bx) / 2, (ey + by) / 2 - 2, spd, dt);
      return;
    }
    moveTo(e, tileX(bc) + T / 2 + e.jx, tileY(br) + T / 2 + e.jy, spd, dt);
  }

  // odtláčanie v tlačenici: kto práve bojuje, stojí skoro pevne a uhne ten druhý (inak by sa bojujúci počas úderu šmýkali)
  const FIGHT_HOLD = 0.15;
  const JAM_T = 1.5; // koľko sekúnd v tlačenici (bez postupu), kým nepriateľ začne búrať hradbu vedľa seba
  const enemyFights = e => !!(e.foe && !e.foe.dead && Math.hypot(e.foe.x - e.x, e.foe.y - e.y) < 14) || !!e.attacking;
  const soldierFights = u => !!(u.inReach && u.tgt && !u.tgt.dead);
  // keď bojuje len jeden z dvojice, druhý uhne aj zaňho (spolu sa rozostúpia rovnako); keď bojujú obaja, rozostupujú sa pomaly
  const holdK = (a, b) => Math.max(a, b) < 1 ? 1 : 2 / (a + b);
  const heavyFoe = e => !!(e.d.ram || e.d.giant);
  function separate() {
    const es = st.enemies.filter(e => !e.d.fly);
    const hold = es.map(e => enemyFights(e) ? FIGHT_HOLD : 1);
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const a = es[i], b = es[j];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      const min = heavyFoe(a) && heavyFoe(b) ? Math.max(24, (a.w + b.w) * 0.5) : (a.w + b.w) * 0.3; // dva stroje (obri) hordy majú väčší odstup
      if (d2 > min * min || d2 < 0.01) continue;
      const d = Math.sqrt(d2), ha = heavyFoe(a), hb = heavyFoe(b);
      if (ha !== hb) { // ťažký stroj či obor má prednosť: sám sa neodtláča, uhne mu aj strelec, ktorý práve strieľa (inak by sa baranidlo zaseklo za strelcami)
        const p2 = (min - d) * 0.5, o = ha ? b : a, sgn = ha ? 1 : -1;
        o.x += sgn * dx / d * p2; o.y += sgn * dy / d * p2 * 0.5;
        continue;
      }
      const push = (min - d) * 0.25 * holdK(hold[i], hold[j]);
      a.x -= dx / d * push * hold[i]; a.y -= dy / d * push * hold[i] * 0.5;
      b.x += dx / d * push * hold[j]; b.y += dy / d * push * hold[j] * 0.5;
    }
  }

  // vlastní pešiaci aj hrdina sa navzájom jemne odtláčajú, aby nestáli jeden v druhom (každý má svoje miesto)
  const sepW = u => u.siege ? 2 : u.isKing ? 1 : 0; // kto má prednosť: obliehací stroj, potom hrdina – uhne ten ľahší
  function separateFlyers(fs) { // letci si držia odstup ~6 bodov (bez narážania do terénu – letia ponad všetko)
    const min = 6;
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j];
      let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 > min * min) continue;
      if (d2 < 0.01) { const r = (i * 7 + j * 3) % 8 * 0.785; dx = Math.cos(r) * 0.1; dy = Math.sin(r) * 0.1; d2 = 0.01; }
      const d = Math.sqrt(d2), push = (min - d) * 0.25;
      a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
    }
  }
  function separateSoldiers() {
    const k = st.king, us = st.soldiers.filter(s => !s.fly && !s.dead);
    if (k && !k.dead && !k.tpBack) us.push(k); // hrdina neprechádza cez vlastných – rozostúpia sa pred ním
    const hold = us.map(u => soldierFights(u) ? FIGHT_HOLD : 1);
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i], b = us[j];
      const big = a.siege || b.siege ? 11 : (a.isKing || b.isKing) && (heroDef().spr === 'bearlord' || heroDef().quake) ? 10 : a.isKing || b.isKing ? 8 : 7; // hrdina je o kúsok širší, vojvoda na medveďovi ešte viac
      if (a.siege && b.siege) { // dva obliehacie stroje: väčší odstup; kto stojí na mieste (búši, strieľa), ten sa nehne a uhne idúci
        if (!a.siegeGo && !b.siegeGo) continue;
        let dx = b.x - a.x, dy = b.y - a.y; const q = Math.hypot(dx, dy); if (q >= SIEGE_GAP) continue;
        if (Math.abs(dx) < 1) dx = a.slot < b.slot ? 1 : -1; // idú za sebou: rozídu sa aj do strán
        const n = Math.hypot(dx, dy) || 1, p = Math.min(0.35, (SIEGE_GAP - q) * 0.06), wa = a.siegeGo ? b.siegeGo ? 0.5 : 1 : 0;
        a.x -= dx / n * p * wa; a.y -= dy / n * p * wa; b.x += dx / n * p * (1 - wa); b.y += dy / n * p * (1 - wa);
        continue;
      }
      const spid = a.spr === 'dspider' || b.spr === 'dspider'; // púštny pavúk má nohy široko roztiahnuté – s menším odstupom by liezol susedovi (aj kráľovi) po chrbte
      let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; const min = spid ? Math.max(big, a.isKing || b.isKing ? 15 : 12) : big;
      if (d2 > min * min) continue;
      if (d2 < 0.01) { dx = j % 2 ? 0.1 : -0.1; dy = 0.05; d2 = 0.0125; } // stoja presne v sebe: rozídu sa do strán
      const d = Math.sqrt(d2), push = (min - d) * 0.2 * holdK(hold[i], hold[j]);
      // obliehací stroj má prednosť: ťažký voz sa neodtláča, uhne mu pešiak (inak sa stroj pri obchádzaní otáčal a preblikával); hrdinovi uhne vojak
      const wa = sepW(a), wb = sepW(b), ka = wa > wb ? 0 : wb > wa ? 2 : 1, kb = 2 - ka;
      a.x -= dx / d * push * hold[i] * ka; a.y -= dy / d * push * hold[i] * 0.6 * ka;
      b.x += dx / d * push * hold[j] * kb; b.y += dy / d * push * hold[j] * 0.6 * kb;
    }
  }

  function hitUnit(u, dmg, aimed) { // aimed: šíp či guľka namierená na jednotku
    if (curAtk && !cleaving) dmg *= foeMul(curAtk);
    if (curAtk && curAtk.d.colossus && !cleaving) { // úľový koloss dupne: zasiahne všetkých okolo
      cleaving = true; const c0 = curAtk;
      for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (o !== u && !o.dead && !o.fly && Math.hypot(o.x - c0.x, o.y - c0.y) < COLOSSUS_STOMP) hitUnit(o, dmg * 0.6);
      cleaving = false; colossusStompFx(c0);
    }
    if (curAtk && curAtk.d.guardian && !cleaving) { // strážca kryštálu: sek čepeľami zasiahne všetkých pred ním
      cleaving = true; const g0 = curAtk, f = FACE8[g0.face8 == null ? 2 : g0.face8];
      for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (o !== u && !o.dead && !o.fly && Math.hypot(o.x - g0.x, o.y - g0.y) < GUARD_CLEAVE && (o.x - g0.x) * f[0] + (o.y - g0.y) * f[1] > -2) hitUnit(o, dmg);
      cleaving = false;
    }
    if (u.isKing && u.tpBack > 0) return; // čarodejku počas teleportu nič nezraní
    if (aimed && u.ktype === 'knight' && isNordic()) { dmg *= DWARF.arrow; shieldSpark(u); } // štítonoš: šípy a guľky uberú polovicu
    if (u.immT > 0) return; // rytierka po prísahe za hrobom, znovuzrodený elf: chvíľu nezraniteľní
    u.hp -= dmg * bannerMul(u) * (u.isKing && u.revived ? 2 - 0.25 * spT('undying') : 1) * (u.armor || 1) * (u.rageT > 0 ? 1.2 : 1) * (u.hideT > 0 ? 0.5 - 0.1 * spT('hide') : 1) * (u.sunT > 0 ? 0.7 - 0.05 * spT('bless') : 1) * (u.stoneT > 0 ? 0.4 - 0.05 * spT('stone') : 1) * (u.thornT > 0 ? 0.65 : 1); u.flash = 0.08; // v zúrivosti sa nekryje, medvedia koža zastaví polovicu
    part(u.x, u.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, u.skel ? '#d8ccb0' : '#e84838', 100); // kostlivec nekrváca
    if (u.thornT > 0 && curAtk && !curAtk.dead && !cleaving && Math.hypot(curAtk.x - u.x, curAtk.y - u.y) < 28) { // tŕnistá kôra: útočník zblízka sa zraní o tŕne
      const o = curAtk; damage(o, dmg * (0.6 + 0.2 * spT('thorns')) + 3);
      for (let q = 0; q < 5; q++) part(u.x + (o.x - u.x) * 0.5, u.y - 7 + (o.y - u.y) * 0.5, (o.x - u.x) * 2 + (Math.random() - 0.5) * 20, (o.y - u.y) * 2 - Math.random() * 20, 0.3, q % 2 ? '#d8b880' : '#5cc25a', 60);
    }
    if (u.hp <= 0 && u.sproutT > 0) { // znovuzrodenie: padlý vojak hneď vstane (raz)
      u.hp = u.max * (u.sproutHp || 0.5); u.sproutT = 0; u.immT = 1; u.flash = 0;
      leafBurst(u.x, u.y - 6, 18, 40); st.marks.push({ x: u.x, y: u.y, life: 0.5, max: 0.5, wave: 12, heal: true }); AUDIO.play('unlock');
    }
    if (u.isKing && u.hp <= 0 && u.oathT > 0) { // prísaha za hrobom: nepadne, ostane s 1 životom a chvíľu je nezraniteľná
      u.hp = 1; u.oathT = 0; u.immT = u.oathImm || 3;
      for (let q = 0; q < 24; q++) { const a = q / 24 * 6.28; part(u.x, u.y - 8, Math.cos(a) * 45, Math.sin(a) * 30, 0.5, q % 2 ? '#35ddda' : '#c8fffa', 0); }
      st.shake = Math.max(st.shake, 0.2); AUDIO.play('bell'); banner('Ešte nie!');
    }
    if (u.isKing && u.hp <= 0 && !u.revived && !st.undyCd && spellOn('undying')) { // návrat z hrobu: pán duchov hneď vstane, do konca vlny dostáva dvojnásobné poškodenie
      st.undyCd = 1; u.revived = true; u.hp = kingMax() * Math.min(1, 0.6 * abilPow('undying')); u.flash = 0; u.stunT = 0;
      for (let q = 0; q < 30; q++) { const a = q / 30 * 6.28; part(u.x + Math.cos(a) * 6, u.y - 2 + Math.sin(a) * 3, Math.cos(a) * 20, -20 - Math.random() * 30, 0.8, ['#ffffff', '#aaffff', '#35ddda', '#1e8a88'][q % 4], -20); }
      st.marks.push({ x: u.x, y: u.y, life: 0.7, max: 0.7, wave: 26, grave: true });
      st.shake = Math.max(st.shake, 0.25); AUDIO.play('bell'); banner('Návrat z hrobu!'); abilityUsed('undying');
    }
    if (u.hp > 0) return;
    if (u.isKing) { // kráľ padol – do konca vlny nebojuje, po vlne ho možno oživiť za zlato
      u.post = null; syncHeroHome();
      u.dead = true; u.deadT = 0; u.fadeT = null; u.tgt = null; u.flash = 0;
      for (let k = 0; k < 10; k++) part(u.x, u.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 40, 0.6, '#f8d048', 80);
      AUDIO.play('crumble');
      slowmoT = SLOWMO_DUR;
    } else {
      u.dead = true;
      const dk = isUndead() && !u.skel && !u.helper && (u.ktype === 'knight' || u.ktype === 'spear'); // čierny rytier či kopijník z mauzólea
      for (let k = 0; k < 8; k++) part(u.x, u.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 40, 0.5, u.skel ? ['#d8ccb0', '#a8a08c', '#35ddda'][k % 3] : dk ? ['#2a2a36', '#54406e', '#35ddda'][k % 3] : ['#3c64c8', '#bcc0cc', '#e84838'][k % 3], 120); // kostlivec sa rozpadne na kosti
      if (!u.skel && !u.helper && !u.siege && !u.fly) { addCorpse(u.x, u.y); foeCorpse(u.x, u.y); }
      if ((u.siege === 'ram' || u.siege === 'cat') && isUndead()) { // kostený baran či lebkomet: z rozbitého voza sa vyhrabú 3 kostlivci a chvíľu bojujú ďalej (zelené oživovanie)
        const hp = OSSUARY.hp * 1.2;
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI * 2 + 0.5, x0 = u.x + Math.cos(a) * 7, y0 = u.y + Math.sin(a) * 4;
          st.soldiers.push({ skel: true, grave: true, riseT: OSSUARY.rise + i * 0.1, lifeT: 15, x: x0, y: y0, hp, max: hp, dmg: OSSUARY.dmg, spd: OSSUARY.spd, cd: 0.6, tgt: null, anim: 0, flash: 0, swing: 0, dead: false, slot: st.soldierN++ });
          for (let q = 0; q < 8; q++) part(x0 + (Math.random() - 0.5) * 8, y0 - Math.random() * 2, (Math.random() - 0.5) * 10, -6 - Math.random() * 12, 0.6, ['#6aff5a', '#2fae3c', '#6a4a30', '#c8ffb0'][q % 4], -8);
        }
        for (let k = 0; k < 14; k++) part(u.x + (Math.random() - 0.5) * 14, u.y - 4 - Math.random() * 6, (Math.random() - 0.5) * 50, -Math.random() * 40, 0.7, ['#d8ccb0', '#4a3220', '#3a2a4c', '#6a4a30'][k % 4], 110); // trosky: kosti, drevo, fialová strecha
      }
      if (dk) (st.ghosts || (st.ghosts = [])).push({ x: u.x, y: u.y, t: 0, dmg: (u.dmg || 10) * GHOST_DMG, tgt: null, trail: [] }); // o 2 s z neho vyletí duch
    }
  }

  function priorityEnemy(x, y, rad, prio, fly) { // fly: aj letci (puškár ich zostrelí)
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || (e.d.fly && !fly) || !prio(e)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= rad && d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // hrdina bráni celú šírku stavebnej zóny: okrem okruhu pred radnicou zasiahne aj nepriateľa kdekoľvek v zóne
  // alebo tesne pred ňou (napr. pri veži na okraji)
  const heroBandTop = () => tileY(zoneTopRow()) - T;
  // miesto, ktoré hrdina bráni: stanovište zvolené ťuknutím (k.post), inak pri radnici
  const heroPos = k => k.post || { x: k.hx, y: k.hy };
  // na stanovišti bráni len jeho okolie; doma aj celú stavebnú zónu
  const heroReaches = (e, aggro) => { const k = st.king, h = heroPos(k); return Math.hypot(e.x - h.x, e.y - h.y) <= aggro || (!k.post && e.y >= heroBandTop()); };
  // stihne hrdina nepriateľa, kým ho zničia iní? Sčíta strely, ktoré už k nemu letia, a poškodenie,
  // ktoré mu za čas cesty hrdinu dajú veže (strieľajú na toho, kto je najbližšie k radnici) a rytier, s ktorým bojuje
  const TOWER_KINDS = { tower: 1, mage: 1, pitch: 1, icetower: 1, ballista: 1 };
  function doomed(e, eta) {
    let dmg = 0;
    for (const p of st.proj) if (p.tgt === e) dmg += p.dmg || 0;
    if (dmg >= e.hp) return true;
    let dps = 0;
    const tileDist = q => { const t = tileAt(q.x, q.y); return st.dist[t.r * G.cols + t.c] || 0; };
    const de = tileDist(e);
    for (const b of st.blds) {
      if (!TOWER_KINDS[b.kind] || (b.hp != null && b.hp <= 0)) continue;
      const c = bCenter(b), rng = bRange(b);
      if (Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      if (st.enemies.some(o => o !== e && !o.dead && o.y >= 4 && Math.hypot(o.x - c.x, o.y - c.y) <= rng && tileDist(o) < de)) continue; // veža mieri na iného
      dps += bDmg(b) / bCd(b);
    }
    if (e.foe && e.foe !== st.king && !e.foe.dead) dps += (e.foe.dmg || 0) / 0.8;
    return dmg + dps * eta >= e.hp;
  }
  // čas, za ktorý hrdina dôjde k nepriateľovi na dosah úderu
  const heroEta = (u, e, reach) => Math.max(0, Math.hypot(e.x - u.x, e.y - u.y) - reach) / Math.max(1, u.spd || 20);
  function nearestEnemyWhere(x, y, ok, preferFree, fly) {
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || (e.d.fly && !fly) || masonFar(e, x, y) || !ok(e)) continue;
      let d = Math.hypot(e.x - x, e.y - y);
      if (preferFree && e.foe) d += 25;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // nepriateľ pri hrade (útočí naň alebo k nemu tesne dorazil) – vojaci ho idú brániť prednostne
  const atHall = e => { if (e.dead || e.d.fly || isAssault()) return false; const hr = hallRect(); return e.x > hr.x0 - 14 && e.x < hr.x1 + 14 && e.y > hr.y0 - 14 && e.y < hr.y1 + 6; };
  function nearestEnemy(x, y, rad, preferFree, ok, fly) { // fly: aj letci (puškár ich zostrelí)
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || (e.d.fly && !fly) || masonFar(e, x, y) || (ok && !ok(e))) continue;
      let d = Math.hypot(e.x - x, e.y - y);
      if (d > rad) continue;
      if (preferFree && e.foe) d += 25;
      if (preferFree) d += 12 * (e.atkN || 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // vlastné budovy (veže, bane, kaplnky…) rytieri prejdú – hradby len cez bránu, radnicou len jej horným radom
  const knightPass = (c, r) => {
    if (campWallAt(c, r)) return false; // hradba či brána tábora – treba ju zbúrať
    const o = occAt(c, r);
    if (o === HALL) return r === G.hr0;
    return !o || o.kind !== 'wall' || o.gate;
  };
  const musterYOf = () => Math.max(G.gy0 + 30, tileY(zoneTopRow()) - 28);
  // dostanú sa rytieri z kasární von k zhromaždisku pred zónou? (pri budovaní upozorní, ak nie)
  function knightsBlocked(b) {
    if (b.kind === 'falconry') return false; // pavúky z hniezda prelezú hradby
    const sc = b.c, sr = Math.min(G.rows - 1, b.r + 1), goalR = Math.floor((musterYOf() - G.gy0) / T);
    const seen = new Uint8Array(G.cols * G.rows), q = [];
    for (let k = 0; k < bW(b) && sc + k < G.cols; k++) { q.push(sr * G.cols + sc + k); seen[sr * G.cols + sc + k] = 1; } // pod každým políčkom stavby
    for (let h = 0; h < q.length; h++) {
      const i = q[h], c = i % G.cols, r = (i / G.cols) | 0;
      if (r <= goalR) return false;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
        const ni = nr * G.cols + nc;
        if (seen[ni] || !knightPass(nc, nr)) continue;
        seen[ni] = 1; q.push(ni);
      }
    }
    return true;
  }
  const blockedBarracks = () => st.blds.filter(b => (homeUnit(b) || b.kind === 'range') && knightsBlocked(b));

  // cesta jednotiek po políčkach: bránou a voľným priestorom (aj cez pasce a dlažbu), cez vlastné budovy (veže, bane…) len keď
  // inak niet cesty – vstup do budovy stojí ako dlhá obchádzka. Pole vzdialeností k cieľu sa pamätá, kým sa rozostavenie nezmení.
  const BLD_STEP = 25;
  let kField = { pass: null, fields: new Map() };
  function passField() { // 0 = neprejde, 1 = voľno / brána, 2 = cez budovu
    const p = new Uint8Array(G.cols * G.rows);
    for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) {
      if (!knightPass(c, r)) continue;
      const o = occAt(c, r);
      p[r * G.cols + c] = o && o !== HALL && o.kind !== 'wall' && BUILD[o.kind].block !== false ? 2 : 1;
    }
    return p;
  }
  function distField(goal, pass) {
    const n = pass.length, dist = new Float32Array(n).fill(Infinity), done = new Uint8Array(n);
    dist[goal] = 0;
    for (;;) { // Dijkstra (políčok je málo)
      let i = -1, bd = Infinity;
      for (let k = 0; k < n; k++) if (!done[k] && dist[k] < bd) { bd = dist[k]; i = k; }
      if (i < 0) break;
      done[i] = 1;
      const c = i % G.cols, r = (i / G.cols) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
        const ni = nr * G.cols + nc, pv = pass[ni];
        if (!pv || done[ni]) continue;
        const nd = bd + (pv === 2 ? BLD_STEP : 1);
        if (nd < dist[ni]) dist[ni] = nd;
      }
    }
    return dist;
  }
  function knightStep(a, b) {
    const pass = passField();
    if (!kField.pass || kField.pass.length !== pass.length || kField.pass.some((v, i) => v !== pass[i])) kField = { pass, fields: new Map() };
    const goal = b.r * G.cols + b.c, startI = a.r * G.cols + a.c;
    let dist = kField.fields.get(goal);
    if (!dist) { if (kField.fields.size > 80) kField.fields.clear(); dist = distField(goal, pass); kField.fields.set(goal, dist); }
    let best = null, bd = dist[startI]; // stojí v budove (napr. pri kasárňach): vyberie najlepšieho suseda
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const nc = a.c + dc, nr = a.r + dr;
      if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
      const v = dist[nr * G.cols + nc];
      if (v === Infinity) continue;
      if (dc && dr && (!knightPass(a.c + dc, a.r) || !knightPass(a.c, a.r + dr))) continue;
      const score = v + (dc && dr ? 0.5 : 0);
      if (score < bd) { bd = score; best = { c: nc, r: nr }; }
    }
    return best;
  }
  function moveKnight(u, tx, ty, spd, dt) {
    if (u.climb) return moveTo(u, tx, ty, spd, dt); // pavúk: prelezie hradby – ide rovno, bez obchádzky k bráne
    const a = tileAt(u.x, u.y), b = tileAt(tx, ty);
    if (a.c === b.c && a.r === b.r) return moveTo(u, tx, ty, spd, dt);
    u.repath = (u.repath || 0) - dt;
    if (u.repath <= 0 || !u.at || u.at.c !== a.c || u.at.r !== a.r || !u.goal || u.goal.c !== b.c || u.goal.r !== b.r) {
      u.next = knightStep(a, b); u.at = a; u.goal = b; u.repath = 0.3;
    }
    if (!u.next) return false; // cesta neexistuje (zamurovaný bez brány)
    return moveTo(u, tileX(u.next.c) + T / 2, tileY(u.next.r) + T / 2 + 3, spd, dt);
  }

  // lesná lovkyňa: šíp letí rýchlo a zasiahne jediný cieľ; v loveckom inštinkte sa po zásahu odrazí na ďalšieho
  const leafShot = k => heroDef().proj !== 'leaf' ? null : { spd: 290, splash: 0, glow: k.huntT > 0, hop: k.huntT > 0 ? 0.5 + 0.15 * spT('hunt') : 0 };
  // čarodejka: stojí pri radnici a strieľa ohnivé strely na najbližšieho nepriateľa (aj na netopiere); bez cieľa sa vracia domov
  function updateSorc(k, dt) {
    k.flash = Math.max(0, k.flash - dt); k.cd = Math.max(0, k.cd - dt); k.swing = Math.max(0, (k.swing || 0) - dt);
    const rng = heroDef().range;
    // cieľ si drží, kým žije a je na dostrel (inak by sa medzi výstrelmi otáčala k inému, než ktorého práve zasahuje);
    // prednosť má ten, kto ju práve napadol zblízka; inak najbližší v dostrele alebo v stavebnej zóne – k tomu podíde
    const keep = k.aim && !k.aim.dead && Math.hypot(k.aim.x - k.x, k.aim.y - k.y) <= rng + 8 ? k.aim : null;
    const attacker = nearestEnemyWhere(k.x, k.y, e => e.foe === k && Math.hypot(e.x - k.x, e.y - k.y) < 16, false, true);
    const t = attacker || keep || nearestEnemyWhere(k.x, k.y, e => Math.hypot(e.x - k.x, e.y - k.y) <= rng || (heroReaches(e, 0) && !doomed(e, heroEta(k, e, rng))), false, true);
    const inRng = t && Math.hypot(t.x - k.x, t.y - k.y) <= rng + (t === keep ? 8 : 0);
    k.aim = inRng ? t : null;
    if (t && !inRng) { moveKnight(k, t.x, t.y, k.spd * waterMul(k), dt); k.anim += dt * 6; }
    else if (t) {
      if (k.cd <= 0) {
        k.cd = heroDef().cd * attrMul('aspd') * (st.cryT > 0 ? 0.6 : 1) * (k.huntT > 0 ? 0.42 : 1); k.swing = hero8(heroDef().spr) && hero8(heroDef().spr).cast ? CAST_T : 0.15;
        const set = hero8(heroDef().spr);
        if (set) k.face8 = dir8(t.x - k.x, t.y - k.y); // natočí sa k cieľu ešte pred výstrelom
        const tip = set ? set[k.face8].tip : { x: 5, y: -15 };
        if (heroDef().proj === 'soul' || heroDef().proj === 'red') soulStrike(k, t, null, tip, heroDef().proj === 'red'); // pán duchov nestrieľa: ako duchová veža vysaje dušu priamo z cieľa, len mocnejšie
        else st.proj.push({ k: heroDef().proj || 'fire', x: k.x + tip.x, y: k.y + tip.y, tgt: t, tx: t.x, ty: t.y - t.h * 0.5, dmg: kingDmg(), spd: 150, splash: 8, vx: 0, vy: -1, ...leafShot(k) });
        if (heroDef().proj === 'spirit') (st.castFx || (st.castFx = [])).push({ x: k.x + tip.x, y: k.y + tip.y, t: 0, max: 0.75, seed: Math.random() * 6 }); // zelený vír pri kameni palice
        AUDIO.play(heroDef().proj === 'leaf' ? 'arrow' : 'fire');
      }
    } else {
      const cp = heroCampTarget(k, rng); // bez nepriateľa strieľa na stavbu tábora v dostrele od svojho miesta
      if (cp && Math.hypot(cp.x - k.x, cp.y - k.y) > rng) { moveKnight(k, cp.x, cp.y, k.spd * waterMul(k), dt); k.anim += dt * 6; }
      else if (cp) {
        if (k.cd <= 0) {
          k.cd = heroDef().cd * attrMul('aspd') * (st.cryT > 0 ? 0.6 : 1) * (k.huntT > 0 ? 0.42 : 1); k.swing = hero8(heroDef().spr) && hero8(heroDef().spr).cast ? CAST_T : 0.15;
          const set = hero8(heroDef().spr), a = campAim(cp);
          if (set) k.face8 = dir8(cp.x - k.x, cp.y - k.y);
          const tip = set ? set[k.face8].tip : { x: 5, y: -15 };
          if (heroDef().proj === 'soul' || heroDef().proj === 'red') soulStrike(k, null, { o: cp, x: a.x, y: a.y }, tip, heroDef().proj === 'red');
          else st.proj.push({ k: heroDef().proj || 'fire', x: k.x + tip.x, y: k.y + tip.y, tgt: null, tx: a.x, ty: a.y, campT: cp, dmg: kingDmg(), spd: 150, splash: 8, vx: 0, vy: -1, ...leafShot(k) });
          if (heroDef().proj === 'spirit') (st.castFx || (st.castFx = [])).push({ x: k.x + tip.x, y: k.y + tip.y, t: 0, max: 0.75, seed: Math.random() * 6 });
          AUDIO.play(heroDef().proj === 'leaf' ? 'arrow' : 'fire');
        }
      } else { const h = heroPos(k); if (Math.hypot(h.x - k.x, h.y - k.y) > 2) { moveKnight(k, h.x, h.y, k.spd * waterMul(k), dt); k.anim += dt * 6; } }
    }
  }
  // stavba tábora, ktorú hrdina môže búrať: najbližšia živá v dosahu R od miesta, ktoré bráni (stanovište či radnica)
  function heroCampTarget(k, R) {
    const h = heroPos(k);
    let best = null, bd = 1e9;
    for (const o of campLive()) { const d = Math.hypot(o.x - h.x, o.y - h.y); if (d <= R + 8 && d < bd) { bd = d; best = o; } }
    return best;
  }
  const heroFoeNear = aggro => st.enemies.some(e => !e.dead && !e.d.fly && heroReaches(e, aggro)); // nepriateľ, na ktorého by hrdina vyrazil
  // hrdina na blízko: najbližšia stavba tábora pri jeho mieste, ku ktorej vedie cesta (ako pre vojakov – hradby neprejde)
  function heroMeleeCampTarget(k, R) {
    const h = heroPos(k);
    let best = null, bd = 1e9;
    for (const o of campLive()) {
      if (Math.hypot(o.x - h.x, o.y - h.y) > R + 8) continue;
      const sp = campSpot(o, k);
      if (sp && sp.d < bd) { bd = sp.d; best = { o, sp }; }
    }
    return best;
  }
  // hrdina na blízko búra stavbu tábora: dôjde na voľné miesto vedľa nej a udiera (kým nemá nepriateľa)
  function heroStrikeCamp(k, t, dt) {
    const o = t.o;
    k.flash = Math.max(0, k.flash - dt); k.cd = Math.max(0, k.cd - dt); k.swing = Math.max(0, (k.swing || 0) - dt);
    k.tgt = null; k.aim = o; // natočí sa k stavbe
    const side = k.x < o.x ? -1 : 1, tx = t.sp.x, ty = t.sp.y;
    if (Math.hypot(tx - k.x, ty - k.y) > 2) { moveKnight(k, tx, ty, k.spd * waterMul(k), dt); k.anim += dt * 6; return; }
    if (k.cd > 0) return;
    k.cd = heroDef().cd * attrMul('aspd') * rageMul(k); k.swing = 0.3;
    strikeLater(k, heroLag(), () => {
      AUDIO.play('kingHit');
      hitCamp(o, kingDmg() * (st.cryT > 0 ? cryDmg() : 1) * (k.feastT > 0 ? 1.3 : 1));
      for (let q = 0; q < 4; q++) part(o.x + side * 4, o.y - 8, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.35, '#c6a272', 80);
    });
  }
  // nepriatelia, ku ktorým vojak nenašiel cestu: na pár sekúnd ich pri výbere cieľa vynechá
  const skipped = (u, e) => !!(u.skip && u.skip.has(e));
  function skipTick(u, dt) { if (u.skip) for (const [e, s] of u.skip) { if (e.dead || s - dt <= 0) u.skip.delete(e); else u.skip.set(e, s - dt); } }
  // časovanie úderu: zbraň sa najprv napriahne, poškodenie padne až so snímkou zásahu (nie na začiatku švihu), potom úder doznie na mieste
  const STRIKE = { wind: 0.22, windRider: 0.12, swing: 0.24, lag: 0.07 };
  // hrdina: počas švihu (0,3 s) prehrá snímky set.seq – zásah je druhá z troch (tretia zo štyroch u medvedieho vojvodu), u paladina hneď prvá
  const heroLag = () => { const set = hero8(heroDef().spr), n = set && set.seq ? set.seq.length : 0; return n === 2 ? 0.04 : n === 4 ? 0.17 : 0.13; };
  const strikeLater = (u, lag, fn) => (st.hits || (st.hits = [])).push({ u, t: lag, fn });
  const dropHits = u => { const n = (st.hits || []).length; if (n) st.hits = st.hits.filter(h => h.u !== u); return n && st.hits.length < n; };
  function updateHits(dt) {
    if (!st.hits || !st.hits.length) return;
    const due = [];
    for (const h of st.hits) if ((h.t -= dt) <= 1e-6) due.push(h);
    if (!due.length) return;
    st.hits = st.hits.filter(h => h.t > 1e-6);
    for (const h of due) if (!h.u.dead && !(h.u.stunT > 0)) h.fn();
  }
  // cieľ medzitým padol inému pod rukou: úder dostane najbližší, kto stojí hneď vedľa (inak ide do prázdna)
  const strikeFoe = (u, t, fly) => !t.dead ? t : nearestEnemyWhere(t.x, t.y, e => (fly || !e.d.fly) && !e.dug && Math.hypot(e.x - t.x, e.y - t.y) < 10 && !campWallBetween(u, e), false, !!fly);
  // rytier alebo kráľ: nájdi nepriateľa v okruhu domova, bojuj, inak sa vráť
  function updateFighter(u, dt, homeX, homeY, aggro, dmg, cleave, mover) {
    const go = mover || moveTo;
    u.flash = Math.max(0, u.flash - dt);
    u.cd = Math.max(0, u.cd - dt);
    const far = e => u.isKing ? !heroReaches(e, aggro + 16) : Math.hypot(e.x - homeX, e.y - homeY) > aggro + 16;
    skipTick(u, dt);
    if (u.tgt && (u.tgt.dead || far(u.tgt) || skipped(u, u.tgt))) u.tgt = null;
    // jazdec si vyberá strelcov, šamanov a podkopníkov; ostatní najbližšieho
    if (!u.tgt && u.ktype === 'rider') u.tgt = priorityEnemy(homeX, homeY, aggro, e => (RIDER_PRIO(e) || (u.gun && e.d.fly)) && !skipped(u, e), u.gun); // puškár ide prednostne aj po letcoch – na tých pechota nedosiahne
    if (u.ktype === 'spear' && !isBerserk(u) && !(u.tgt && (u.tgt.d.cav || (!u.isKing && atHall(u.tgt))))) { const c = priorityEnemy(u.x, u.y, 90, e => e.d.cav); if (c) u.tgt = c; } // kopijník vyráža proti jazde
    // hrdina nevyráža po nepriateľovi, ktorého aj tak zničia iní skôr, než k nemu dôjde (inak by len poskakoval tam a späť)
    if (!u.tgt) u.tgt = u.isKing ? nearestEnemyWhere(u.x, u.y, e => heroReaches(e, aggro) && !doomed(e, heroEta(u, e, 8)), true) : nearestEnemy(homeX, homeY, aggro, true, e => !skipped(u, e), u.gun);
    const t = u.tgt;
    const cry = st.cryT > 0 ? 1 : 0, spd = (u.spd || 26) * (1 + (CRY_SPD - 1) * cry) * waterMul(u);
    if (cry) dmg *= cryDmg();
    if (u.auraT > 0) { u.auraT -= dt; dmg *= TOTEM.dmg; } // aura šamanovho totemu
    if (t) {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      const spear = u.ktype === 'spear' && !isBerserk(u), brute = isBrute(u), rider = u.ktype === 'rider' && !u.gun, reach = u.gun ? GUN.reach : brute ? BRUTE_REACH : spear ? SPEAR_REACH : rider ? 11 : 8, off = brute ? 7 : spear ? 12 : rider ? 7 : 5; // kopijník bodá spoza rytiera, surovec bije kyjom zblízka, kôň (vlk) je dlhší a širší
      // strana útoku sa zvolí raz pri novom cieli – pri odtláčaní susedov by sa inak prehadzovala a kone by poskakovali
      if (u.atkT !== t) { u.atkT = t; u.atkSide = u.x < t.x ? -1 : 1; u.inReach = false; u.bestD = d; u.noProg = 0; }
      // tesne pri cieli, no tlačenica či hradba ho ďalej nepustí (pol sekundy sa nepriblížil): udrie odtiaľ, kde stojí
      if (d < u.bestD - 0.5) { u.bestD = d; u.noProg = 0; } else u.noProg += dt;
      const inReach = (d <= reach + (u.inReach ? 4 : 0) || (d <= reach + 3 && u.noProg > 0.5)) && (u.gun || !campWallBetween(u, t)); // puškár strieľa aj ponad hradbu tábora // kto už bojuje, toho drobné odtlačenie nevytrhne z boja; cez hradbu tábora nie
      u.inReach = inReach;
      // viacerí na jedného: obstúpia ho z bokov a mierne nad/pod sebou, nestoja v jednom bode
      if (!inReach && u.swing > 0) { } // rozbehnutý úder dokončí na mieste – počas švihu sa nepohne (inak by sa so sekerou šmýkal)
      else if (!inReach) {
        let ax = t.x + u.atkSide * off;
        let ay = t.y + 1 + (u.isKing ? 0 : ((u.slot || 0) % 3 - 1) * (rider ? 5 : 4));
        if (u.gun) { ax = t.x; ay = t.y; } // puškár ide rovno k cieľu, zastane na dostrel
        if (go === moveKnight && !u.climb) { // bod vedľa nepriateľa padol do hradby (nepriateľ za ňou): druhá strana, inak priamo k nemu – cez bránu
          const okAt = x => { const q = tileAt(x, ay); return knightPass(q.c, q.r); };
          if (!okAt(ax)) { if (okAt(t.x - (ax - t.x))) ax = t.x - (ax - t.x); else { ax = t.x; ay = t.y; } }
        }
        go(u, ax, ay, spd, dt); u.run = (u.run || 0) + spd * dt;
        if (go === moveKnight && !u.next && !u.isKing && !u.climb) { // k nepriateľovi niet cesty (napr. strelec na hradbe tábora): na chvíľu ho vynechá, inak by stál pod hradbou
          const a = tileAt(u.x, u.y), b = tileAt(ax, ay);
          if (a.c !== b.c || a.r !== b.r) { (u.skip || (u.skip = new Map())).set(t, 3); u.tgt = null; }
        }
      }
      else {
        if (u.gun) { // výstrel z pušky: guľka letí k cieľu (zásah ako od strelca)
          if (u.cd <= 0) {
            u.cd = GUN.cd * rageMul(u); u.swing = GUN.swing; u.run = 0;
            st.proj.push({ k: 'bullet', x: u.x, y: u.y - 12, tgt: t, tx: t.x, ty: t.y - t.h * 0.5, dmg, spd: 380, splash: 0, vx: 0, vy: -1 });
            muzzleSmoke(u, st.proj[st.proj.length - 1]); AUDIO.play('bullet');
          }
          u.swing = Math.max(0, (u.swing || 0) - dt);
          return;
        }
        if (!t.foe) t.foe = u;
        if (u.windFor !== t) { u.windFor = t; const w = Math.max(0, (rider ? STRIKE.windRider : STRIKE.wind) - u.cd); u.cd += w; u.owe = w; } // k novému cieľu sa najprv napriahne – neudrie hneď pri dotyku; o ten čas príde ďalší úder skôr (u.owe), sila ostane rovnaká
        if (u.cd <= 0) {
          u.cd = (u.isKing ? heroDef().cd * attrMul('aspd') : brute ? BRUTE_CD : isBerserk(u) ? 0.8 * furyMul(u) : 0.8) * rageMul(u); u.cd -= u.owe || 0; u.owe = 0; u.swing = u.isKing ? 0.3 : STRIKE.swing; // kráľov úder má dlhší švih (3 snímky)
          const charge = u.ktype === 'rider' && (u.run || 0) >= CHARGE_RUN; u.run = 0;
          if (isGlaive(u)) { u.sweepAt = performance.now(); u.sweepA = Math.atan2(t.y - u.y, t.x - u.x); }
          const aimed = t;
          strikeLater(u, u.isKing ? heroLag() : STRIKE.lag, () => {
          const t = strikeFoe(u, aimed); if (!t) { u.cd = Math.min(u.cd, STRIKE.wind); return; } // sek do prázdna: skoro udrie znova
          AUDIO.play(u.isKing ? 'kingHit' : brute ? 'thud' : 'clang');
          let mul = 1;
          if (brute) { // úder kyjom: silný, omráči (bossa a obra len krátko), zviri prach
            mul *= BRUTE_MUL;
            t.stunT = Math.max(t.stunT || 0, t.d.boss || t.d.giant ? BRUTE_STUN * 0.35 : BRUTE_STUN);
            st.shake = Math.max(st.shake, 0.05);
            for (let k = 0; k < 7; k++) part(t.x + (Math.random() - 0.5) * 8, t.y - 1, (Math.random() - 0.5) * 30, -Math.random() * 16, 0.4, k % 2 ? '#a88a5a' : '#c6a272', 80);
          }
          if (spear && t.d.cav) mul *= isGlaive(u) ? GLAIVE.cav : SPEAR_VS_CAV;                                   // kopija proti jazde
          if (charge) {                      // úder po rozbehu
            mul *= RIDER_CHARGE;
            if (isUndead() && !isAssault()) { // desivý nápor: kostený jazdec vrazí do hordy – nepriatelia okolo na chvíľu utečú (slabšia vlna ako zvonica)
              (st.bells || (st.bells = [])).push({ x: t.x, y: t.y, R: DREAD_RUSH.r, at: performance.now(), dmg: 0, fear: DREAD_RUSH.fear, hold: DREAD_RUSH.hold, hit: new Set() });
              for (let k = 0; k < 6; k++) part(t.x, t.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.35, k % 2 ? '#35ddda' : '#c8fffa', 60);
            } else if (isElf()) stagHit(u, t);
            else if (isNordic()) ramHit(t);
            else for (let k = 0; k < 6; k++) part(t.x, t.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.35, k % 2 ? '#f8d048' : '#ffffff', 60);
          }
          if (u.feastT > 0) { // vojvodova hostina: silnejší úder a vojvoda sa lieči z rany
            mul *= 1.3; u.hp = Math.min(kingMax(), u.hp + dmg * mul * (0.5 + 0.25 * spT('feast')));
            for (let k = 0; k < 5; k++) part(t.x, t.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 25, 0.4, k % 2 ? '#c81818' : '#ff6a50', 80);
          }
          if (u.isKing && heroDef().quake) { // golem: päste dopadnú o zem (3. snímka útoku) – tlaková vlna zasiahne skupinu okolo miesta úderu
            const dx = t.x - u.x, dy = t.y - u.y, dd = Math.hypot(dx, dy) || 1, f = Math.min(dd, 6) / dd;
            st.quakes.push({ leaf: heroDef().leaf, x: u.x + dx * f, y: u.y + dy * f + 1, R: 15, delay: 0, age: 0, max: 0.42, dmg: dmg * mul, push: 4, tgt: t, seed: Math.random() * 6 });
          }
          else if (isGlaive(u)) { // sek glejou: cieľ naplno, ostatní pred ním na dosah 60 %
            const dx = t.x - u.x, dy = t.y - u.y;
            damage(t, dmg * mul);
            for (const e of st.enemies) if (e !== t && !e.dead && !e.d.fly && !e.dug && Math.hypot(e.x - u.x, e.y - u.y) < GLAIVE.reach && (e.x - u.x) * dx + (e.y - u.y) * dy > 0 && !campWallBetween(u, e)) damage(e, dmg * GLAIVE.side * (e.d.cav ? GLAIVE.cav : 1));
          }
          else if (cleave) { for (const e of st.enemies) if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) < 10) damage(e, dmg * mul); }
          else damage(t, dmg * mul);
          if (u.isKing && u.moonT > 0) { // mesačná čepeľ: s úderom vyletí kosák svetla smerom k cieľu
            const dx = t.x - u.x, dy = t.y - u.y, dd = Math.hypot(dx, dy) || 1;
            st.moons.push({ x: u.x + dx / dd * 6, y: u.y - 7 + dy / dd * 6, ux: dx / dd, uy: dy / dd, left: SPELLS.moon.reach, dmg: dmg * mul * (0.6 + 0.15 * spT('moon')), hit: new Set() });
            AUDIO.play('arrow');
          }
          if (t.dead) u.cd = Math.max(0, u.cd - (u.isKing ? heroLag() : STRIKE.lag)); // čas do dopadu úderu sa mu vráti pri ďalšom cieli
          });
        }
      }
    } else if (!(u.swing > 0)) { go(u, homeX, homeY, spd * 0.85, dt); u.run = (u.run || 0) + spd * dt * 0.85; }
    u.swing = Math.max(0, (u.swing || 0) - dt);
  }

  // vojenská budova vyšle na začiatku vlny celý oddiel (toľko vojakov, aká je jej úroveň; b.squadUp nastaví startWave) – vojaci
  // vychádzajú jeden po druhom (SQUAD_GAP), aby sa netlačili pred budovou; padlého vojaka nahradí jednotlivo po krátkom nábore
  // (asi 45 % pôvodného času oddielu). Vráti, koľko vojakov má vyjsť.
  const SQUAD_GAP = 0.5;
  function squadDue(b, dt, every, cap) {
    if (b.squadUp) { b.squadUp = false; b.refT = 0; b.outQ = cap; b.outT = 0; }
    if (b.outQ > 0) { // oddiel práve vychádza
      b.outT -= dt;
      if (b.outT > 0) return 0;
      const dx = bCenter(b).x + 1, dy = tileY(b.r) + T + 1; // pred dverami ešte niekto stojí – počká (najviac 1,5 s), nech sa netlačia
      if (st.soldiers.some(s => !s.dead && !s.siege && !s.fly && Math.abs(s.x - dx) < 7 && Math.abs(s.y - dy) < 7) && (b.waitT = (b.waitT || 0) + dt) < 1.5) return 0;
      b.waitT = 0;
      if (st.soldiers.filter(s => s.home === b && !s.extra && !s.dead).length >= cap) { b.outQ = 0; return 0; }
      b.outQ--; b.outT = SQUAD_GAP; b.refT = 0;
      return 1;
    }
    const alive = st.soldiers.filter(s => s.home === b && !s.extra && !s.dead).length;
    if (alive >= cap) { b.refT = 0; return 0; }
    b.refT = (b.refT || 0) + dt;
    if (b.refT < every * 0.45) return 0;
    b.refT = 0;
    return 1;
  }
  const squadDx = (i, n) => (i - (n - 1) / 2) * 5; // vojaci oddielu vyjdú vedľa seba
  function updateBarracks(b, dt) {
    const n = squadDue(b, dt, knightEvery(b), knightCap(b));
    for (let i = 0; i < n; i++) spawnKnight(b, false, n > 1 ? squadDx(i, n) : (Math.random() - 0.5) * 6);
  }
  // ľudské jednotky z budovy najvyššej úrovne majú zlaté brnenie (za orkov nie)
  const goldArmor = b => !isOrc() && b.lvl >= MAX_LVL;
  // orkovia z budovy najvyššej úrovne: namiesto zlatého brnenia krvavá zúrivosť – červená aura pod nohami a o 10 % viac sily
  // vojaci z budovy najvyššej úrovne (zlatí ľudia aj orkovia s krvavou zúrivosťou) majú o 10 % viac sily
  const bloodRage = b => isOrc() && b.lvl >= MAX_LVL, RAGE5_DMG = 1.1;
  const topMul = b => b.lvl >= MAX_LVL ? RAGE5_DMG : 1;
  function spawnKnight(b, extra, dx) {
    const c = bCenter(b);
    const ktype = unitOf(b) || 'knight', kt = b.kind === 'falconry' ? SPIDER_KT : Object.assign({}, KTYPES[ktype], dwarfKt(ktype)), khp = knightHp(b) * kt.hp * (!isElf() ? 1 : ktype === 'spear' ? GLAIVE.hp : 1); // elfský glejvár má menej zdravia, zato seká viacerých
    st.soldiers.push({ home: b, extra, gold: goldArmor(b), rage5: bloodRage(b), x: c.x + 1 + (dx || 0), y: tileY(b.r) + T + 1, hp: khp, max: khp, dmg: knightDmg(b) * kt.dmg * topMul(b), spd: kt.spd, spr: kt.spr, ktype, climb: b.kind === 'falconry', gun: isDesert() && ktype === 'rider', cd: 0, tgt: null, anim: 0, flash: 0, dead: false, slot: st.soldierN++ });
    for (let k = 0; k < 4; k++) part(c.x, tileY(b.r) + T, (Math.random() - 0.5) * 20, -Math.random() * 10, 0.3, '#c6a272', 40);
  }

  // duchová veža nemŕtvych: nestrieľa – okná zablysnú a v tej istej chvíli sa pod cieľom rozsvieti rovnaká žiara a ubudne mu život
  const DRAIN_DELAY = 0.05, DRAIN_GLOW = 0.75; // zásah v okamihu, keď okná vzplanú (žiara má vrchol prvých 0,15 s)
  function soulDrain(b) {
    const c = bCenter(b), rng = bRange(b);
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || e.y < G.gy0 + 4 || Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      const t = tileAt(e.x, e.y), v = st.dist[t.r * G.cols + t.c] || 0;
      if (v < bd) { bd = v; best = e; }
    }
    if (!best) return false;
    b.litAt = performance.now();
    (st.drains || (st.drains = [])).push({ tgt: best, t: DRAIN_DELAY, dmg: bDmg(b) });
    return true;
  }
  // zvonica smrti: zazvoní, len keď je niekto v dosahu; vlna sa rozbehne od veže a koho dobehne, ten cúvne a zastaví sa
  const STAG_HIT = { push: 14, stun: 0.6, r: 11 }; // elfský jazdec na jeleňovi: prvý bod kopijou po rozbehu odhodí cieľ aj toho, kto stojí tesne pri ňom
  function ramFx(t) { // náraz baranom: prach od zeme a svetlé iskry
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28; part(t.x, t.y - 2, Math.cos(a) * 34, Math.sin(a) * 16 - 6, 0.4, ['#ffffff', '#d8c4a4', '#a88a5a'][k % 3], 40); }
    st.shake = Math.max(st.shake, 0.08); AUDIO.play('thud');
  }
  function ramHit(t) {
    for (const e of st.enemies) if (!e.dead && !e.d.fly && !e.dug && Math.hypot(e.x - t.x, e.y - t.y) <= GOAT_HIT.r) e.stunT = Math.max(e.stunT || 0, GOAT_HIT.stun * (bigFoe(e) ? 0.35 : 1)); // bossov a obrov len krátko
    ramFx(t);
  }
  function stagHit(u, t) {
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.dug || Math.hypot(e.x - t.x, e.y - t.y) > STAG_HIT.r) continue;
      if (bigFoe(e)) { e.chillT = Math.max(e.chillT || 0, 0.6); continue; } // bossov a obrov len spomalí
      const dx = e.x - u.x, dy = e.y - u.y, d = Math.hypot(dx, dy) || 1;
      e.kb = { vx: dx / d * STAG_HIT.push / 0.22, vy: dy / d * 0.7 * STAG_HIT.push / 0.22, t: 0.22 }; e.stunT = Math.max(e.stunT || 0, STAG_HIT.stun);
    }
    for (let k = 0; k < 10; k++) part(t.x, t.y - 5, (Math.random() - 0.5) * 46, -Math.random() * 28, 0.4, ['#ffffff', '#c8ccd0', '#a8ec8c'][k % 3], 60);
    st.shake = Math.max(st.shake, 0.05); AUDIO.play('thud');
  }
  const DREAD_RUSH = { r: 18, fear: 0.5, hold: 0.5 }; // desivý nápor kosteného jazdca: ~1 s úteku
  const BELL_WAVE = 0.55; // s, kým vlna dobehne na okraj dosahu
  function ringBell(b) {
    const c = bCenter(b), rng = bRange(b);
    if (!st.enemies.some(e => !e.dead && e.y >= G.gy0 + 4 && Math.hypot(e.x - c.x, (e.y - c.y) / 0.7) < rng)) return false;
    b.litAt = performance.now();
    const lv = b.lvl - 3, w = { x: c.x, y: c.y, R: rng, at: b.litAt, dmg: bDmg(b), fear: BELL_DEF.fear + 0.05 * lv, hold: BELL_DEF.hold + 0.15 * lv, hit: new Set() };
    (st.bells || (st.bells = [])).push(w);
    AUDIO.play('bell');
    return true;
  }
  function updateBells() {
    if (!st.bells || !st.bells.length) return;
    const now = performance.now();
    for (const w of st.bells) {
      const p = (now - w.at) / 1000, r = w.R * Math.min(1, p / BELL_WAVE);
      if (w.foe) { // nápor nakazeného kosteného jazdca: utečú vojaci hráča
        if (p <= BELL_WAVE + 0.05) for (const s of st.soldiers) if (!s.dead && !s.fly && !s.siege && !w.hit.has(s) && Math.hypot(s.x - w.x, (s.y - w.y) / 0.7) <= r) { w.hit.add(s); s.fear = { t: w.fear, hold: w.hold, fx: w.x, fy: w.y - 4 }; }
      } else if (p <= BELL_WAVE + 0.05) for (const e of st.enemies) {
        if (e.dead || w.hit.has(e) || e.y < G.gy0 + 4 || Math.hypot(e.x - w.x, (e.y - w.y) / 0.7) > r) continue;
        w.hit.add(e); damage(e, w.dmg);
        const big = e.d.boss || e.d.giant || e.d.guardian || e.d.colossus ? 0.35 : 1;
        e.fear = { t: w.fear * big, hold: w.hold * big, fx: w.x, fy: w.y };
      }
      w.done = p > BELL_WAVE + 0.45;
    }
    st.bells = st.bells.filter(w => !w.done);
  }
  // zamorená pôda: kruh v dosahu kostnice (polomer = dosah veže), kreslí sa vlastná pôda nemŕtvych; voda sa nezamorí a tvorí hranicu
  const ossuaryB = () => PLAY_RACE === 'undead' && !isAssault() ? st.blds.find(b => b.kind === 'ballista' && b.hp > 0) : null;
  const ossuaryOn = () => !!ossuaryB();
  const soilScs = {}; let deadM = null;
  function soilScene(ground = 'ash') { // terén tejto misie (rovnaké semienko, rieka aj cesta) s popolavou zemou Popolavého ostrova, bez ozdôb
    const m = st.mission, key = W + 'x' + FH + ':' + m + (st.endless ? ':e' : '');
    if (soilScs[ground] && soilScs[ground].key === key) return soilScs[ground].sc;
    let soilSc;
    const { fh, g2 } = fieldGeom(m, st.endless), terr = { ground, road: 'none', deco: 'none' };
    if (st.endless) soilSc = buildScene(W, fh, g2, 977, ENDLESS_THEME, [], 'none', terr, true);
    else { const ml = landOfMission(m), ti = ml.home ? HOME_THEMES[m - ml.first] : missionDef(m).theme, sd = ml.home ? m - ml.first + 1 : m; soilSc = buildScene(W, fh, g2, 7 + sd * 13, ti, campClearRects(castleLay(m), g2), 'none', terr, true); }
    soilScs[ground] = { key, sc: soilSc }; return soilSc;
  }
  function deadMask() { // maska v jemnej mriežke (2 px na bod): 1 = zamorené, 2 = okraj; obnoví sa len pri zmene kostnice či dosahu
    const b = ossuaryB(); if (!b) return null;
    const c = bCenter(b), R = bRange(b), key = [st.mission, b.c, b.r, Math.round(R), W, FH].join();
    if (deadM && deadM.key === key) return deadM;
    const { m, MW, MH, RR } = zoneMask(c, R);
    // obraz: pôda nemŕtvych všade v maske okrem cesty (tá ostane), na okraji tmavý lem, vnútri zriedka tyrkysovo presvitajúce pukliny (bez čiernych čiar)
    const sc = soilScene(), sR = sc.R || 1, sd = sc.bg.getContext('2d').getImageData(0, 0, sc.bg.width, sc.bg.height).data, sw = sc.bg.width;
    const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
    const x2 = cv.getContext('2d'), id = x2.createImageData(MW, MH), d = id.data, rd = scene.roadD;
    for (let py = 0; py < MH; py++) for (let px = 0; px < MW; px++) {
      const i = py * MW + px, v = m[i]; if (!v) continue;
      const gx = px / RR, gy = py / RR;
      if (rd && rd(gx, gy) < 0.5 && v === 1) continue; // cesta ostáva
      const o = i * 4;
      if (v === 2) { d[o] = 0x16; d[o + 1] = 0x14; d[o + 2] = 0x14; d[o + 3] = 255; continue; }
      const si = ((Math.floor(gy * sR)) * sw + Math.floor(gx * sR)) * 4;
      d[o] = sd[si]; d[o + 1] = sd[si + 1]; d[o + 2] = sd[si + 2]; d[o + 3] = 255;
    }
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < Math.round(R * R / 60); k++) { // pukliny (kreslí sa len ich tyrkysový svit)
      let px = Math.floor(c.x * RR + (rnd() - 0.5) * R * 2 * RR), py = Math.floor(c.y * RR + (rnd() - 0.5) * R * 2 * RR), dir = Math.floor(rnd() * 4);
      const len = 6 + Math.floor(rnd() * 12), glow = rnd() < 0.45;
      for (let s2 = 0; s2 < len; s2++) {
        if (px < 0 || py < 0 || px >= MW || py >= MH || m[py * MW + px] !== 1 || (rd && rd(px / RR, py / RR) < 1)) break;
        const o = (py * MW + px) * 4, mid = glow && s2 > 1 && s2 < len - 2;
        if (mid) { const cc = s2 % 3 ? [0x1e, 0x8a, 0x88] : [0x35, 0xdd, 0xda]; d[o] = cc[0]; d[o + 1] = cc[1]; d[o + 2] = cc[2]; } // len tyrkysovo presvitajúce kúsky, bez čiernych čiar
        if (rnd() < 0.35) dir = (dir + (rnd() < 0.5 ? 1 : 3)) % 4;
        px += [1, 0, -1, 0][dir]; py += [0, 1, 0, -1][dir];
      }
    }
    x2.putImageData(id, 0, 0);
    deadM = { key, m, MW, MH, cv };
    return deadM;
  }
  let blkM = null;
  function waterBlk() { // políčka vody (aj s mostmi) – pre scénu sa počítajú raz
    const wat = scene && scene.water; if (blkM && blkM.sc === scene && blkM.n === W * FH) return blkM.blk;
    const blk = new Uint8Array(W * FH); // voda a to, čo ju premosťuje (most, brod): v tom istom riadku je voda vľavo aj vpravo do 24 bodov (most má ~15)
    if (wat) for (let y = 0; y < FH; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (wat[i]) { blk[i] = 1; continue; }
      let l = false, r = false;
      for (let k = 1; k <= 24 && !(l && r); k++) { if (!l && x - k >= 0 && wat[i - k]) l = true; if (!r && x + k < W && wat[i + k]) r = true; }
      if (l && r) blk[i] = 1;
    }
    blkM = { sc: scene, n: W * FH, blk }; return blk;
  }
  function zoneMask(c, R, cut) { // kruh so zvlneným okrajom okolo bodu c, ohraničený vodou (kostnica nemŕtvych, veža jari elfov); cut = len výrez okolo kruhu (kvet druidky), OX, OY = jeho roh v jemnej mriežke
    const RR = 2, OX = cut ? Math.max(0, Math.floor((c.x - R - 5) * RR)) : 0, OY = cut ? Math.max(0, Math.floor((c.y - R - 5) * RR)) : 0;
    const MW = (cut ? Math.min(W * RR, Math.ceil((c.x + R + 5) * RR)) : W * RR) - OX, MH = (cut ? Math.min(FH * RR, Math.ceil((c.y + R + 5) * RR)) : FH * RR) - OY;
    if (MW <= 0 || MH <= 0) return null;
    const m = new Uint8Array(MW * MH), blk = waterBlk();
    const isW = (px, py) => !!blk[((py + OY) >> 1) * W + ((px + OX) >> 1)];
    const inR = (px, py) => { const x = (px + OX) / RR, y = (py + OY) / RR; return Math.hypot(x - c.x, y - c.y) <= R + (vnoise(x * 0.09, y * 0.09, 41) - 0.5) * 7; }; // zvlnený okraj kruhu
    const st0 = [Math.max(0, Math.min(MW - 1, Math.round(c.x * RR) - OX)), Math.max(0, Math.min(MH - 1, Math.round((c.y + 4) * RR) - OY))];
    const q = [st0[1] * MW + st0[0]]; if (!isW(st0[0], st0[1])) m[q[0]] = 1; else q.length = 0;
    while (q.length) { // vyplnenie od kostnice: cez vodu sa nedostane (druhý breh rieky ostane čistý)
      const i = q.pop(), px = i % MW, py = (i / MW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const j = ny * MW + nx; if (m[j] || isW(nx, ny) || !inR(nx, ny)) continue;
        m[j] = 1; q.push(j);
      }
    }
    for (let py = 0; py < MH; py++) for (let px = 0; px < MW; px++) { const i = py * MW + px; if (m[i] !== 1) continue; // okraj: pri zdravej zemi (nie pri vode)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = px + dx, ny = py + dy; if (nx >= 0 && ny >= 0 && nx < MW && ny < MH && !m[ny * MW + nx] && !isW(nx, ny)) { m[i] = 2; break; } } }
    return { m, MW, MH, RR, OX, OY };
  }
  // ---- veža jari elfov: kvitnúca zem, liečenie a tlaková vlna ----
  const SPRING_GROW = 2.6, SPRING_WILT = 3, SPRING_WAVE = 0.75;
  let springM = null, springShow = null; // springShow = čo je práve na zemi: { dm, b, at } a po páde veže { dm, gone }
  const springB = () => isElf() && !isAssault() ? st.blds.find(b => isSpring(b) && b.hp > 0) : null;
  function springMask() {
    const b = springB(); if (!b) return null;
    const c = bCenter(b), R = bRange(b), key = [st.mission, st.endless ? 1 : 0, b.c, b.r, Math.round(R), W, FH].join();
    if (springM && springM.key === key) return springM;
    return springM = Object.assign({ key, mission: st.mission }, elfLand(c, R));
  }
  let grassM = null;
  function grassPx() { // pixely jarnej trávy tejto misie (číta sa raz)
    const sc = soilScene('grass'); if (grassM && grassM.sc === sc) return grassM;
    return grassM = { sc, sR: sc.R || 1, sw: sc.bg.width, sh: sc.bg.height, sd: sc.bg.getContext('2d').getImageData(0, 0, sc.bg.width, sc.bg.height).data };
  }
  function elfLand(c, R, cut, seed = 29) { // elfská zem: svieža tráva s kvietkami v kruhu okolo bodu c (veža jari, s cut kvet druidky)
    const zm = zoneMask(c, R, cut); if (!zm) return null;
    const { m, MW, MH, RR, OX, OY } = zm, { sR, sd, sw } = grassPx();
    const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
    const x2 = cv.getContext('2d'), id = x2.createImageData(MW, MH), d = id.data, rd = scene.roadD, road = (px, py, k) => rd && rd((px + OX) / RR, (py + OY) / RR) < k;
    const put = (px, py, c3) => { if (px < 0 || py < 0 || px >= MW || py >= MH || m[py * MW + px] !== 1 || road(px, py, 0.5)) return; const o = (py * MW + px) * 4; d[o] = c3[0]; d[o + 1] = c3[1]; d[o + 2] = c3[2]; d[o + 3] = 255; };
    for (let py = 0; py < MH; py++) for (let px = 0; px < MW; px++) { // svieža jarná tráva; cesta ostáva
      const v = m[py * MW + px]; if (!v || road(px, py, 0.5)) continue;
      const o = (py * MW + px) * 4, gx = (px + OX) / RR, gy = (py + OY) / RR, si = (Math.floor(gy * sR) * sw + Math.floor(gx * sR)) * 4, rim = R + (vnoise(gx * 0.09, gy * 0.09, 41) - 0.5) * 7 - Math.hypot(gx - c.x, gy - c.y); // vzdialenosť od okraja kruhu
      if (rim < 7 && BAYER4[(py & 3) * 4 + (px & 3)] >= rim / 7) continue; // okraj sa rozptýli do okolitej zeme
      d[o] = Math.min(255, sd[si] * 1.05 + 8); d[o + 1] = Math.min(255, sd[si + 1] * 1.02 + 8); d[o + 2] = Math.min(255, sd[si + 2] * 0.95 + 2); d[o + 3] = 255;
    }
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const PET = [[255, 255, 255], [252, 200, 222], [238, 140, 186], [248, 224, 112], [196, 168, 240]], MID = [240, 200, 72], STEM = [46, 106, 44], LEAF = [150, 214, 104];
    for (let k = 0; k < Math.round(R * R / 9); k++) { // steblá trávy a drobné kvietky, občas v trsoch
      const a = rnd() * 6.283, q = Math.sqrt(rnd()) * R, px = Math.round((c.x + Math.cos(a) * q) * RR) - OX, py = Math.round((c.y + Math.sin(a) * q) * RR) - OY, kind = rnd();
      if (kind < 0.5) { put(px, py, LEAF); put(px, py + 1, STEM); if (kind < 0.2) put(px + 1, py + 1, LEAF); continue; }
      const n = kind > 0.92 ? 4 : 1, col = PET[Math.floor(rnd() * PET.length)];
      for (let f = 0; f < n; f++) {
        const fx = px + (f ? Math.round((rnd() - 0.5) * 12) : 0), fy = py + (f ? Math.round((rnd() - 0.5) * 8) : 0);
        put(fx, fy + 2, STEM); put(fx - 1, fy, col); put(fx + 1, fy, col); put(fx, fy - 1, col); put(fx, fy + 1, col); put(fx, fy, col === PET[3] ? [200, 140, 40] : MID);
      }
    }
    x2.putImageData(id, 0, 0);
    return { m, MW, MH, cv, x: c.x, y: c.y, R, OX, OY };
  }
  const onSpringGround = (x, y) => { const dm = springMask(); if (!dm) return false; const px = Math.round(x * 2), py = Math.round(y * 2); return px >= 0 && py >= 0 && px < dm.MW && py < dm.MH && !!dm.m[py * dm.MW + px]; };
  function drawSpringGround() { // po postavení sa zeleň rozleje od veže, po jej páde sa stiahne a zvädne
    const now = performance.now(), dm = springMask();
    if (dm) { if (!springShow || springShow.dm !== dm) springShow = { dm, at: now }; }
    else if (springShow && springShow.dm.mission !== st.mission) springShow = null;
    else if (springShow && !springShow.gone) springShow.gone = now;
    const s = springShow; if (!s) return;
    const p = s.gone ? 1 - (now - s.gone) / 1000 / SPRING_WILT : (now - s.at) / 1000 / SPRING_GROW;
    if (p <= 0 && s.gone) { springShow = null; return; }
    if (p >= 1) { g.drawImage(s.dm.cv, 0, 0, W, FH); return; }
    const R = (s.dm.R + 5) * (s.gone ? Math.sqrt(p) : 1 - (1 - p) * (1 - p)), { x, y } = s.dm;
    g.save(); g.beginPath(); // kruh po jemných riadkoch (bez vyhladenej hrany)
    for (let q = -R; q < R; q += 0.5) { const w = h2(Math.sqrt(R * R - q * q)); g.rect(h2(x) - w, h2(y + q), w * 2, 0.5); }
    g.clip(); if (s.gone) g.globalAlpha *= Math.min(1, p * 2); g.drawImage(s.dm.cv, 0, 0, W, FH); g.restore();
  }
  function springHeal(b) {
    const now = performance.now(), fx = st.healFx || (st.healFx = []); let any = false;
    for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
      const max = o.isKing ? kingMax() : o.max;
      if (o.dead || o.siege || !(o.hp < max) || !onSpringGround(o.x, o.y)) continue;
      any = true; o.hp = Math.min(max, o.hp + max * (o.isKing ? SPRING_DEF.king : SPRING_DEF.heal));
      if (!(o.ankhFxAt > now - 2600)) { o.ankhFxAt = now; fx.push({ u: o, t: 0, max: 0.8, big: !!o.isKing }); } // stĺp svetla s krížikmi ako od kňaza
      for (let q = 0; q < 2; q++) part(o.x + (Math.random() - 0.5) * 8, o.y - Math.random() * 6, (Math.random() - 0.5) * 6, -9 - Math.random() * 6, 0.7, ['#a8ec8c', '#fcc8de', '#ffffff'][Math.floor(Math.random() * 3)], 0);
    }
    if (any) b.litAt = now; // srdce v kmeni zapulzuje
  }
  function springBurst(b) { // veža padla: vlna sa rozbehne do celého dosahu
    const c = bCenter(b);
    (st.springWaves || (st.springWaves = [])).push({ x: c.x, y: c.y, R: bRange(b), t: 0, hit: new Set() });
    AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.5);
    for (let k = 0; k < 50; k++) { const a = Math.random() * 6.28, v = 30 + Math.random() * 110; part(c.x, c.y - 12, Math.cos(a) * v, Math.sin(a) * v * 0.8 - 14, 0.6 + Math.random() * 0.5, ['#a8ec8c', '#5cc25a', '#fcc8de', '#ee8cba', '#ffffff', '#e0ffc0'][k % 6], 30); }
  }
  function updateSpringWaves(dt) {
    for (const w of st.springWaves || []) {
      w.t += dt; const r = w.R * Math.min(1, w.t / SPRING_WAVE);
      for (const e of st.enemies) {
        if (e.dead || w.hit.has(e) || e.entry) continue;
        const dx = e.x - w.x, dy = e.y - w.y, d = Math.hypot(dx, dy) || 1; if (d > r) continue;
        w.hit.add(e); damage(e, SPRING_DEF.wave * (e.pow || 1) * (e.pow || 1)); if (e.dead || e.d.egg) continue;
        if (!bigFoe(e)) { e.kb = { vx: dx / d * SPRING_DEF.push / 0.25, vy: dy / d * SPRING_DEF.push / 0.25, t: 0.25 }; e.stunT = Math.max(e.stunT || 0, 0.6); }
      }
    }
    if (st.springWaves) st.springWaves = st.springWaves.filter(w => w.t < SPRING_WAVE + 0.35);
  }
  function drawSpringWave(w) { // zelená vlna v jemnej mriežke: svetlé čelo, za ním slabnúci zelený pás s lupienkami
    const r = w.R * Math.min(1, w.t / SPRING_WAVE), fade = w.t < SPRING_WAVE ? 1 : Math.max(0, 1 - (w.t - SPRING_WAVE) / 0.35), ga = g.globalAlpha;
    for (const [back, th, col, a] of [[0, 9, '#5cc25a', 0.22], [0, 5, '#a8ec8c', 0.35], [0, 1.5, '#e8ffd8', 0.9]]) {
      const ro = r - back, ri = Math.max(0, ro - th); g.globalAlpha = ga * a * fade; g.fillStyle = col;
      for (let q = -ro; q < ro; q += 0.5) {
        const o = h2(Math.sqrt(ro * ro - q * q)), i = Math.abs(q) < ri ? h2(Math.sqrt(ri * ri - q * q)) : 0, y = h2(w.y + q), x = h2(w.x);
        if (i > 0) { g.fillRect(x - o, y, o - i, 0.5); g.fillRect(x + i, y, o - i, 0.5); } else g.fillRect(x - o, y, o * 2, 0.5);
      }
    }
    g.globalAlpha = ga * fade;
    for (let q = 0; q < 26; q++) { const a = q * 2.39996, rr = r - 2 - (q % 4) * 2.5; if (rr < 2) continue; const x = w.x + Math.cos(a) * rr, y = w.y + Math.sin(a) * rr; fpx(x, y, ['#fcc8de', '#ffffff', '#f8e070'][q % 3], 1, 0.5); fpx(x + 0.5, y - 0.5, '#ee8cba'); }
    g.globalAlpha = ga;
  }
  const onDeadGround = (x, y) => { const dm = deadMask(); if (!dm) return false; const px = Math.round(x * 2), py = Math.round(y * 2); return px >= 0 && py >= 0 && px < dm.MW && py < dm.MH && !!dm.m[py * dm.MW + px]; };
  function raiseSkeleton(e) {
    if (e.d.fly || e.d.egg || e.d.bomb || e.d.ram || !ossuaryOn() || !onDeadGround(e.x, e.y)) return;
    if (st.soldiers.filter(s => s.skel && !s.dead).length >= OSSUARY.max) return;
    const hp = OSSUARY.hp * (1 + 0.04 * perk('drill'));
    st.soldiers.push({ skel: true, grave: true, riseT: OSSUARY.rise, x: e.x, y: e.y, hp, max: hp, dmg: OSSUARY.dmg, spd: OSSUARY.spd, cd: 0.6, tgt: null, anim: 0, flash: 0, swing: 0, dead: false, slot: st.soldierN++ });
    for (let k = 0; k < 10; k++) part(e.x + (Math.random() - 0.5) * 8, e.y - Math.random() * 2, (Math.random() - 0.5) * 10, -6 - Math.random() * 14, 0.6, k % 2 ? '#6aff5a' : '#c8ffb0', -8); // oživovanie je zelené
  }
  function skelCrumble(s) { // kostlivec sa rozpadne na kosti a tyrkysové iskry
    for (let k = 0; k < 10; k++) part(s.x + (Math.random() - 0.5) * 6, s.y - Math.random() * 8, (Math.random() - 0.5) * 30, -Math.random() * 24, 0.5, ['#d8ccb0', '#a8a08c', '#35ddda'][k % 3], 100);
  }
  // kliatba hrobu v jemnej grafike: na zemi sa rozsvieti kruh s runovými zárezmi (rozšíri sa a vybledne), nad prekliatym sa vznáša tyrkysový znak
  const CURSE_FX = 0.9;
  function drawCurseCircle(c, now) {
    const p = (now - c.at) / 1000; if (p > CURSE_FX) return;
    const grow = Math.min(1, p / 0.25), a = p < 0.5 ? 1 : 1 - (p - 0.5) / (CURSE_FX - 0.5), rx = c.R * (0.6 + 0.4 * grow), ry = rx * 0.7;
    const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
    const n = Math.max(48, Math.round(rx * 12));
    for (let k = 0; k < n; k++) {
      const t = k / n * Math.PI * 2, x = c.x + Math.cos(t) * rx, y = c.y + Math.sin(t) * ry;
      g.globalAlpha = 0.8 * a; g.fillStyle = '#dcb8ff'; fineRect(x - 0.25, y - 0.25, 0.5, 0.5);
      g.globalAlpha = 0.4 * a; g.fillStyle = '#a860e8'; fineRect(c.x + Math.cos(t) * (rx - 2) - 0.25, c.y + Math.sin(t) * (ry - 1.4) - 0.25, 0.5, 0.5); // vnútorný kruh
    }
    for (let k = 0; k < 8; k++) { // runové zárezy medzi kruhmi, pomaly sa otáčajú
      const t = k / 8 * Math.PI * 2 + p * 0.8, cx = c.x + Math.cos(t) * (rx - 1), cy = c.y + Math.sin(t) * (ry - 0.7);
      g.globalAlpha = 0.9 * a; g.fillStyle = k % 2 ? '#a860e8' : '#dcb8ff';
      fineRect(cx - 0.25, cy - 0.75, 0.5, 1.5); fineRect(cx - 0.75, cy - 0.25 + (k % 2 ? 0.5 : -0.5), 1.5, 0.5);
    }
    g.globalAlpha = 0.12 * a; g.fillStyle = '#a860e8'; // slabý svit vnútri
    for (let j = -ry; j <= ry; j += 0.5) { const w = rx * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2)); fineRect(c.x - w, c.y + j, w * 2, 0.5); }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  // duch padlého čierneho rytiera / kopijníka: 2 s čaká (z miesta pádu stúpajú iskry), vynorí sa, letí do najbližšieho
  // nepriateľa a pri zásahu sa rozplynie v tyrkysových iskrách; zraní ako dva údery rytiera
  const GHOST_WAIT = 2, GHOST_RISE = 0.3, GHOST_SPD = 115, GHOST_DMG = 2, GHOST_LIFE = 5;
  function updateGhosts(dt) {
    if (!st.ghosts || !st.ghosts.length) return;
    for (const h of st.ghosts) {
      if (h.launch > 0) h.t -= dt; // rozlet sa do života ducha nepočíta
      h.t += dt;
      if (h.t < GHOST_WAIT) { if (Math.random() < dt * 6) part(h.x + (Math.random() - 0.5) * 6, h.y - Math.random() * 2, (Math.random() - 0.5) * 4, -8 - Math.random() * 8, 0.6, h.foe ? (Math.random() < 0.7 ? '#e83838' : '#ffb0a0') : Math.random() < 0.7 ? '#35ddda' : '#aaffff', -4); continue; }
      if (h.t < GHOST_WAIT + GHOST_RISE) { h.y -= 20 * dt; continue; } // vynorí sa nad miesto pádu
      if (h.launch > 0) { h.launch -= dt; h.x += h.lvx * dt; h.y += h.lvy * dt; h.vx = h.lvx; h.trail.push({ x: h.x, y: h.y }); if (h.trail.length > 7) h.trail.shift(); continue; } // duch roja sa najprv rozletí od pána duchov
      if (!h.tgt || h.tgt.dead) { // najbližší nepriateľ (aj letiaci)
        let bd = 1e9; h.tgt = null;
        for (const e of h.foe ? st.soldiers.concat(st.king && !st.king.dead ? [st.king] : []) : st.enemies) { if (e.dead || (e.d && e.d.egg) || (h.foe && e.siege)) continue; const d = Math.hypot(e.x - h.x, e.y - h.y); if (d < bd) { bd = d; h.tgt = e; } }
      }
      const t = h.tgt;
      if (!t || h.t > GHOST_WAIT + GHOST_LIFE) { h.done = true; ghostBurst(h, 6); continue; } // nie je do koho vraziť – rozplynie sa
      const ty = t.y - (t.h || 10) * 0.5, dx = t.x - h.x, dy = ty - h.y, d = Math.hypot(dx, dy), stp = GHOST_SPD * dt;
      h.trail.push({ x: h.x, y: h.y }); if (h.trail.length > 7) h.trail.shift();
      if (d <= Math.max(stp, 3) && h.foe) { hitUnit(t, h.dmg); h.done = true; ghostBurst(h, 12); continue; }
      if (d <= Math.max(stp, 3)) { damage(t, h.dmg); if (h.splash) for (const o of st.enemies) if (o !== t && !o.dead && Math.hypot(o.x - t.x, o.y - t.y) < h.splash) damage(o, h.dmg * 0.5); h.done = true; ghostBurst(h, h.big ? 20 : 12); continue; }
      h.vx = dx / d; h.x += h.vx * stp; h.y += dy / d * stp;
    }
    st.ghosts = st.ghosts.filter(h => !h.done);
  }
  // pán duchov: lúč vysatia duše (zraňuje cieľ, hrad sa lieči o rovnako) a reťaze duší (dohasínajú s pripútaním)
  const heroTip = k => { const set = hero8(heroDef().spr); return set && k.face8 != null && set[k.face8].tip ? set[k.face8].tip : { x: 0, y: -14 }; };
  function updateSoul(dt) {
    const b = st.soulBeam;
    if (b) {
      const t = b.tgt, k = st.king;
      if (!kingUp() || !t || t.dead || !st.enemies.includes(t) || (b.t -= dt) <= 0) st.soulBeam = null;
      else {
        const d = Math.min(t.hp, b.dps * dt);
        damage(t, b.dps * dt); st.hallHp = Math.min(hallMax(), st.hallHp + d);
        k.face8 = dir8(t.x - k.x, t.y - k.y);
        if (Math.random() < dt * 30) { const tp = heroTip(k), f = Math.random(); part(t.x + (k.x + tp.x - t.x) * f, t.y - t.h * 0.5 + (k.y + tp.y - t.y + t.h * 0.5) * f, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 0.3, Math.random() < 0.5 ? '#aaffff' : '#35ddda', 0); }
      }
    }
  }
  function drawSoulBeam(b, now) { // vlniaci sa tyrkysový lúč v jemnej mriežke: z cieľa k pazúru, jasné jadro, slabší okraj
    const k = st.king, t = b.tgt; if (!k || !t || t.dead) return;
    const tp = heroTip(k), x0 = k.x + tp.x, y0 = k.y + tp.y, x1 = t.x, y1 = t.y - t.h * 0.5, L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    const fade = Math.min(1, b.t / 0.25, (b.max - b.t) / 0.15), op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
    const n = Math.ceil(L * 2);
    for (let i = 0; i <= n; i++) {
      const f = i / n, w = Math.sin(f * 14 - now / 60 + b.seed) * 1.2 * Math.sin(f * Math.PI), x = x0 + (x1 - x0) * f + nx * w, y = y0 + (y1 - y0) * f + ny * w;
      g.globalAlpha = 0.3 * fade; g.fillStyle = '#1e8a88'; fineRect(x - 0.75, y - 0.75, 1.5, 1.5);
      g.globalAlpha = 0.7 * fade; g.fillStyle = '#35ddda'; fineRect(x - 0.25, y - 0.5, 0.5, 1);
      if (i % 3 === 0) { g.globalAlpha = 0.9 * fade; g.fillStyle = '#c8fffa'; fineRect(x - 0.25, y - 0.25, 0.5, 0.5); }
    }
    const pu = 0.5 + 0.5 * Math.sin(now / 80); // žiara na cieli a pri pazúri
    for (const [x, y, r] of [[x1, y1, 3 + pu], [x0, y0, 2 + pu]]) { g.globalAlpha = 0.35 * fade; g.fillStyle = '#35ddda'; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  // čierny prápor: vojaci a hrdina v jeho okruhu dostávajú o 40 % menšie poškodenie
  const bannerMul = u => st.banners && st.banners.some(b => Math.hypot(u.x - b.x, (u.y - b.y) / 0.7) < b.R) ? 0.6 : 1;
  function drawBannerAura(b, now) { // tyrkysový kruh na zemi okolo práporu (pod postavami)
    const fade = Math.min(1, b.t / 0.4, (b.max - b.t) / 0.3), n = Math.max(48, Math.round(b.R * 10)), op = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < n; k++) { const a = k / n * 6.28; g.globalAlpha = (0.35 + 0.15 * Math.sin(now / 200 + k * 0.5)) * fade; g.fillStyle = k % 6 === 0 ? '#aaffff' : '#1e8a88'; fineRect(b.x + Math.cos(a) * b.R, b.y + Math.sin(a) * b.R * 0.7, 0.5, 0.5); }
    g.globalAlpha = 0.07 * fade; g.fillStyle = '#35ddda'; g.beginPath(); g.ellipse(b.x, b.y, b.R, b.R * 0.7, 0, 0, 6.29); g.fill();
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  function drawBanner(b, now) { // prápor v jemnej mriežke: tmavá žrď s bronzovým hrotom, fialová zástava so zubatým koncom a tyrkysovou runou, veje
    const x = h2(b.x), y = h2(b.y), up = Math.min(1, (b.max - b.t) / 0.2), H = 22 * up, fade = Math.min(1, b.t / 0.4);
    g.globalAlpha = fade;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - 2, y - 0.5, 4, 1);
    g.fillStyle = '#0e0e14'; g.fillRect(x - 0.5, y - H, 1.5, H); g.fillStyle = '#4a3220'; g.fillRect(x, y - H, 0.5, H); // žrď
    g.fillStyle = '#a87a3a'; g.fillRect(x - 0.5, y - H - 1.5, 1.5, 1.5); g.fillStyle = '#d8a050'; g.fillRect(x - 0.5, y - H - 2.5, 0.5, 1); // hrot
    if (up >= 1) for (let c = 0; c < 18; c++) { // zástava: stĺpce po pol bode, vlní sa
      const fx = x + 1 + c * 0.5, wv = Math.round(Math.sin(now / 160 - c * 0.45) * (c / 18) * 1.5 * 2) / 2, top = y - H + 1 + wv, len = 9 - (c > 13 ? ((c % 2) ? 2 : 0.5) : 0);
      g.fillStyle = '#0e0e14'; g.fillRect(fx, top - 0.5, 0.5, len + 1);
      g.fillStyle = c < 2 ? '#241a2e' : '#3a2a4c'; g.fillRect(fx, top, 0.5, len);
      g.fillStyle = '#54406e'; g.fillRect(fx, top, 0.5, 1);
      if (c >= 6 && c <= 10) { g.fillStyle = c === 8 ? '#aaffff' : '#35ddda'; g.fillRect(fx, top + (c === 8 ? 2 : 3.5), 0.5, c === 8 ? 5 : 1); } // runa
    }
    g.globalAlpha = 1;
  }
  function drawReapFx(f) { // žatva: široký tyrkysový oblúk kosy obehne dookola (biele čelo, hrubý žiariaci pás, slabnúci chvost) a po zemi sa rozbehne prstenec
    const p = f.t / f.max, head = Math.min(1, p / 0.45), fade = 1 - Math.max(0, p - 0.55) / 0.45, op = g.globalCompositeOperation;
    if (fade <= 0) return;
    g.globalCompositeOperation = 'lighter';
    const cy = f.y - 4, n = Math.round(f.R * 10);
    for (let i = 0; i <= n * head; i++) { // pás kosy: 3 body hrubý pri čele, zužuje sa k chvostu
      const tt = i / n, a = f.a0 + tt * 6.6, tr = head - tt, life = Math.max(0, 1 - tr * 1.3) * fade;
      if (life <= 0) continue;
      const w = 3.5 * Math.max(0.25, 1 - tr * 1.2);
      for (let d = 0; d <= w; d += 0.5) {
        const R = f.R * 0.95 - d, x = f.x + Math.cos(a) * R, y = cy + Math.sin(a) * R * 0.6;
        g.globalAlpha = life * (d < 0.6 ? 1 : 0.75 - d * 0.12);
        g.fillStyle = tr < 0.05 ? '#ffffff' : d < 0.6 ? (tr < 0.25 ? '#c8fffa' : '#7aeee8') : d < 2 ? '#35ddda' : '#1e8a88';
        fineRect(x - 0.25, y - 0.25, 0.5, 0.5);
      }
    }
    const rp = Math.min(1, p / 0.7), rr = f.R * (0.4 + 0.75 * rp), ra = (1 - rp) * 0.8 * fade; // prstenec po zemi
    if (ra > 0) for (let k = 0; k < 90; k++) { const a = k / 90 * 6.28; g.globalAlpha = ra * (k % 3 ? 0.6 : 1); g.fillStyle = k % 3 ? '#35ddda' : '#aaffff'; fineRect(f.x + Math.cos(a) * rr - 0.25, f.y + Math.sin(a) * rr * 0.6 - 0.25, 0.5, 0.5); }
    if (p < 0.25) { g.globalAlpha = (1 - p / 0.25) * 0.25; g.fillStyle = '#35ddda'; g.beginPath(); g.ellipse(f.x, f.y - 2, f.R, f.R * 0.6, 0, 0, 6.29); g.fill(); } // krátky záblesk celej plochy
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  function ghostBurst(h, n) { for (let k = 0; k < n; k++) part(h.x + (Math.random() - 0.5) * 3, h.y + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, 0.45, (h.foe ? ['#e83838', '#ffb0a0', '#8a1a1a'] : ['#35ddda', '#aaffff', '#1e8a88'])[k % 3], -10); }
  // duch v jemnej mriežke (0,5 bodu): tmavotyrkysový obrys, žiarivé telo, dve tmavé oči, chvost rozstrapkaný; za ním slabnúca stopa
  const GHOST_PX = ['...ooo...', '..olllo..', '.olcccco.', '.ocececo.', '.occccco.', 'occccccco', 'occccccco', '.occccco.', '.occcco..', '..occo...', '...oo....'];
  const GHOST_COL = { o: '#1e8a88', c: '#35ddda', l: '#aaffff', e: '#0e0e14' }, GHOST_RED = { o: '#8a1a1a', c: '#e83838', l: '#ffb0a0', e: '#0e0e14' }; // duch nakazených je červený
  function drawGhost(h, now) {
    if (h.t < GHOST_WAIT) return;
    const a = Math.min(1, (h.t - GHOST_WAIT) / GHOST_RISE), op = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter';
    h.trail.forEach((p, i) => { g.globalAlpha = 0.12 + 0.06 * i; g.fillStyle = h.foe ? '#e83838' : '#35ddda'; fineRect(p.x - 0.5, p.y - 2, 1, 1); });
    g.globalCompositeOperation = op;
    const fl = (h.vx || 0) < 0 ? -1 : 1, bob = Math.round(Math.sin(now / 120 + h.x) * 1) / 2, x0 = h.x - 2.25, y0 = h.y - 3.5 + bob;
    for (let r = 0; r < GHOST_PX.length; r++) for (let c = 0; c < 9; c++) {
      const ch = GHOST_PX[r][fl < 0 ? 8 - c : c]; if (ch === '.') continue;
      g.globalAlpha = a * (ch === 'o' ? 0.8 : ch === 'e' ? 1 : 0.85); g.fillStyle = (h.foe ? GHOST_RED : GHOST_COL)[ch];
      fineRect(x0 + c * 0.5 - (r > 7 ? fl * (r - 7) * 0.5 : 0), y0 + r * 0.5, 0.5, 0.5); // chvost vlaje dozadu
    }
    g.globalAlpha = 1;
  }
  function drawCurseMark(e, now) { // znak kliatby nad hlavou: kosoštvorec s runou, jemne pulzuje a vznáša sa; posledná sekunda bliká
    if (e.curseT <= 0 || e.dead) return;
    if (e.curseT < 1 && Math.floor(now / 120) % 2) return;
    const x = e.x, y = e.y - (e.h || 10) - 4 + Math.sin(now / 260 + e.x) * 0.5, pu = 0.75 + 0.25 * Math.sin(now / 180 + e.y);
    g.globalAlpha = 0.9; g.fillStyle = '#0e0e14';
    fineRect(x - 0.25, y - 2.25, 0.5, 0.5); fineRect(x - 1.25, y - 1.25, 0.5, 0.5); fineRect(x + 0.75, y - 1.25, 0.5, 0.5); fineRect(x - 2.25, y - 0.25, 0.5, 0.5); fineRect(x + 1.75, y - 0.25, 0.5, 0.5);
    fineRect(x - 1.25, y + 0.75, 0.5, 0.5); fineRect(x + 0.75, y + 0.75, 0.5, 0.5); fineRect(x - 0.25, y + 1.75, 0.5, 0.5); // tmavý obrys kosoštvorca
    const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
    g.globalAlpha = pu; g.fillStyle = '#a860e8';
    for (const [dx, dy] of [[-0.25, -1.75], [-0.75, -1.25], [0.25, -1.25], [-1.25, -0.75], [0.75, -0.75], [-1.75, -0.25], [1.25, -0.25], [-1.25, 0.25], [0.75, 0.25], [-0.75, 0.75], [0.25, 0.75], [-0.25, 1.25]]) fineRect(x + dx, y + dy, 0.5, 0.5); // kosoštvorec
    g.fillStyle = '#dcb8ff'; fineRect(x - 0.25, y - 1.25, 0.5, 2); fineRect(x - 0.75, y - 0.25, 1.5, 0.5); // runa (kríž) v strede
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  function drawDeadGround() {
    const dm = deadMask(); if (!dm) return;
    g.drawImage(dm.cv, 0, 0, W, FH); // jemná kresba: 2 px na bod
  }
  // kostlivec z PixelLabu (SPR.skel8); pri vstávaní sa vynára zo zeme (spodok orezaný, postava posunutá nadol), okolo nôh tyrkysové iskry
  // zelený hrob pod kostlivcom hrobovej stráže v jemnej grafike (pol bodu): tmavá jama, svietiaca elipsa s jasným okrajom,
  // nad ňou zvislé lúče svetla; rozžiari sa, keď kostlivec začne vyliezať, a po vylezení dozneje
  const GRAVE_FADE = 0.5;
  function drawGraveGlow(s, rise, time) {
    const a = rise < 1 ? Math.min(1, rise * 4 + 0.25) : 1 - s.graveT / GRAVE_FADE; if (a <= 0) return;
    const x = s.x, y = s.y, rx = 4.5, ry = 2, op = g.globalCompositeOperation;
    g.globalAlpha = 0.55 * a; g.fillStyle = '#14301a';
    for (let j = -ry * 2 + 1; j < ry * 2; j++) { const dy = j / 2, w = Math.round(rx * 0.7 * 2 * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2))) / 2; fineRect(x - w, y + dy, 2 * w + 0.5, 0.5); } // jama
    g.globalCompositeOperation = 'lighter';
    const pu = 0.8 + 0.2 * Math.sin(time * 14 + s.x);
    for (let j = -ry * 2; j <= ry * 2; j++) {
      const dy = j / 2, w = Math.round(rx * 2 * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2))) / 2;
      g.globalAlpha = 0.35 * a * pu; g.fillStyle = '#2fae3c'; fineRect(x - w, y + dy, 2 * w + 0.5, 0.5);
      g.globalAlpha = 0.9 * a * pu; g.fillStyle = '#6aff5a'; fineRect(x - w, y + dy, 0.5, 0.5); fineRect(x + w, y + dy, 0.5, 0.5); // okraj
    }
    g.globalAlpha = 0.9 * a; g.fillStyle = '#c8ffb0'; fineRect(x - 1.5, y - ry, 3, 0.5); fineRect(x - 1.5, y + ry, 3, 0.5); // jasný vrch a spodok okraja
    for (let k = -2; k <= 2; k++) { // lúče svetla z hrobu
      const bx = x + k * 1.5, h = (6 - Math.abs(k) * 1.5) * (0.7 + 0.3 * Math.sin(time * 9 + k * 1.7)) * a;
      for (let q = 0; q < h * 2; q++) { g.globalAlpha = 0.65 * a * (1 - q / (h * 2)); g.fillStyle = k ? '#3fcf4a' : '#8aff7a'; fineRect(bx, y - 0.5 - q / 2, 0.5, 0.5); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  function drawSkelUnit(s, time) {
    if (!SPR.skel8) { drawSkel(s, time); return; }
    const rise = s.riseT > 0 ? 1 - s.riseT / OSSUARY.rise : 1;
    if (s.grave) { // hrobová stráž: kým vylieza (a chvíľu potom), svieti pod ním zelený hrob
      if (rise < 1) s.graveAt = null; else if (s.graveAt == null) s.graveAt = time; s.graveT = rise < 1 ? 0 : time - s.graveAt;
      if (s.graveT < GRAVE_FADE) drawGraveGlow(s, Math.max(0, rise), time);
    }
    if (rise >= 1) { drawFighter(s, 'skel'); return; }
    if (Math.random() < 0.3) part(s.x + (Math.random() - 0.5) * 8, s.y - Math.random(), (Math.random() - 0.5) * 6, -6 - Math.random() * 8, 0.5, s.grave ? (Math.random() < 0.6 ? '#6aff5a' : '#c8ffb0') : Math.random() < 0.5 ? '#35ddda' : '#d8ccb0', -6);
    g.save(); g.beginPath(); g.rect(s.x - 12, s.y - 24, 24, 24.5); g.clip(); g.translate(0, Math.round((1 - rise) * 14 * 2) / 2);
    drawFighter(s, 'skel'); g.restore();
  }
  // záložný kostlivec bez kresby (kým nepríde kresba z PixelLabu) v jemnej grafike: lebka s tyrkysovými očami, rebrá, kosti končatín; pri vstávaní sa vynára zo zeme
  function drawSkel(s, time) {
    const x0 = s.x, y0 = s.y, ph = Math.sin((s.run || 0) * 0.35), sw = s.swing > 0;
    const rise = s.riseT > 0 ? 1 - s.riseT / OSSUARY.rise : 1;
    g.save();
    if (rise < 1) { g.beginPath(); g.rect(x0 - 10, y0 - 16, 20, 16.5); g.clip(); g.translate(0, (1 - rise) * 13); }
    const bones = [ // [x, y, w, h] voči päte
      [-1.5, -13, 3, 2.5], [-1, -10.5, 2, 0.5], // lebka, sánka
      [-0.25, -10, 0.5, 5.5], // chrbtica
      [-1.5, -9, 3, 0.5], [-1.5, -8, 3, 0.5], [-1.25, -7, 2.5, 0.5], // rebrá
      [-1.25, -4.5, 2.5, 0.5], // panva
      [-1.25 + ph * 0.5, -4, 0.5, 4], [0.75 - ph * 0.5, -4, 0.5, 4], // nohy
      [-2.25, -9, 0.5, sw ? 1.5 : 3.5], [1.75 + (sw ? 0.5 : 0), sw ? -9.5 : -9, sw ? 2 : 0.5, sw ? 0.5 : 3.5], // ruky (pri údere jedna dopredu)
    ];
    g.fillStyle = '#0e0e14'; for (const [bx, by, bw, bh] of bones) fineRect(x0 + bx - 0.5, y0 + by - 0.5, bw + 1, bh + 1);
    g.fillStyle = s.flash > 0 ? '#ffffff' : '#d8ccb0'; for (const [bx, by, bw, bh] of bones) fineRect(x0 + bx, y0 + by, bw, bh);
    g.fillStyle = '#a8a08c'; fineRect(x0 + 0.5, y0 - 13, 1, 2.5); fineRect(x0, y0 - 9, 1.5, 0.5); fineRect(x0, y0 - 8, 1.5, 0.5); // tieň na pravej strane
    g.fillStyle = '#35ddda'; fineRect(x0 - 1, y0 - 12, 0.5, 0.5); fineRect(x0 + 0.5, y0 - 12, 0.5, 0.5); // oči
    g.restore();
  }
  // vystrašený nepriateľ cúva späť po svojej ceste (na políčko ďalej od cieľa, radšej preč od veže), potom chvíľu stojí
  function fearStep(e, dt) {
    const f = e.fear;
    if (f.t > 0) {
      f.t -= dt;
      const sp = e.spd * 0.9 * dt, here = tileAt(e.x, e.y), v0 = st.dist[here.r * G.cols + here.c] || 0;
      let best = null, bs = -1e9;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, nx = e.x + Math.cos(a) * sp, ny = e.y + Math.sin(a) * sp;
        if (nx < 4 || nx > W - 4 || ny < G.gy0 - 2) continue;
        const t = tileAt(nx, ny), v = e.d.fly ? v0 : st.dist[t.r * G.cols + t.c];
        if (!e.d.fly && (v === undefined || v >= 1e9 || v < v0)) continue; // len späť po ceste, nie do hradieb a stavieb
        const sc = (v - v0) * 4 + Math.hypot(nx - f.fx, ny - f.fy) * 0.05;
        if (sc > bs) { bs = sc; best = [nx, ny]; }
      }
      if (best) { e.x = best[0]; e.y = best[1]; }
      return true;
    }
    if ((f.hold -= dt) > 0) return true;
    e.fear = null; return false;
  }
  // vlna zvona v jemnej grafike: tyrkysový prstenec (elipsa po pol bode) sa rozbehne od veže po okraj dosahu a vybledne
  function drawBellWave(w, now) {
    const p = (now - w.at) / 1000; if (p > BELL_WAVE + 0.45) return;
    const rx = w.R * Math.min(1, p / BELL_WAVE), ry = rx * 0.7, a = p < BELL_WAVE ? 1 : 1 - (p - BELL_WAVE) / 0.45;
    if (rx < 1) return;
    const op = g.globalCompositeOperation; g.globalCompositeOperation = w.foe ? 'source-over' : 'lighter';
    const n = Math.max(48, Math.round(rx * 12)); // body po pol bode, aby bol prstenec súvislý
    for (let k = 0; k < n; k++) {
      const t = k / n * Math.PI * 2, x = w.x + Math.cos(t) * rx, y = w.y + Math.sin(t) * ry;
      g.globalAlpha = 0.85 * a; g.fillStyle = (w.foe ? '#ffb0a0' : '#aaffff'); fineRect(x - 0.25, y - 0.25, 0.5, 0.5); // jasný okraj
      g.globalAlpha = 0.45 * a; g.fillStyle = (w.foe ? '#e83838' : '#35ddda'); fineRect(x - Math.cos(t) * 0.5 - 0.25, y - Math.sin(t) * 0.5 - 0.25, 0.5, 0.5); // za ním slabší pás
      g.globalAlpha = 0.2 * a; g.fillStyle = (w.foe ? '#8a1a1a' : '#1e8a88'); fineRect(x - Math.cos(t) * 1 - 0.25, y - Math.sin(t) * 1 - 0.25, 0.5, 0.5);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  const SOUL_DELAY = 0.12; // úder pána duchov: zásah v okamihu, keď mu v dlani vzplanie záblesk
  function soulStrike(k, t, camp, tip, red) { // red: šakalí mág – červené ožiarenie ako od duchovej veže (bez prúdu duše do ruky)
    (st.drains || (st.drains = [])).push({ tgt: t, camp, t: SOUL_DELAY, dmg: kingDmg(), big: true, red, hx: k.x + tip.x, hy: k.y + tip.y, splash: 7 });
  }
  function updateDrains(dt) {
    const now = performance.now();
    if (st.drainFx) st.drainFx = st.drainFx.filter(f => now - f.at < DRAIN_GLOW * 1000);
    if (!st.drains || !st.drains.length) return;
    for (const d of st.drains) {
      if ((d.t -= dt) > 0) continue;
      d.done = true;
      if (d.camp) { if (d.camp.o.hp > 0) hitCamp(d.camp.o, d.dmg); (st.drainFx || (st.drainFx = [])).push({ e: null, x: d.camp.x, y: d.camp.y, at: now, big: true, red: d.red, hx: d.hx, hy: d.hy, sparks: drainSparks(10, 18) }); continue; }
      const e = d.tgt;
      if (e.dead || !st.enemies.includes(e)) continue;
      damage(e, d.dmg);
      if (d.big) { for (const o of st.enemies) if (o !== e && !o.dead && Math.hypot(o.x - e.x, (o.y - e.y) / 0.7) < d.splash) damage(o, d.dmg * 0.35); st.shake = Math.max(st.shake, 0.05); } // úder pána duchov zasiahne slabšie aj tých tesne pri cieli
      (st.drainFx || (st.drainFx = [])).push({ e, x: e.x, y: e.y, at: now, big: d.big, red: d.red, hx: d.hx, hy: d.hy, sparks: drainSparks(d.big ? 18 : 9, e.h || 8) }); // život stúpa z nepriateľa (iskry v jemnej grafike)
    }
    st.drains = st.drains.filter(d => !d.done);
  }
  const drainSparks = (n, h) => Array.from({ length: n }, (_, k) => ({ dx: (Math.random() - 0.5) * (n > 9 ? 14 : 9), dy: -Math.random() * h, vy: -(10 + Math.random() * 14), sway: Math.random() * 6.28, hot: k % 3 === 0 }));
  // žiara pod vysatým nepriateľom v jemnej grafike (pol bodu hry): elipsa s jasným okrajom sa rozšíri a vybledne, z nepriateľa stúpajú iskry
  const fineRect = (x, y, w, h) => g.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h);
  function drawSoulPull(fx, x, y, p, a) { // úder pána duchov: stĺp svetla nad cieľom a duša, ktorá sa v kľukatom prúde vrhne do jeho dlane
    if (p < 0.3) { const q = 1 - p / 0.3, top = y - 22; for (let yy = top; yy < y; yy += 0.5) { const f = (yy - top) / (y - top); g.globalAlpha = q * (0.25 + 0.5 * f); g.fillStyle = '#35ddda'; fineRect(x - 1.5, yy, 3, 0.5); g.globalAlpha = q * 0.9 * f; g.fillStyle = '#eeffff'; fineRect(x - 0.5, yy, 1, 0.5); } }
    const sy = y - 6, n = 60;
    for (let i = n - 1; i >= 0; i--) { // prúd duše: čelo letí od cieľa k pazúru, za ním dlhý chvost (od chvosta, aby čelo bolo navrchu)
      const f = i / n, head = Math.min(1, p / 0.4), tr = head - f * 0.75; if (tr < 0 || tr > 1) continue;
      const w = Math.sin(tr * 9.4 + fx.at / 97) * 4 * (1 - tr), L = Math.hypot(fx.hx - x, fx.hy - sy) || 1, px = x + (fx.hx - x) * tr - (fx.hy - sy) / L * w, py = sy + (fx.hy - sy) * tr + (fx.hx - x) / L * w;
      const al = a * (1 - f * 0.9), sz = f < 0.1 ? 2.5 : f < 0.4 ? 2 : 1.5;
      g.globalAlpha = al * 0.5; g.fillStyle = '#1e8a88'; fineRect(px - sz / 2 - 0.5, py - sz / 2 - 0.5, sz + 1, sz + 1); // žiara okolo
      g.globalAlpha = al; g.fillStyle = f < 0.08 ? '#ffffff' : f < 0.35 ? '#aaffff' : '#35ddda'; fineRect(px - sz / 2, py - sz / 2, sz, sz);
    }
    if (p > 0.3 && p < 0.55) { const q = 1 - Math.abs(p - 0.42) / 0.13; for (let j = 0; j < 8; j++) { const an = j / 8 * 6.28 + p * 8; g.globalAlpha = q; g.fillStyle = j % 2 ? '#aaffff' : '#ffffff'; fineRect(fx.hx + Math.cos(an) * 3 * q - 0.25, fx.hy + Math.sin(an) * 3 * q - 0.25, 0.5, 0.5); } } // duša vpije do dlane – krúžok iskier
  }
  const DRAIN_CYAN = { mid: '#33dddd', hot: '#eeffff', rim: '#aaffff' }, DRAIN_RED = { mid: '#d81c1c', hot: '#ffd8c8', rim: '#ff6050' }; // duchová veža a pán duchov tyrkysovo, šakalí mág červeno
  function drawDrainGlow(fx, now) {
    const p = (now - fx.at) / 1000; if (p > DRAIN_GLOW) return;
    const e = fx.e, x = !e || e.dead ? fx.x : e.x, y = !e || e.dead ? fx.y : e.y, a = 1 - p / DRAIN_GLOW, S = fx.big ? 1.7 : 1;
    const rx = (4 + p * 9) * S, ry = Math.max(1.5, rx * 0.42), op = g.globalCompositeOperation;
    const C = fx.red ? DRAIN_RED : DRAIN_CYAN;
    g.globalCompositeOperation = fx.red ? 'source-over' : 'lighter'; // červená by sa na svetlej zemi prisvetlením zmenila na oranžovú
    for (let j = -ry * 2; j <= ry * 2; j++) { // riadky po pol bode
      const dy = j / 2, w = Math.round(rx * 2 * Math.sqrt(Math.max(0, 1 - (dy / ry) * (dy / ry)))) / 2;
      g.globalAlpha = 0.55 * a; g.fillStyle = C.mid; fineRect(x - w, y + dy, 2 * w + 0.5, 0.5);
      g.globalAlpha = 0.35 * a * (1 - Math.abs(dy) / ry); g.fillStyle = C.hot; fineRect(x - w * 0.5, y + dy, w + 0.5, 0.5); // jasnejší stred
      g.globalAlpha = a; g.fillStyle = C.rim; fineRect(x - w, y + dy, 0.5, 0.5); fineRect(x + w, y + dy, 0.5, 0.5); // okraj
    }
    for (const s of fx.sparks) { // iskry duše stúpajú a kolíšu sa
      const sx = x + s.dx + Math.sin(s.sway + p * 9) * 1.2, sy = y + s.dy + s.vy * p;
      g.globalAlpha = a; g.fillStyle = s.hot ? C.hot : C.mid; fineRect(sx, sy, 0.5, 0.5);
      g.globalAlpha = a * 0.45; g.fillStyle = C.mid; fineRect(sx, sy + 0.5, 0.5, 0.5); // chvostík
    }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }
  function fireFrom(b) {
    const def = BUILD[b.kind], c = bCenter(b);
    if (isCrossbow(b)) {
      if (!shoot(c.x, c.y, c.x, tileY(b.r) + T - 28, bRange(b), 'bolt', CROSSBOW_DEF.speed, bDmg(b), 0)) return false;
      const p = st.proj[st.proj.length - 1]; p.heavy = true; p.pierce = CROSSBOW_DEF.pierce;
      return true;
    }
    return shoot(c.x, c.y, c.x, tileY(b.r) + T - (b.kind === 'mage' ? 39 : 28), bRange(b), b.spec === 'fire' ? 'farrow' : def.proj, def.speed * (b.spec === 'sniper' ? 1.4 : 1), bDmg(b), def.splash || 0);
  }
  // strela z kušovej veže preletí zasiahnutým a pokračuje na najbližšieho nepriateľa za ním
  function boltPierce(p) {
    let best = null, bd = CROSSBOW_DEF.reach;
    for (const e of st.enemies) {
      if (e.dead || e === p.tgt || e.y < G.gy0 + 4) continue;
      const dx = e.x - p.tx, dy = e.y - e.h * 0.5 - p.ty, along = dx * p.vx + dy * p.vy, side = Math.abs(dx * p.vy - dy * p.vx);
      if (along > 2 && along < bd && side < 5 + along * 0.35) { bd = along; best = e; }
    }
    if (best) st.proj.push({ k: 'bolt', heavy: true, x: p.tx, y: p.ty, tgt: best, tx: best.x, ty: best.y - best.h * 0.5, dmg: p.dmg * p.pierce, spd: p.spd, splash: 0, vx: p.vx, vy: p.vy });
  }
  function foePierce(p) { // to isté od nakazeného kušostrelca: preletí na ďalšiu jednotku za zasiahnutým
    let best = null, bd = 30;
    for (const u of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
      if (u.dead || u === p.tgt || u.fly) continue;
      const dx = u.x - p.tx, dy = u.y - 6 - p.ty, along = dx * p.vx + dy * p.vy, side = Math.abs(dx * p.vy - dy * p.vx);
      if (along > 2 && along < bd && side < 5 + along * 0.35) { bd = along; best = u; }
    }
    if (best) st.eproj.push({ x: p.tx, y: p.ty, tx: best.x, ty: best.y - 6, tgt: best, dmg: p.dmg * p.pierce });
  }
  // taviaca veža: chuchvalec roztaveného kovu letí po oblúku do najhustejšej skupiny na zemi (mláky sa neprekrývajú)
  function pourMetal(b) {
    const c = bCenter(b), rng = bRange(b), R = FOUNDRY_DEF.R + b.lvl - 2;
    const near = st.enemies.filter(e => !e.dead && !e.d.fly && e.y >= G.gy0 + 4 && Math.hypot(e.x - c.x, e.y - c.y) <= rng);
    const taken = e => st.pools.some(pl => pl.molten && pl.t > 0.8 && Math.hypot(pl.x - e.x, (pl.y - e.y) / 0.5) < pl.R * 0.8) || st.proj.some(p => p.molten && Math.hypot(p.tx - e.x, p.ty - e.y) < R * 0.8);
    let best = null, bs = 0;
    for (const e of near) {
      let s = taken(e) ? 0.1 : 0; // kto už v mláke stojí, na toho veža leje, len keď niet koho iného
      for (const o of near) if (Math.hypot(o.x - e.x, (o.y - e.y) / 0.5) < R) s += (bigFoe(o) ? 3 : 1) * (s && taken(e) ? 0.1 : 1);
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) return false;
    const ox = c.x, oy = tileY(b.r) + T + 1 - bsprOf('pitch', b.lvl).h + (b.lvl > 2 ? 9 : 5); // z kotla na vrchu veže
    const go = best.attacking || best.face8 == null ? 0 : 5, an = (best.face8 || 0) * Math.PI / 4; // kto kráča, tomu dopadne kov pod nohy
    const p = { k: 'pitch', molten: true, x: ox, y: oy, sx: ox, sy: oy, tgt: null, tx: best.x + Math.cos(an) * go, ty: best.y + Math.sin(an) * go * 0.7, dmg: bDmg(b), R, hold: moltenHold(b), spd: 105, vx: 0, vy: -1, lift: 0 };
    p.d0 = Math.hypot(p.tx - p.x, p.ty - p.y) || 1;
    st.proj.push(p); b.litAt = performance.now();
    for (let k = 0; k < 8; k++) part(ox + (Math.random() - 0.5) * 6, oy, (Math.random() - 0.5) * 18, -10 - Math.random() * 16, 0.5, MOLTEN[2 + k % 3], 60); // iskry z kotla
    AUDIO.play('fire');
    return true;
  }
  const MOLTEN = ['#4a1a08', '#b84a10', '#f08a20', '#ffc040', '#fff4b0'];
  function moltenSplash(p) { // dopad: zraní všetkých okolo a nechá žeravú mláku
    for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.hypot(e.x - p.tx, (e.y - p.ty) / 0.5) < p.R + 2) damage(e, p.dmg);
    st.pools.push({ molten: true, x: p.tx, y: p.ty, R: p.R, t: p.hold, max: p.hold, dps: p.dmg * FOUNDRY_DEF.burn, tick: 0 });
    for (let k = 0; k < 18; k++) { const a = Math.PI + Math.random() * Math.PI, v = 14 + Math.random() * 34; part(p.tx, p.ty - 1, Math.cos(a) * v, Math.sin(a) * v, 0.5, MOLTEN[1 + k % 4], 100); }
    for (let k = 0; k < 2; k++) part(p.tx + k * 4 - 2, p.ty - 3, (Math.random() - 0.5) * 4, -10, 0.8, '#4a4a52', -5);
    AUDIO.play('hit');
  }
  // žeravá mláka v jemnej mriežke: jasná uprostred, od okraja chladne a tvrdne na tmavú kôru, z ktorej svietia praskliny
  function drawMolten(pl, time) {
    const a = Math.min(1, pl.t / 0.5), R = pl.R * (0.5 + 0.5 * Math.min(1, (pl.max - pl.t) * 6)), ry = R * 0.5, hot = Math.min(1, pl.t / pl.max * 1.35), pu = 0.5 + 0.5 * Math.sin(time * 5 + pl.x);
    const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * hot * (0.1 + 0.05 * pu); fDisc(pl.x, pl.y, R + 3, ry + 2, MOLTEN[2]); g.globalCompositeOperation = op; // svit na zemi
    g.globalAlpha = 0.95 * a;
    fDisc(pl.x, pl.y, R + 0.5, ry + 0.5, '#1c100c'); fDisc(pl.x, pl.y, R, ry, MOLTEN[0]);
    [[0.92, 1], [0.74, 2], [0.5, 3], [0.24, 4]].forEach(([k, c]) => { const r = R * k * (0.35 + 0.65 * hot); if (r > 1) fDisc(pl.x - 0.5, pl.y - 0.5, r, r * 0.5, MOLTEN[c]); });
    for (let q = 0; q < 7; q++) { // kúsky kôry plávajú na hladine, ako chladne, pribúdajú
      if (q / 7 > 1.15 - hot) continue;
      const an = q * 2.4 + pl.x, d = R * (0.35 + 0.08 * (q % 5)), x = pl.x + Math.cos(an) * d, y = pl.y + Math.sin(an) * d * 0.5; fpx(x - 1, y - 0.5, '#2a120a', 2, 1); fpx(x - 0.5, y - 0.5, '#5a2410', 1, 0.5);
    }
    for (let q = 0; q < 2; q++) { const ph = (time * 1.3 + q * 0.5 + pl.x * 0.13) % 1; if (ph < 0.5) { const bx = pl.x + (q ? -0.4 : 0.3) * R, by = pl.y + (q ? 0.1 : -0.15) * R, s = ph < 0.25 ? 0.5 : 1; fpx(bx, by, MOLTEN[4], s, s); } } // bubliny
    g.globalAlpha = 1;
  }
  // runová veža: runy sa rozžiaria a zem okolo veže sa otrasie (letcov nezasiahne)
  function runeQuake(b) {
    const c = bCenter(b), R = bRange(b), x = c.x, y = tileY(b.r) + T - 3;
    if (!st.enemies.some(e => !e.dead && !e.d.fly && e.y >= G.gy0 + 4 && Math.hypot(e.x - x, (e.y - y) / 0.7) < R - 3)) return false;
    st.quakes.push({ rune: true, x, y, R, delay: 0.18, age: 0, max: 0.6, dmg: bDmg(b), stun: runeStun(b), seed: Math.random() * 6 });
    b.litAt = performance.now();
    return true;
  }
  // ľadová veža: strela spomalí cieľ aj susedov (spomalenie sa predlžuje s úrovňou)
  function fireIce(b) {
    const def = BUILD.icetower, c = bCenter(b);
    const venom = BUILD_RACE === 'orc'; // za orkov je to jedový kotol: vrhá chuchvalce jedu po oblúku
    const spr = venom && bsprOf('icetower', b.lvl), art = spr && spr.hd; // kotol z PixelLabu: jed vyletí z hrdla kotla
    const ox = art ? tileX(b.c) + 7.5 : c.x, oy = art ? tileY(b.r) + T + 1 - spr.h + 9 : tileY(b.r) + T - (b.kind === 'mage' ? 39 : 38);
    if (!shoot(c.x, c.y, ox, oy, bRange(b), venom ? 'venom' : 'ice', def.speed * (venom ? 0.8 : 1), bDmg(b), 0)) return false;
    const p = st.proj[st.proj.length - 1];
    p.chill = def.chill + 0.3 * (b.lvl - 1);
    if (venom) {
      p.sx = p.x; p.sy = p.y; p.d0 = Math.hypot(p.tx - p.x, p.ty - p.y) || 1; p.lift = 0;
      for (let k = 0; k < 5; k++) part(ox + (Math.random() - 0.5) * 5, oy - 1, (Math.random() - 0.5) * 12, -10 - Math.random() * 12, 0.45, ['#3a8a2a', '#7ad040', '#c8f070'][k % 3], 50); // šplechnutie z kotla
    }
    return true;
  }
  // hadia veža: kobra na vrchu veže vypľuje jed na jedného nepriateľa (aj letca)
  function fireCobra(b) {
    const c = bCenter(b), spr = bsprOf('pitch', b.lvl), ox = c.x + 1, oy = tileY(b.r) + T + 1 - spr.h + 6; // z tlamy kobry
    if (!shoot(c.x, c.y, ox, oy, bRange(b), 'cobra', 150, bDmg(b), 0)) return false;
    for (let k = 0; k < 4; k++) part(ox + (Math.random() - 0.5) * 3, oy, (Math.random() - 0.5) * 10, -4 - Math.random() * 6, 0.35, ['#62a03a', '#a8e070', '#e8f8a0'][k % 3], 30);
    return true;
  }
  // obelisk života: pulz zlatozeleného svetla lieči vojakov a hrdinu v dosahu a opravuje blízke stavby; bez zranených nepulzuje
  function ankhPulse(b) {
    const c = bCenter(b), rng = bRange(b), k = lvlMul(b, 0.35), heal = ANKH_DEF.heal * k, rep = ANKH_DEF.repair * k;
    const us = st.soldiers.concat(st.king && !st.king.dead ? [st.king] : []).filter(o => !o.dead && !o.siege && Math.hypot(o.x - c.x, o.y - c.y) <= rng && o.hp < (o.isKing ? kingMax() : o.max));
    const bs = st.blds.filter(o => o !== b && o.hp > 0 && !BUILD[o.kind].deco && o.hp < bMaxHp(o) && Math.hypot(bCenter(o).x - c.x, bCenter(o).y - c.y) <= rng);
    if (!us.length && !bs.length) return false;
    const fx = st.healFx || (st.healFx = []), now = performance.now();
    for (const o of us) {
      o.hp = Math.min(o.isKing ? kingMax() : o.max, o.hp + heal);
      if (!(o.ankhFxAt > now - 1800)) { o.ankhFxAt = now; fx.push({ u: o, t: -Math.hypot(o.x - c.x, o.y - c.y) / 120, max: 0.8, big: !!o.isKing }); } // stĺp svetla s krížikmi (ako od kňaza), najviac raz za ~2 s na jedného
      for (let q = 0; q < 3; q++) part(o.x + (Math.random() - 0.5) * 8, o.y - Math.random() * 10, 0, -10 - Math.random() * 6, 0.6, q % 2 ? '#a8e070' : '#f0c848', 0);
    }
    for (const o of bs) { // oprava stavby: zlaté iskry stúpajú z celej stavby
      o.hp = Math.min(bMaxHp(o), o.hp + rep); const p = bCenter(o);
      for (let q = 0; q < 5; q++) part(p.x + (Math.random() - 0.5) * 14, p.y - Math.random() * 12, (Math.random() - 0.5) * 4, -12 - Math.random() * 8, 0.7, q % 2 ? '#fff2b0' : '#f0c848', 0);
    }
    if (!(b.waveAt > now - 2500)) { b.waveAt = now; st.marks.push({ x: c.x, y: c.y, life: 0.9, max: 0.9, wave: rng * 0.9, heal: true, soft: true }); } // vlna liečenia od obelisku (najviac raz za 2,5 s)
    b.litAt = now;
    return true;
  }
  // koreňová veža: húština vyrazí tam, kde v dosahu zachytí najviac ešte nespomalených nepriateľov na zemi (bossovia a obri majú prednosť)
  function growThicket(b) {
    const c = bCenter(b), rng = bRange(b), R = ROOT_DEF.R + b.lvl - 2;
    const near = st.enemies.filter(e => !e.dead && !e.d.fly && e.y >= G.gy0 + 4 && Math.hypot(e.x - c.x, e.y - c.y) <= rng);
    let best = null, bs = 0;
    for (const e of near) {
      if (e.chillT > 0.6 || e.rootT > 0.6) continue; // už ho drží iná húština
      let s = 0;
      for (const o of near) if (!(o.chillT > 0.6) && Math.hypot(o.x - e.x, (o.y - e.y) / 0.7) < R) s += bigFoe(o) ? 3 : 1;
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) return false;
    const go = best.attacking || best.face8 == null ? 0 : R * 0.6, an = (best.face8 || 0) * Math.PI / 4; // kto kráča, tomu vyrastú kúsok pred nohami, aby cez ne musel prejsť
    const h = { x: best.x + Math.cos(an) * go, y: best.y + Math.sin(an) * go * 0.7, R, age: 0, hold: rootHold(b), dmg: bDmg(b), hit: new Set(), sp: [] }, n = Math.round(R * 1.15), seed = Math.random() * 6.28;
    for (let q = 0; q < n; q++) {
      const a = q * 2.39996 + seed, d = Math.sqrt((q + 0.5) / n), x = h.x + Math.cos(a) * d * R, y = h.y + Math.sin(a) * d * R * 0.7, tl = tileAt(x, y);
      if (occAt(tl.c, tl.r)) continue; // cez stavby konáre nerastú
      h.sp.push({ x, y, at: 0.25 + d * 0.2, v: Math.floor(Math.random() * BRANCH_N), k: 0.8 + Math.random() * 0.3 });
    }
    st.thickets.push(h); b.litAt = performance.now(); // semeno na veži sa rozžiari
    const top = tileY(b.r) + T + 1 - bsprOf('pitch', b.lvl).h + 8;
    for (let k = 0; k < 8; k++) part(c.x + (Math.random() - 0.5) * 10, top + Math.random() * 6, (Math.random() - 0.5) * 16, -6 - Math.random() * 10, 0.6, ELF_LEAF[1 + k % 3], 20); // koruna sa zachveje
    return true;
  }
  function updateThickets(dt) {
    for (const h of st.thickets || []) {
      const was = h.age; h.age += dt;
      if (h.age < 0.25) { if (Math.random() < dt * 40) part(h.x + (Math.random() - 0.5) * h.R * 1.6, h.y + (Math.random() - 0.5) * h.R, 0, -12, 0.3, ELF_BARK[1 + Math.floor(Math.random() * 2)], 60); continue; } // zem sa najprv zachveje
      if (was < 0.25) {
        AUDIO.play('thud');
        for (const s of h.sp) part(s.x, s.y, (Math.random() - 0.5) * 30, -18 - Math.random() * 16, 0.45, ELF_BARK[1 + Math.floor(Math.random() * 3)], 90);
      }
      if (h.age > h.hold + 0.25) continue; // konáre sa už sťahujú
      for (const e of st.enemies) {
        if (e.dead || e.d.fly || Math.hypot(e.x - h.x, (e.y - h.y) / 0.7) > h.R + 2) continue;
        if (!h.hit.has(e)) { h.hit.add(e); damage(e, h.dmg); if (e.dead) continue; } // popichá každého raz
        e.chillT = Math.max(e.chillT || 0, 1); e.brambleT = 1.1; // ešte sekundu po vyjdení sa vymotáva
        if (Math.random() < dt * 5) part(e.x + (Math.random() - 0.5) * 8, e.y - Math.random() * 5, (Math.random() - 0.5) * 14, -8, 0.4, ELF_LEAF[1 + Math.floor(Math.random() * 3)], 40);
      }
    }
    st.thickets = (st.thickets || []).filter(h => h.age < h.hold + 0.7);
    for (const e of st.enemies) if (e.brambleT > 0) e.brambleT -= dt;
  }
  // svetlušková veža: roj vyletí z kvetu na miesto, kde zasiahne najviac nepriateľov (letci sa rátajú rovnako, silní trojmo)
  const flyFoes = (x, y, R) => st.enemies.filter(e => !e.dead && !e.d.egg && e.y >= G.gy0 + 4 && Math.hypot(e.x - x, (e.y - y) / 0.7) < R);
  function sendFlies(b) {
    const c = bCenter(b), rng = bRange(b), R = FIREFLY_DEF.R + b.lvl - 3;
    let best = null, bs = 0;
    for (const e of st.enemies) {
      if (e.dead || e.d.egg || e.y < G.gy0 + 4 || Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      if ((st.flies || []).some(s => Math.hypot(s.x - e.x, s.y - e.y) < R || Math.hypot(s.tx - e.x, s.ty - e.y) < R)) continue; // túto skupinu už obletuje iný roj
      let s = 0; for (const o of flyFoes(e.x, e.y, R)) s += bigFoe(o) ? 3 : 1;
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) return false;
    const top = tileY(b.r) + T + 1 - bsprOf('mage', b.lvl).h + 7, n = 20 + 3 * (b.lvl - 3);
    st.flies.push({ x: c.x, y: top, tx: best.x, ty: best.y, tgt: best, R, dps: bDmg(b), hold: flyHold(b), on: 0, age: 0, tick: 0.3, lift: 0,
      fl: Array.from({ length: n }, (_, q) => ({ a: q * 2.39996, d: Math.sqrt((q + 0.5) / n), w: (1.2 + Math.random() * 1.6) * (q % 2 ? 1 : -1), h: Math.random(), ph: Math.random() * 6.28, lag: Math.random() })), tr: [] });
    b.litAt = performance.now();
    return true;
  }
  function updateFlies(dt) {
    for (const s of st.flies || []) {
      s.age += dt;
      s.tr.unshift([s.x, s.y]); if (s.tr.length > 16) s.tr.pop(); // stopa letu: roj sa za sebou naťahuje
      if (!s.on) { // letí za cieľom (ak padol, na jeho posledné miesto)
        if (s.tgt && !s.tgt.dead) { s.tx = s.tgt.x; s.ty = s.tgt.y; }
        const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), v = FLY_SPD * Math.min(1, 0.35 + s.age * 1.6) * dt;
        if (d <= v || s.age > 4) { s.on = 1e-6; s.x = s.tx; s.y = s.ty; } else { s.x += dx / d * v; s.y += dy / d * v; }
        continue;
      }
      s.on += dt; s.lift = Math.min(1, s.lift + dt * 3);
      if (s.on > s.hold) continue; // rozlietavajú sa
      const near = flyFoes(s.x, s.y, s.R);
      if (near.length) { // drží sa skupiny, ako postupuje
        const mx = near.reduce((a, e) => a + e.x, 0) / near.length - s.x, my = near.reduce((a, e) => a + e.y, 0) / near.length - s.y, d = Math.hypot(mx, my), v = Math.min(d, 26 * dt);
        if (d > 0.5) { s.x += mx / d * v; s.y += my / d * v; }
      }
      s.tick -= dt; const hit = s.tick <= 0; if (hit) s.tick += 1;
      for (const e of near) { e.glowT = 0.6; if (hit) damage(e, s.dps); }
    }
    if (st.flies) st.flies = st.flies.filter(s => s.on < s.hold + 0.6);
    for (const e of st.enemies) if (e.glowT > 0) e.glowT -= dt;
  }
  const FLY_COL = ['#c89a2a', '#f0c848', '#fff0a0', '#fffbe0'];
  const flyFade = s => s.on > s.hold ? Math.max(0, 1 - (s.on - s.hold) / 0.6) : 1;
  function drawFlyGlow(s) { // mäkké zlaté svetlo na zemi pod rojom, po jemných riadkoch
    if (!s.on) return;
    const ga = g.globalAlpha; g.fillStyle = '#f0c848';
    for (const [k, a] of [[1, 0.09], [0.72, 0.09], [0.42, 0.1]]) {
      g.globalAlpha = a * flyFade(s) * s.lift; const R = s.R * k, H = R * 0.7;
      for (let y = -H; y < H; y += 0.5) { const w = h2(R * Math.sqrt(1 - (y / H) * (y / H))); g.fillRect(h2(s.x) - w, h2(s.y) + h2(y), w * 2, 0.5); }
    }
    g.globalAlpha = ga;
  }
  const SWARM_COL = ['#7a3ac8', '#b070f0', '#dcb0ff', '#fbf0ff']; // lietajúci roj z hniezda: fialové svetlušky (veža má zlaté)
  function firefly(x, y, k, C = FLY_COL) { // telo so svetlým stredom a slabou žiarou; k = jas 0–1 (bliká)
    const ga = g.globalAlpha;
    g.globalAlpha = ga * 0.28 * k; fpx(x - 1, y - 0.5, C[1], 2.5, 1.5); fpx(x - 0.5, y - 1, C[1], 1.5, 2.5);
    g.globalAlpha = ga; fpx(x - 0.5, y, C[k > 0.5 ? 1 : 0], 1.5, 0.5); fpx(x, y - 0.5, C[k > 0.5 ? 1 : 0], 0.5, 1.5); fpx(x, y, C[k > 0.5 ? 3 : 2]);
  }
  // elfskí letci: roj fialových svetlušiek (redší než z veže); koľko svetlušiek ostáva, toľko má roj zdravia. Každý tretí zásah
  // nepriateľa na chvíľu uspí (bossov a obrov len spomalí), ten istý sa dá uspať znova až po čase
  const ELF_SWARM = { n: 12, top: 15, every: 3, sleep: 1.2, again: 5 };
  function swarmBite(u, t) {
    u.bites = (u.bites || 0) + 1;
    for (let k = 0; k < 3; k++) part(t.x + (Math.random() - 0.5) * 8, t.y - 5, (Math.random() - 0.5) * 24, -8 - Math.random() * 14, 0.4, SWARM_COL[1 + k % 3], 0);
    const now = performance.now();
    if (t.dead || u.bites % ELF_SWARM.every || t.lullAt > now) return;
    t.lullAt = now + ELF_SWARM.again * 1000;
    if (bigFoe(t)) t.chillT = Math.max(t.chillT || 0, 1); else { t.stunT = Math.max(t.stunT || 0, ELF_SWARM.sleep); t.lullT = ELF_SWARM.sleep; }
  }
  const RED_SWARM_COL = ['#8a1a22', '#f04848', '#ff9a8a', '#ffe8e0']; // nakazený roj nepriateľa
  function drawElfSwarm(u, time, C = SWARM_COL) {
    const lvl = u.home ? u.home.lvl : 1, n = Math.max(3, Math.ceil((lvl >= MAX_LVL ? ELF_SWARM.top : ELF_SWARM.n) * u.hp / u.max)), ga = g.globalAlpha, tr = u.tr || (u.tr = []);
    if (!tr.length || Math.hypot(tr[0][0] - u.x, tr[0][1] - u.y) > 0.8) { tr.unshift([u.x, u.y]); if (tr.length > 9) tr.pop(); u.trAt = time; }
    else if (tr.length > 1 && time - (u.trAt || 0) > 0.05) { tr.pop(); u.trAt = time; } // zastal: stopa sa dotiahne k nemu
    const near = u.tgt && !u.tgt.dead && Math.hypot(u.tgt.x - u.x, u.tgt.y - u.y) < 10, R = near ? 6 : 5;
    g.fillStyle = C[1]; // slabé fialové svetlo na zemi
    for (const [k, a] of [[1, 0.08], [0.6, 0.1]]) { g.globalAlpha = ga * a; const r = 8 * k, H = r * 0.55; for (let y = -H; y < H; y += 0.5) { const w = h2(r * Math.sqrt(1 - (y / H) * (y / H))); g.fillRect(h2(u.x) - w, h2(u.y + 2) + h2(y), w * 2, 0.5); } }
    g.globalAlpha = ga;
    for (let q = 0; q < n; q++) {
      const p = tr[Math.floor(q / n * tr.length)] || [u.x, u.y], a = q * 2.39996 + u.slot + time * (1.8 + (q * 7 % 5) * 0.35) * (q % 2 ? 1 : -1), r = R * Math.sqrt((q + 0.5) / n) * (u.swing > 0 ? 0.55 : 1);
      firefly(p[0] + Math.cos(a) * r, p[1] - 7 + Math.sin(a) * r * 0.8 + Math.sin(time * 4 + q * 1.9) * 1.2, u.flash > 0 ? 1 : 0.5 + 0.5 * Math.sin(time * 6 + q * 2.3), C);
    }
  }
  function drawLull(e, time) { // uspatý: nad hlavou stúpajú malé fialové „z“
    const x0 = e.x + (e.w || 8) * 0.25, y0 = e.y - (e.h || 10) - (e.d.fly ? 8 : 1), ga = g.globalAlpha;
    for (let q = 0; q < 2; q++) {
      const f = (time * 0.8 + q * 0.5) % 1, x = x0 + f * 4 + Math.sin(f * 6) * 0.7, y = y0 - f * 8, w = q ? 2 : 2.5;
      g.globalAlpha = ga * Math.min(1, (1 - f) * 2);
      for (const [o, c] of [[0.5, '#2a1444'], [0, SWARM_COL[2]]]) { fpx(x + o, y + o, c, w, 0.5); for (let k = 0.5; k < w; k += 0.5) fpx(x + o + w - 0.5 - k, y + o + k, c, 0.5, 0.5); fpx(x + o, y + o + w, c, w, 0.5); }
    }
    g.globalAlpha = ga;
  }
  function swarmIcon() { // ikona roja: svetlušky v jemnej mriežke
    const c = document.createElement('canvas'); c.width = c.height = 30; const x = c.getContext('2d');
    for (let q = 0; q < 11; q++) {
      const a = q * 2.39996, r = 12 * Math.sqrt((q + 0.4) / 11), px = Math.round(14 + Math.cos(a) * r), py = Math.round(14 + Math.sin(a) * r);
      x.fillStyle = 'rgba(176,112,240,0.3)'; x.fillRect(px - 2, py - 1, 5, 3); x.fillRect(px - 1, py - 2, 3, 5);
      x.fillStyle = SWARM_COL[q % 3 ? 1 : 0]; x.fillRect(px - 1, py, 3, 1); x.fillRect(px, py - 1, 1, 3); x.fillStyle = SWARM_COL[3]; x.fillRect(px, py, 1, 1);
    }
    return spriteURL({ c, w: 30, h: 30 }, 2);
  }
  function drawFlies(s, time) {
    const ga = g.globalAlpha, out = s.on > s.hold ? (s.on - s.hold) / 0.6 : 0; g.globalAlpha = ga * flyFade(s);
    for (const f of s.fl) {
      const back = s.tr.length ? s.tr[Math.min(s.tr.length - 1, Math.floor(f.lag * s.tr.length))] : [s.x, s.y], u = s.on ? s.lift : 0; // v lete sa ťahajú v rade, na mieste krúžia
      const cx = back[0] + (s.x - back[0]) * u, cy = back[1] + (s.y - back[1]) * u, an = f.a + time * f.w, rr = (3 + (s.R * f.d - 3) * u) * (1 + out * 0.8);
      const x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr * 0.7 - u * (3 + f.h * 13) + Math.sin(time * 3 + f.ph) * 1.5 - out * 8;
      firefly(x, y, 0.5 + 0.5 * Math.sin(time * 5 + f.ph * 3));
    }
    g.globalAlpha = ga;
  }
  function drawGlowMark(e, time) { // označený: tri svetlušky mu krúžia pri hlave
    const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, e.glowT / 0.3);
    const y0 = e.y - (e.h || 10) - (e.d.fly ? 8 : 1), w = Math.min(9, (e.w || 8) * 0.45);
    for (let q = 0; q < 3; q++) { const a = time * 3.2 + q * 2.09 + (e.ph || 0); firefly(e.x + Math.cos(a) * w, y0 + Math.sin(a) * 2, 1); }
    g.globalAlpha = ga;
  }
  // konár v jemnej mriežke: ohnutý kmienok s vidlicami a lístkami, tmavý obrys (pripraví sa raz, z zeme sa vysúva)
  const BRANCH_N = 8, BRANCH_W = 30, BRANCH_H = 36;
  let branchArt = null;
  function branchSprites() {
    if (branchArt) return branchArt;
    return branchArt = Array.from({ length: BRANCH_N }, (_, v) => {
      const W0 = BRANCH_W, H0 = BRANCH_H, px = new Array(W0 * H0).fill(null), rnd = k => { const s = Math.sin(v * 91.7 + k * 37.3) * 43758.5; return s - Math.floor(s); };
      const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x > 0 && x < W0 - 1 && y > 0 && y < H0) px[y * W0 + x] = c; };
      const dir = v % 2 ? 1 : -1, len = 22 + rnd(1) * 10, lean = dir * (3 + rnd(2) * 5), tips = [];
      const limb = (x0, y0, dx, dy, w0) => { // vetva: od hrubého konca k tenkému, svetlo zľava
        const n = Math.ceil(Math.hypot(dx, dy) * 1.5);
        for (let i = 0; i <= n; i++) { const f = i / n, x = x0 + dx * f * (0.6 + 0.4 * f), y = y0 + dy * f, w = Math.max(1, Math.round(w0 * (1 - f * 0.8))); for (let q = 0; q < w; q++) put(x - (w - 1) / 2 + q, y, w > 1 && q === 0 ? ELF_BARK[3] : w > 2 && q === w - 1 ? ELF_BARK[1] : ELF_BARK[2]); }
        tips.push([x0 + dx, y0 + dy]);
      };
      const bx = W0 / 2 - lean * 0.4, by = H0 - 1; limb(bx, by, lean, -len, 4);
      for (let k = 0; k < 3; k++) { const f = 0.35 + k * 0.2, s = k % 2 ? dir : -dir; limb(bx + lean * f * (0.6 + 0.4 * f), by - len * f, s * (4 + rnd(5 + k) * 4), -5 - rnd(9 + k) * 4, 2); }
      tips.forEach(([x, y], k) => { if ((k + v) % 4 === 3) return; const s = x > W0 / 2 ? 1 : -1; for (const [dx, dy, c] of [[0, 0, 1], [1, 0, 2], [0, -1, 2], [1, -1, 3], [2, -1, 2], [-1, 0, 1]]) put(x + dx * s, y + dy, ELF_LEAF[c]); });
      const c = document.createElement('canvas'); c.width = W0; c.height = H0; const x = c.getContext('2d'), on = (a, b) => a >= 0 && a < W0 && b >= 0 && b < H0 && px[b * W0 + a];
      for (let b = 0; b < H0; b++) for (let a = 0; a < W0; a++) { const col = on(a, b) || (on(a - 1, b) || on(a + 1, b) || on(a, b - 1) || on(a, b + 1) ? ELF_BARK[0] : null); if (col) { x.fillStyle = col; x.fillRect(a, b, 1, 1); } }
      return c;
    });
  }
  function drawBranch(h, s) {
    const t = h.age - s.at, end = h.hold + 0.7 - h.age; if (t <= 0) return;
    const up = Math.min(1, t / 0.16), k = (up < 1 ? up : 1 + 0.12 * Math.max(0, 1 - (t - 0.16) / 0.12)) * Math.min(1, Math.max(0, end / 0.4)) * s.k; // vyrazí s malým prekmitom, na konci zalezie
    const n = Math.min(BRANCH_H, Math.round(BRANCH_H * k)); if (n < 2) return;
    g.globalAlpha = 0.6; fpx(s.x - 3, s.y - 0.5, '#2a1a10', 6, 1); fpx(s.x - 2, s.y + 0.5, '#2a1a10', 4, 0.5); g.globalAlpha = 1; // rozrytá hlina
    g.drawImage(branchSprites()[s.v], 0, 0, BRANCH_W, n, h2(s.x - BRANCH_W / 4), h2(s.y - n / 2), BRANCH_W / 2, n / 2);
  }
  // smolná veža: vyleje smolu pod seba a na hradby v okolí – zraní a zlepí (spomalí) každého na zemi pri veži alebo pri tých hradbách
  function firePitch(b) {
    const c = bCenter(b), rng = bRange(b);
    const walls = st.blds.filter(w => w.kind === 'wall' && w.hp > 0 && Math.hypot(bCenter(w).x - c.x, bCenter(w).y - c.y) <= PITCH_WALL).map(bCenter);
    const hit = st.enemies.filter(e => !e.dead && !e.d.fly && e.y >= G.gy0 + 4 && (Math.hypot(e.x - c.x, e.y - c.y) <= rng || walls.some(w => Math.hypot(e.x - w.x, e.y - w.y) <= PITCH_SPLASH)));
    if (!hit.length) return false;
    const dmg = bDmg(b), chill = 1.5 + 0.2 * (b.lvl - 1), ox = c.x, oy = tileY(b.r) + T + 1 - bsprOf('pitch', b.lvl).h + 7; // z kotla na vrchu veže
    for (const e of hit.slice(0, 10)) { // chuchvalce smoly letia po oblúku (ako jed z orkského kotla), zraní a zlepí až pri dopade
      const p = { k: 'pitch', x: ox, y: oy, sx: ox, sy: oy, tgt: e, tx: e.x, ty: e.y - e.h * 0.5, dmg, chill, spd: 120, vx: 0, vy: -1, lift: 0 };
      p.d0 = Math.hypot(p.tx - p.x, p.ty - p.y) || 1;
      st.proj.push(p);
    }
    for (let k = 0; k < 6; k++) part(ox + (Math.random() - 0.5) * 6, oy - 1, (Math.random() - 0.5) * 12, -10 - Math.random() * 12, 0.5, ['#2a1c12', '#4a3220', '#141008'][k % 3], 50); // šplechnutie z kotla
    part(ox, oy - 2, (Math.random() - 0.5) * 4, -12, 0.9, '#4a4a52', -6); // dym
    for (const e of hit.slice(10)) {
      damage(e, dmg); e.chillT = Math.max(e.chillT || 0, chill);
      for (let k = 0; k < 5; k++) part(e.x + (Math.random() - 0.5) * 8, e.y - e.h - 4 - Math.random() * 6, (Math.random() - 0.5) * 10, 10 + Math.random() * 10, 0.5, k % 3 ? '#241c14' : '#5c4a30', 60); // padajúce kvapky smoly
      part(e.x, e.y - e.h * 0.6, (Math.random() - 0.5) * 6, -14, 0.8, '#4a4a52', -6); // dym
    }
    AUDIO.play('thud');
    return true;
  }
  // otočná balista na plošine balistovej veže z PixelLabu: stred plošiny (os otáčania) v bodoch hry
  const hasTurret = b => !isTreb(b) && !isOssuary(b) && !isMirror(b) && !isSpring(b) && !!BSPR.ballistaTurret;
  // zrkadlová veža: stred zrkadla na vrchu veže (odtiaľ ide lúč)
  const mirrorAt = b => { const c = bCenter(b), spr = bsprOf('ballista', b.lvl); return { x: c.x - 0.5, y: tileY(b.r) + T + 1 - spr.h + 4.5 }; };
  const mirrorOk = (b, e) => e && !e.dead && e.y >= G.gy0 + 4 && Math.hypot(e.x - bCenter(b).x, e.y - bCenter(b).y) <= bRange(b);
  // lúč drží cieľ, kým žije a je v dosahu; nový cieľ = nepriateľ s najviac zdravím (obri, bossovia), aj letec
  function mirrorBeam(b, dt) {
    if (!mirrorOk(b, b.beamT)) {
      let best = null;
      for (const e of st.enemies) if (mirrorOk(b, e) && (!best || e.hp > best.hp)) best = e;
      if (b.beamT !== best) { b.beamT = best; b.beamTime = 0; if (best) AUDIO.play('beam'); }
    }
    if (!b.beamT) { b.cd = Math.min(b.cd, 0); return; }
    b.beamTime = (b.beamTime || 0) + dt;
    b.cd -= dt;
    if (b.cd <= 0) { b.cd = bCd(b); damage(b.beamT, bDmg(b) * mirrorMul(b)); }
  }
  const turretSprs = b => isCannon(b) && NSPR.ballistaTurret || BSPR.ballistaTurret;
  const turretAt = b => isCannon(b) ? { x: tileX(b.c) + bW(b) * T / 2 + CANNON_DX, y: tileY(b.r) + T - 1 - CANNON_BOT } : ({ x: tileX(b.c) + bW(b) * T / 2 + 0.75, y: tileY(b.r) + T + 1 - 28.5 });
  // veľké delo: chvíľu pred výstrelom si vyberie najhustejšiu skupinu na zemi (veľkí sa rátajú trojmo), plynule sa k nej otočí a až potom vystrelí
  function cannonTarget(b) {
    const c = bCenter(b), rng = bRange(b); let best = null, bs = 0;
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.y < G.gy0 + 4 || Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      let s = e === b.aimT ? 0.5 : 0; // drží sa vybraného cieľa
      for (const o of st.enemies) if (!o.dead && !o.d.fly && Math.hypot(o.x - e.x, o.y - e.y) < CANNON_DEF.R) s += bigFoe(o) ? 3 : 1;
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }
  function cannonBlast(x, y, f) { // plameň a dym z ústia dela (veľké delo aj poľné delo); f = smer 0–7
    const ux = Math.cos(f * Math.PI / 4), uy = Math.sin(f * Math.PI / 4);
    for (let k = 0; k < 16; k++) { const v = 20 + Math.random() * 55, s = (Math.random() - 0.5) * 22; part(x, y, ux * v - uy * s, uy * v + ux * s, 0.12 + Math.random() * 0.2, ['#fff7c8', '#f8d048', '#f89838'][k % 3], 0); } // plameň z hlavne
    for (let k = 0; k < 14; k++) { const v = 6 + Math.random() * 22, s = (Math.random() - 0.5) * 16; part(x + ux * 2, y + uy * 2, ux * v - uy * s, uy * v + ux * s - 5, 0.7 + Math.random() * 0.6, ['#c4cad4', '#8a8e98', '#5c606a'][k % 3], -8); } // dym
  }
  function updateCannon(b, dt) {
    b.fired = Math.max(0, (b.fired || 0) - dt); b.cd = Math.max(0, b.cd - dt); b.turnT = Math.max(0, (b.turnT || 0) - dt); b.scanT = (b.scanT || 0) - dt;
    if (b.cd > CANNON_DEF.aim) return;
    if (b.scanT <= 0 || b.aimT && b.aimT.dead) { b.scanT = 0.15; b.aimT = cannonTarget(b); }
    const e = b.aimT; if (!e) return;
    const p = turretAt(b), want = dir8(e.x - p.x, e.y - e.h * 0.5 - (p.y - 8)), f = b.face == null ? 6 : b.face, df = (want - f + 8) % 8;
    if (df) { if (b.turnT <= 0) { b.face = (f + (df <= 4 ? 1 : 7)) % 8; b.turnT = CANNON_DEF.turn; } return; }
    if (b.cd > 0 || b.turnT > 0) return;
    const m = CANNON_MUZ[f], x = p.x + m[0], y = p.y + 2 + m[1], dur = Math.max(0.3, Math.hypot(e.x - x, e.y - y) / 210);
    const go = e.attacking || e.face8 == null ? 0 : Math.min(14, (e.spd || 0) * dur), an = (e.face8 || 0) * Math.PI / 4; // mieri kúsok pred kráčajúceho
    const tx = e.x + Math.cos(an) * go, ty = e.y - 3 + Math.sin(an) * go;
    st.proj.push({ k: 'rock', arc: true, cannon: true, sx: x, sy: y, x, y, tx, ty, t: 0, dur, h: 5 + Math.hypot(tx - x, ty - y) * 0.09, dmg: bDmg(b), splash: CANNON_DEF.R });
    b.fired = 0.35; b.cd = bCd(b); b.aimT = null;
    cannonBlast(x, y, f);
    st.shake = Math.max(st.shake, 0.12); AUDIO.play('boom');
  }
  // balista: šíp letí rovno cez cieľ až na koniec dosahu a zraní každého na zemi, koho cestou prebodne
  function fireBallista(b) {
    const def = BUILD.ballista, c = bCenter(b), rng = bRange(b), tp = hasTurret(b) && turretAt(b), ox = tp ? tp.x : c.x, oy = tp ? tp.y - 3 : tileY(b.r) + T - 26;
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.y < G.gy0 + 4 || Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      const t = tileAt(e.x, e.y), v = st.dist[t.r * G.cols + t.c] || 0;
      if (v < bd) { bd = v; best = e; }
    }
    if (!best) return false;
    const dx = best.x - ox, dy = best.y - best.h * 0.5 - oy, d = Math.hypot(dx, dy) || 1;
    st.proj.push({ k: 'lance', lance: true, x: ox, y: oy, vx: dx / d, vy: dy / d, spd: def.speed, dmg: bDmg(b), trav: 0, max: rng + 24, hit: new Set() });
    if (tp) { b.face = dir8(dx, dy); b.fired = 0.25; } // balista sa natočí k cieľu a pri výstrele trhne dozadu
    AUDIO.play('lance');
    return true;
  }
  // trebuchet: balvan po vysokom oblúku do najhustejšieho zhluku pozemnej hordy v dosahu; keď nikto nie je na dosah,
  // ostreľuje najbližšiu stavbu tábora (ďaleký dostrel)
  function fireTrebuchet(b) {
    const c = bCenter(b), rng = bRange(b), sx = c.x, sy = tileY(b.r) + T - 24;
    let best = null, bn = 0;
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || e.y < G.gy0 + 4 || Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      let n = 0; for (const o of st.enemies) if (!o.dead && !o.d.fly && Math.hypot(o.x - e.x, o.y - e.y) < TREB.splash) n++;
      if (n > bn) { bn = n; best = e; }
    }
    let tx, ty, campT = null;
    if (best) { tx = best.x; ty = best.y - 3; }
    else {
      const o = campLive().filter(q => Math.hypot(q.x - c.x, q.y - c.y) <= rng).sort((a, q) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
      if (!o) return false;
      const a = campAim(o); tx = a.x; ty = a.y; campT = o;
    }
    const dist = Math.hypot(tx - sx, ty - sy);
    st.proj.push({ k: 'rock', big: true, arc: true, sx, sy, x: sx, y: sy, tx, ty, t: 0, dur: Math.max(0.7, dist / 110), h: 30 + dist * 0.35, dmg: bDmg(b), splash: TREB.splash, campT });
    b.fired = 0.9; AUDIO.play('bolt');
    return true;
  }
  // kde stojí strelec na hrubej hradbe (päta): vodorovná za cimburím, zvislá v strede chodníka (= stred vežičky, pixellab2walls.py)
  const WALL_FRONT_PX = 36; // riadok hrotov / zubov predného radu v sprite hradby (jemná kresba; pixellab2walls.py: FOOT − výška vzorky + čelo)
  const wallMask = b => (joinsV(b.c, b.r - 1) ? 1 : 0) | (joins(b.c + 1, b.r) ? 2 : 0) | (joinsV(b.c, b.r + 1) ? 4 : 0) | (joins(b.c - 1, b.r) ? 8 : 0);
  const wallNoTower = b => { const m = wallMask(b); return m === 5 || m === 10 || m === 7 || m === 11 || m === 13 || m === 14 || m === 15; }; // strelec smie na rovný úsek, T-spoj a kríženie; nie na rohy a konce s vežičkou
  const UNDEAD_WALL_DROP = [0, 1, 1, 1, 1]; // nemŕtvi: strelec na vodorovnej hradbe o kus nižšie (UW2, UW3: vysoký zadný múr – inak stojí na ňom, nie na chodníku)
  const wallDrop = wl => PLAY_RACE === 'undead' && typeof UNDEAD_WALL_ART !== 'undefined' && UNDEAD_WALL_ART.lv[wl] ? UNDEAD_WALL_DROP[wl] || 0 : 0;
  function wallFoot(b) {
    const m = wallMask(b);
    const vert = (m & 5) && !(m & 10), x0 = tileX(b.c), y0 = tileY(b.r);
    const dy = (WALL_FRONT_PX - wallFrontRel(Math.max(1, Math.min(5, b.lvl)) - 1)) / 2; // vyššia palisáda: chodník vyššie
    return vert ? { x: x0 + T / 2, y: y0 + 10, vert } : { x: x0 + T / 2, y: y0 + 8 - dy + wallDrop(Math.max(1, Math.min(5, b.lvl)) - 1), vert }; // vodorovná: päta za predným cimburím (nohy skryje)
  }
  // ľudský lukostrelec na hrubej hradbe kreslený sadou z PixelLabu v 8 smeroch (inak null)
  const archer8 = () => isOrc() ? SPR.garcher8 : isUndead() ? SPR.uarcher8 : isDesert() && SPR.rifleman8 ? SPR.rifleman8 : isElf() && SPR.earcher8 ? SPR.earcher8 : isNordic() && SPR.nxbow8 ? SPR.nxbow8 : SPR.footArcher8; // ten istý lukostrelec ako v armáde (za orkov goblin, za nemŕtvych kostlivec z PixelLabu)
  const wallArcher8 = (b, wl) => b.unit && b.unit.type === 'archer' && wallThick(wl) && archer8() || null;
  function fireWallUnit(b) {
    const u = b.unit, d = WUNIT[u.type], c = bCenter(b), wl = Math.max(1, Math.min(5, b.lvl)) - 1;
    if (wallArcher8(b, wl)) { // šíp letí z luku natočeného strelca
      const f = wallFoot(b), n = st.proj.length;
      if (!shoot(c.x, c.y, f.x, f.y - 9, uRange(u), d.proj, d.speed, uDmg(u), 0)) return false;
      if (isNordic() && d.proj === 'arrow') Object.assign(st.proj[st.proj.length - 1], { k: 'bolt', heavy: true }); // z kuše letí ťažká strela
      u.aimT = st.proj.length > n ? st.proj[st.proj.length - 1].tgt : null; u.swing = 0.25;
      return true;
    }
    return shoot(c.x, c.y, c.x, tileY(b.r) - 6, uRange(u), d.proj, d.speed, uDmg(u), 0);
  }
  // výstrel z pušky: záblesk a obláčik dymu pri hlavni smerom k cieľu
  function muzzleSmoke(u, p) {
    const dx = (p.tgt ? p.tgt.x : p.tx) - u.x, dy = (p.tgt ? p.tgt.y - 6 : p.ty) - p.y, d = Math.hypot(dx, dy) || 1, mx = u.x + dx / d * (u.gun ? 9 : 5), my = p.y + dy / d * (u.gun ? 9 : 5);
    part(mx, my, dx / d * 20, dy / d * 20, 0.08, '#fff4c0', 0); // záblesk
    for (let k = 0; k < 4; k++) part(mx, my, dx / d * 8 + (Math.random() - 0.5) * 10, -4 - Math.random() * 8, 0.5 + Math.random() * 0.3, ['#d8d0c0', '#a8a090', '#c8c0b0'][k % 3], -4); // dym
  }
  function shoot(cx, cy, ox, oy, rng, proj, speed, dmg, splash, prio) {
    const c = { x: cx, y: cy };
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || e.y < G.gy0 + 4) continue;
      if (Math.hypot(e.x - c.x, e.y - c.y) > rng) continue;
      const t = tileAt(e.x, e.y), v = (st.dist[t.r * G.cols + t.c] || 0) - (prio && prio(e) ? 1e6 : 0); // prednostné ciele
      if (v < bd) { bd = v; best = e; }
    }
    if (!best) return false;
    const p = { k: proj, x: ox, y: oy, tgt: best, tx: best.x, ty: best.y - best.h * 0.5, dmg, spd: speed, splash, vx: 0, vy: -1 };
    if (p.k === 'fire') p.tgt = null;
    st.proj.push(p);
    AUDIO.play(proj === 'farrow' ? 'arrow' : proj);
    return true;
  }

  // ---- sokoly: lietajú ponad všetko, lovia letcov, šamanov a podkopníkov; pechota na ne nedosiahne ----
  const FALCON_PRIO = e => !isUndead() && (e.d.fly || e.d.heals || e.d.sapper); // duchovia nemŕtvych nemajú prednostné ciele – idú na najbližšieho
  const falconCap = b => b.lvl;
  // ---- trpaslíci: polievka kuchára, bomby vrtuľníka, spevnené stavby ----
  function ladleStep(o, tgt, dt, heal, foe) { // naberie, zdvihne naberačku a pošle misku; vylieči až keď doletí
    const p = o.ladle || 0; o.ladle = p + dt;
    if (p < SOUP.serve && o.ladle >= SOUP.serve) { (st.soups || (st.soups = [])).push({ x: o.x, y: o.y - 11, tgt, t: 0, heal, foe }); AUDIO.play('build'); }
    if (o.ladle >= SOUP.every) o.ladle = 0;
  }
  const ladleFr = (atk, t) => atk[t < 0.45 ? 3 : t < 0.8 ? 0 : t < SOUP.serve ? 1 : 2]; // stojí, naberá, zdvihnutá naberačka, podáva
  function dropBomb(o, tgt, dmg, foe) { // spod vrtuľníka na miesto pod cieľom
    o.dropT = HELI.load; (st.hbombs || (st.hbombs = [])).push({ x: o.x, y: o.y, tx: tgt.x, ty: tgt.y, t: 0, dmg, foe });
  }
  function bombLand(b) {
    const near = (x, y, r) => Math.hypot(x - b.tx, (y - b.ty) / 0.8) <= r;
    if (b.foe) {
      for (const u of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) if (!u.dead && !u.fly && near(u.x, u.y, HELI.r)) hitUnit(u, b.dmg);
      for (const q of st.blds.slice()) if (BUILD[q.kind].hp && !TRAPS[q.kind] && st.blds.includes(q)) { const c = bCenter(q); if (near(c.x, c.y, HELI.r)) hitBuilding(q, b.dmg, null); }
      const hr = hallRect(); if (b.tx > hr.x0 - 4 && b.tx < hr.x1 + 4 && b.ty > hr.y0 - 4 && b.ty < hr.y1 + 4) hitHall(b.dmg, b.tx);
    } else for (const e of st.enemies) if (!e.dead && !e.d.fly && !e.dug && near(e.x, e.y, HELI.r + (e.d.giant ? 6 : 0))) damage(e, b.dmg);
    (st.blasts || (st.blasts = [])).push({ x: b.tx, y: b.ty, t: 0, max: 0.35, R: HELI.r * 0.7 });
    if (st.marks) st.marks.push({ x: b.tx, y: b.ty, life: 1.6, max: 1.6, scorch: true, R: HELI.r * 0.5, seed: Math.random() * 6.28 });
    for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, v = 14 + Math.random() * 34; part(b.tx, b.ty - 1, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 16, 0.25 + Math.random() * 0.3, ['#fff7c8', '#f8d048', '#f89838', '#4a4a52'][k % 4], 60); }
    AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.05);
  }
  function updateDwarfFx(dt) {
    const all = st.soldiers.concat(st.king ? [st.king] : [], st.enemies);
    for (const o of all) { if (o.dropT > 0) o.dropT -= dt; if (o.soupT > 0) { o.soupT -= dt; if (!o.dead && Math.random() < dt * 5) part(o.x + (Math.random() - 0.5) * 5, o.y - 11 - Math.random() * 3, (Math.random() - 0.5) * 3, -9, 0.6, Math.random() < 0.5 ? '#f8d8a0' : '#ffffff', -4); } } // para nad najedeným
    for (const b of st.camp ? st.blds.concat(st.camp.parts) : st.blds) if (b.hardT > 0) { // spevnená stavba sa oceľovo leskne
      b.hardT -= dt; if (Math.random() < dt * 5) { const c = b.kind && b.c != null && b.x == null ? bCenter(b) : b; part(c.x + (Math.random() - 0.5) * 12, c.y - Math.random() * 12, 0, -3, 0.35, Math.random() < 0.5 ? '#ffffff' : '#c4cad4', 0); }
    }
    for (const s of st.soups || []) {
      s.t += dt; if (s.t < SOUP.fly || s.done) continue;
      s.done = true; const o = s.tgt; if (o.dead) continue;
      s.heal(o);
      for (const q of s.foe ? st.enemies : st.soldiers.concat(st.king ? [st.king] : [])) if (!q.dead && !q.fly && !(q.d && q.d.fly) && !q.helper && !q.siege && (q === o || Math.hypot(q.x - o.x, q.y - o.y) <= SOUP.r)) q.soupT = SOUP.t;
      for (let k = 0; k < 7; k++) part(o.x + (Math.random() - 0.5) * 6, o.y - 9, (Math.random() - 0.5) * 14, -8 - Math.random() * 8, 0.5, ['#f8d8a0', '#f0a040', '#ffffff'][k % 3], -4);
    }
    if (st.soups) st.soups = st.soups.filter(s => !s.done);
    for (const b of st.hbombs || []) if ((b.t += dt) >= HELI.fall) { b.done = true; bombLand(b); }
    if (st.hbombs) st.hbombs = st.hbombs.filter(b => !b.done);
  }
  const TINY_COL = { k: '#14141a', d: '#26282f', m: '#3c3f49', l: '#787d8a', w: '#c4cad4', c: '#a85c38', b: '#86603e', n: '#553322', o: '#f0a040', y: '#f8d8a0' };
  const HBOMB_PX = ['...cc..', '..kkk..', '.kmmdk.', 'kmlmmdk', 'kmmmmdk', 'kmmmddk', '.kdddk.', '..kkk..'];
  const BOWL_PX = ['..kkkkk..', '.koyyook.', 'kbooooobk', 'kbbbbbbnk', '.kbbbnnk.', '..knnnk..', '...kkk...'];
  function drawTiny(px, x, y) { // drobný predmet v jemnej mriežke, stred v (x, y)
    const x0 = h2(x - px[0].length / 4), y0 = h2(y - px.length / 4);
    px.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { g.fillStyle = TINY_COL[r[i]]; g.fillRect(x0 + i / 2, y0 + j / 2, 0.5, 0.5); } });
  }
  function drawSoup(s) { // drevená miska s polievkou letí oblúkom
    const p = Math.min(1, s.t / SOUP.fly), x = h2(s.x + (s.tgt.x - s.x) * p), y = h2(s.y + (s.tgt.y - 9 - s.y) * p - Math.sin(p * Math.PI) * 7);
    drawTiny(BOWL_PX, x, y);
  }
  function drawHBomb(b) { // čierna bomba padá na svoj tieň
    const p = Math.min(1, b.t / HELI.fall), gx = b.x + (b.tx - b.x) * p, gy = b.y + (b.ty - b.y) * p, x = h2(gx), y = h2(gy - (HELI.alt + 4) * (1 - p * p) - 2);
    shadow(gx, gy + 1, 2);
    drawTiny(HBOMB_PX, x, y);
  }
  function drawHeli(o, set, time, ph) { // vrtuľník letí vyššie než vtáky; po zhodení bomby nadskočí a chvíľu je bez nej
    falconFrame(o, time, set);
    if (o.tgt && !o.tgt.dead && Math.hypot(o.tgt.x - o.x, o.tgt.y - o.y) > 6) o.face8 = dir8(o.tgt.x - o.x, o.tgt.y - o.y);
    const v = set[o.face8 == null ? 2 : o.face8], empty = o.dropT > 0, q = empty ? HELI.load - o.dropT : 9, hop = q < 0.3 ? Math.sin(q / 0.3 * Math.PI) * 2.5 : 0;
    const fr = (empty ? v.atk : v.walk)[Math.floor(time * 18 + ph * 1.7) % 4], x = Math.round((o.x - fr.w / 2) * 2) / 2, y = Math.round((o.y - HELI.alt - hop - fr.h + Math.sin(time * 4 + ph) * 1.2) * 2) / 2;
    shadow(o.x, o.y + 1, 6);
    g.drawImage(o.flash > 0 ? hitSpr(fr) : fr.c, x, y, fr.w, fr.h);
    if (!(o.flash > 0)) drawInfGlow(fr, x, y, time, ph);
  }
  function updateHeli(u, dt) { // ide nad najbližšieho nepriateľa (prednostne liečiteľa a podkopníka) a zhodí bombu; letcov ostreľuje priamo, až keď na zemi nik nie je
    if (u.tgt && (u.tgt.dead || !st.enemies.includes(u.tgt) || u.tgt.dug || (u.retarget -= dt) <= 0)) u.tgt = null;
    if (!u.tgt) {
      let best = null, bd = 1e9;
      const taken = new Map(); for (const o of st.soldiers) if (o.fly && o !== u && !o.dead && o.tgt) taken.set(o.tgt, (taken.get(o.tgt) || 0) + 1);
      for (const e of st.enemies) {
        if (e.dead || e.dug || e.y < G.gy0 + 4 || masonFar(e, u.x, u.y)) continue;
        const d = Math.hypot(e.x - u.x, e.y - u.y) + 24 * (taken.get(e) || 0) + (e.d.fly ? 1e4 : 0) - (e.d.heals || e.d.sapper ? 60 : 0);
        if (d < bd) { bd = d; best = e; }
      }
      u.tgt = best; u.retarget = 1.5;
    }
    const t = u.tgt;
    if (!t) { const c = u.home && st.blds.includes(u.home) ? bCenter(u.home) : { x: G.hallCx, y: G.hallTop }, a = performance.now() / 1100 + u.slot; moveTo(u, c.x + Math.cos(a) * 14, c.y - 8 + Math.sin(a) * 6, u.spd * 0.6, dt); return; }
    const a = u.slot * 2.39996, tx = t.x + Math.cos(a) * 9, ty = t.y + Math.sin(a) * 6; // každý z inej strany, stroje sa neprekrývajú
    if (Math.hypot(tx - u.x, ty - u.y) > 3) moveTo(u, tx, ty, u.spd, dt);
    if (u.cd > 0 || Math.hypot(t.x - u.x, t.y - u.y) > 13) return;
    u.cd = HELI.cd * rageMul(u);
    if (t.d.fly) { u.dropT = HELI.load; damage(t, u.dmg * HELI.dmg); AUDIO.play('hit'); } else dropBomb(u, t, u.dmg * HELI.dmg, false);
  }
  const falconHp = b => (isNordic() ? HELI.hp : 1) * 22 * lvlMul(b, 0.3) * (1 + 0.05 * perk('drill'));
  const falconDmg = b => 5 * lvlMul(b, 0.35) * (1 + 0.05 * perk('drill'));
  function updateFalconry(b, dt) {
    const n = squadDue(b, dt, Math.max(4, 8 - 0.8 * (b.lvl - 1)), falconCap(b));
    if (!n) return;
    const c = bCenter(b), hp = falconHp(b);
    for (let i = 0; i < n; i++) st.soldiers.push({ home: b, fly: true, rage5: bloodRage(b), x: c.x + squadDx(i, n), y: tileY(b.r) + 4, hp, max: hp, dmg: falconDmg(b) * topMul(b), spd: isNordic() ? HELI.spd : 52, gold: goldArmor(b), cd: 0.3, tgt: null, anim: Math.random() * 2, flash: 0, dead: false, slot: st.soldierN++ });
    for (let k = 0; k < 5; k++) part(c.x, tileY(b.r), (Math.random() - 0.5) * 20, -Math.random() * 20, 0.4, '#d8c0a0', 20);
  }
  function updateFalcon(u, dt) {
    u.flash = Math.max(0, u.flash - dt); u.cd = Math.max(0, u.cd - dt); u.swing = Math.max(0, (u.swing || 0) - dt);
    u.anim += dt * 9;
    if (isNordic() && !u.hexbat) { updateHeli(u, dt); return; }
    if (u.tgt && (u.tgt.dead || (!FALCON_PRIO(u.tgt) && u.retarget-- <= 0))) u.tgt = null;
    if (!u.tgt || !FALCON_PRIO(u.tgt)) { // prednostný cieľ kdekoľvek na bojisku, inak najbližší nepriateľ
      let best = null, bd = 1e9, bestP = false;
      const claim = new Map(); for (const o of st.soldiers) if (o.fly && o !== u && !o.dead && o.tgt) claim.set(o.tgt, (claim.get(o.tgt) || 0) + 1);
      for (const e of st.enemies) {
        if (e.dead || e.y < G.gy0 + 4 || masonFar(e, u.x, u.y)) continue;
        const p = !!FALCON_PRIO(e), d = Math.hypot(e.x - u.x, e.y - u.y) + 18 * (claim.get(e) || 0); // cieľ, na ktorý už letia iní, je „ďalej“ – kŕdeľ sa rozdelí
        if ((p && !bestP) || (p === bestP && d < bd)) { best = e; bd = d; bestP = p; }
      }
      if (best) { u.tgt = best; u.retarget = 30; }
    }
    const t = u.tgt;
    if (t) {
      const a = u.slot * 2.39996, tx = t.x + Math.cos(a) * 4, ty = t.y - (t.d.fly ? 0 : 4) + Math.sin(a) * 2.5; // každý útočí z inej strany cieľa, nie z jedného bodu
      if (Math.hypot(tx - u.x, ty - u.y) > 3 && Math.hypot(t.x - u.x, t.y - (t.d.fly ? 0 : 4) - u.y) > 3) { moveTo(u, tx, ty, u.spd, dt); return; }
      if (u.cd <= 0) { u.cd = 0.8; u.swing = isUndead() ? 0.32 : 0.15; strikeLater(u, isUndead() ? 0.12 : STRIKE.lag, () => { if (t.dead) return; AUDIO.play('hit'); damage(t, u.dmg * (t.d.fly ? 2 : 1)); if (isElf()) swarmBite(u, t); }); } // netopiere roztrhá
      return;
    }
    // nič na love: krúži nad svojou sokoliarňou
    const c = (u.home && st.blds.includes(u.home) ? bCenter(u.home) : { x: G.hallCx, y: G.hallTop });
    const a = performance.now() / 700 + u.slot;
    moveTo(u, c.x + Math.cos(a) * 12, c.y - 10 + Math.sin(a) * 5, u.spd * 0.6, dt);
  }
  // sokol z PixelLabu: natočí sa do smeru letu, mávanie krídlami (5 snímok); nad cieľom pri útoku krídla zloží
  // sokol (falcon-art.js) aj netopier (bat-art.js, mává rýchlejšie) – obe kresby z tools/*_art.py; atk = snímka útoku (napriahnutie 0, výpad s hryznutím 1)
  function falconFrame(o, time, set, atk) {
    set = set || SPR.falcon8;
    const dx = o.x - (o._fx == null ? o.x : o._fx), dy = o.y - (o._fy == null ? o.y : o._fy);
    o._fx = o.x; o._fy = o.y;
    if (Math.hypot(dx, dy) > 0.05) o.face8 = dir8(dx, dy);
    const v = set[o.face8 == null ? 2 : o.face8];
    if (atk != null && v.atk) return v.atk[atk];
    return v.walk[Math.floor(time * (set === SPR.bat8 ? 15 : set === SPR.ughost8 ? 7 : set === SPR.dspider8 ? 14 : 10) + (o.slot || o.ph || 0) * 1.7) % v.walk.length];
  }
  // netopier v jemnej kresbe (hráčov za orkov, zakliaty nepriateľ, nepriateľ za ľudí): tieň pod ním, mávanie, pri útoku výpad
  // roj múch: 1–3 muchy (podľa zdravia) krúžia okolo stredu, každá iná fáza mávania; pri útoku výpad všetkých
  function drawSwarm(e, time) {
    const set = SPR.fly8, n = Math.max(1, Math.ceil(3 * e.hp / e.max));
    const dx = e.x - (e._fx == null ? e.x : e._fx), dy = e.y - (e._fy == null ? e.y : e._fy);
    e._fx = e.x; e._fy = e.y;
    if (Math.hypot(dx, dy) > 0.05) e.face8 = dir8(dx, dy);
    if (e.lunge > 0 && e.aimP) e.face8 = dir8(e.aimP.x - e.x, e.aimP.y - e.y);
    const v = set[e.face8 == null ? 2 : e.face8], ph = e.ph || 0;
    shadow(e.x, e.y + 2, 3 + n);
    for (let k = 0; k < n; k++) {
      const a = ph + k * 2.09 + time * 2.4 + Math.sin(time * 4.2 + k * 2) * 0.6, r = n > 1 ? 8 + Math.sin(time * 4.3 + k * 1.7) * 2 : 0;
      const fr = e.lunge > 0 ? v.atk[e.lunge > 0.075 ? 1 : 2] : e.attacking && e.atk < 0.3 ? v.atk[0] : v.walk[Math.floor(time * 20 + k * 1.3 + ph) % v.walk.length];
      const x = e.x + Math.cos(a) * r, y = e.y - 4 + Math.sin(a) * r * 0.75 + Math.sin(time * 6 + k + ph) * 1.2;
      g.drawImage(e.flash > 0 ? hitSpr(fr) : fr.c, Math.round((x - fr.w / 2) * 2) / 2, Math.round((y - fr.h) * 2) / 2, fr.w, fr.h);
    }
  }
  function drawBat8(o, fr, time, ph) {
    shadow(o.x, o.y + 2, 3);
    g.drawImage(o.flash > 0 ? hitSpr(fr) : fr.c, Math.round((o.x - fr.w / 2) * 2) / 2, Math.round((o.y - 3 - fr.h + Math.sin(time * 6 + ph) * 1.5) * 2) / 2, fr.w, fr.h);
  }
  function drawGhost8(u, time) { // duch: trhaný let, pri útoku výpad so zábleskom pazúrov (snímka 1), tesne pred ním napriahnutie (0); jemne priesvitný
    const fr = falconFrame(u, time, SPR.ughost8, u.swing > 0 ? (u.swing > 0.16 ? 1 : 2) : u.tgt && !u.tgt.dead && Math.hypot(u.tgt.x - u.x, u.tgt.y - u.y) < 10 && u.cd < 0.2 ? 0 : null);
    g.globalAlpha = 0.88; drawBat8(u, fr, time, u.slot); g.globalAlpha = 1;
  }
  function drawFalcon(u, time) {
    if (u.rage5) drawRage5(u.x, u.y + 2, time, u.slot, 4); // netopier: aura na zemi pod ním (menšia)
    const bob = Math.sin(time * 5 + u.slot) * 1.5;
    if (isElf() && !u.hexbat) { drawElfSwarm(u, time); return; } // roj fialových svetlušiek
    if (isUndead() && !u.hexbat && SPR.ughost8) { drawGhost8(u, time); return; } // duch z kolumbária
    if (isNordic() && !u.hexbat && SPR.nheli8) { drawHeli(u, (u.gold && SPR.nheliG8) || SPR.nheli8, time, u.slot); return; } // trpasličí vrtuľník
    if (!isOrc() && !u.hexbat) { drawBat8(u, falconFrame(u, time, SPR.falcon8, u.swing > 0 ? 1 : null), time, u.slot); return; } // sokol (falcon-art.js): pri útoku zásah pazúrmi
    if (SPR.bat8) { drawBat8(u, falconFrame(u, time, SPR.bat8, u.swing > 0 ? 1 : null), time, u.slot); return; } // netopier (za orkov aj zakliaty nepriateľ)
    const fr = SPR[isOrc() ? 'bat' : 'falcon'][Math.floor(u.anim) % 2];
    shadow(u.x, u.y + 2, 3);
    g.drawImage(u.flash > 0 ? fr.f : fr.c, Math.round(u.x - fr.w / 2), Math.round(u.y - 14 + bob - (u.swing > 0 ? -3 : 0)));
  }

  // strelnica vyšle oddiel lukostrelcov naraz (archerCap), ďalší až keď padnú všetci
  function updateRange(b, dt) {
    const n = squadDue(b, dt, archerEvery(b), archerCap(b));
    for (let i = 0; i < n; i++) spawnArcher(b, false, n > 1 ? squadDx(i, n) : (Math.random() - 0.5) * 6);
  }
  function spawnArcher(b, extra, dx) {
    const c = bCenter(b), hp = archerHp(b) * (isElf() ? ELF_ARCHER.hp : isNordic() ? DWARF.bowHp : 1);
    st.soldiers.push({ home: b, archer: true, extra, gold: goldArmor(b), rage5: bloodRage(b), x: c.x + 1 + (dx || 0), y: tileY(b.r) + T + 1, hp, max: hp, dmg: archerDmg(b) * topMul(b), spd: (isNordic() ? DWARF.bowSpd : 24) * (0.9 + Math.random() * 0.2), spr: 'footArcher', cd: 0.3 + Math.random() * 0.5, tgt: null, anim: Math.random() * 4, jx: (Math.random() - 0.5) * 2.4, jy: (Math.random() - 0.5) * 1.6, flash: 0, dead: false, slot: st.soldierN++ });
    for (let k = 0; k < 4; k++) part(c.x, tileY(b.r) + T, (Math.random() - 0.5) * 20, -Math.random() * 10, 0.3, '#c6a272', 40);
  }
  // ---- formácie: lukostrelci stoja v rade vedľa seba, pešiaci pochodujú v šíkoch –
  // rytieri vpredu, kopijníci za nimi, jazdci na krídlach. Šík sa posúva plynulo za najbližšou hordou
  // a pešiak vybehne z radu až keď má nepriateľa nablízku (alebo keď sa šík s hordou zrazil).
  const FORM_ROW = 9, FORM_MAX = 8, FORM_SPD = 20, ENGAGE = 36, CLASH = 70, ARC_STEP = 14, ARC_OVER = 10, ARC_SPD = 20; // ARC_SPD pomalšie ako chôdza lukostrelca (24) – rad nezaostane
  // prepínač armády: útok = šík ide oproti horde a voľní vojaci búrajú tábor; obrana = šík drží miesto pred zónou
  const armyAttacks = () => st.stance !== 'defend';
  const HOLD_REACH = 22; // v obrane vojak (aj jazdec) vyrazí zo šíku len na nepriateľa takto blízko svojho miesta
  // ...no keď sa horda pri šíku už bije so spolubojovníkom, pridajú sa aj susedia do takejto vzdialenosti od svojho miesta
  // (po boji sa vrátia na miesto) – inak by väčšina šíku len prizerala, ako bojuje pár vojakov v strede
  const HOLD_HELP = 52;
  const RIDER_HOLD = 70; // v obrane jazdec (kôň, vlk) vyrazí zo svojho miesta na krídle skôr – na nepriateľa do takejto vzdialenosti, potom sa vráti
  const formGap = () => isNordic() ? 13 : 10; // trpaslíci sú širší – v rade stoja ďalej od seba
  const formLeft = () => G.gx0 + 6, formRight = () => G.gx0 + G.cols * T - 6;
  const formPer = () => Math.max(1, Math.min(FORM_MAX, Math.floor((formRight() - formLeft()) / formGap()) + 1));
  // n miest v radoch so stredom cx: predný rad na y, ďalšie rady za ním (k radnici), každý druhý posunutý o pol medzery
  function formSlots(n, cx, y) {
    const per = formPer(), out = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / per), inRow = Math.min(per, n - row * per), k = i - row * per, half = (inRow - 1) / 2 * formGap();
      const c = Math.max(formLeft() + half, Math.min(formRight() - half, cx));
      out.push({ x: Math.max(formLeft(), Math.min(formRight(), c + (k - (inRow - 1) / 2) * formGap() + (row % 2 ? formGap() / 2 : 0))), y: y + row * FORM_ROW });
    }
    return out;
  }
  const formRows = n => Math.ceil(n / formPer());
  // jednotky aj miesta zoradí zľava doprava a spáruje – nikto nekríži cestu susedovi
  function assignSlots(us, slots) {
    const a = us.slice().sort((p, q) => p.x - q.x || p.slot - q.slot), b = slots.slice().sort((p, q) => p.x - q.x || p.y - q.y);
    a.forEach((u, i) => { u.fslot = b[i]; });
  }
  // miesto v šíku, ktoré padne do hradby (či radnice), sa posunie na najbližšie priechodné políčko – radšej dozadu k zóne
  function passSlot(sl) {
    if (!sl) return sl;
    const t = tileAt(sl.x, sl.y);
    if (knightPass(t.c, t.r)) return sl;
    const ox = sl.x - tileX(t.c), oy = sl.y - tileY(t.r);
    for (let d = 1; d <= 3; d++) for (const [dc, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const c = t.c + dc * d, r = t.r + dr * d;
      if (c >= 0 && r >= 0 && c < G.cols && r < G.rows && knightPass(c, r)) return { x: tileX(c) + ox, y: tileY(r) + oy };
    }
    return sl;
  }
  // plynulý posun bodu šíku k cieľu (šík pochoduje, neskáče)
  function stepAnchor(a, tx, ty, dt, spd) {
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), s = Math.min(d, (spd || FORM_SPD) * dt);
    if (d > 0.01) { a.x += dx / d * s; a.y += dy / d * s; }
  }
  function nearestFoe(x, y, fly) {
    let best = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || e.y <= G.gy0 + 4 || (e.d.fly && !fly) || masonFar(e, x, y)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // rozmiestni šíky (pešiaci + lukostrelci); volá sa raz za snímku
  // obrana: posledný rad (lukostrelci, bez nich zadný rad pešiakov) stojí 2 stavebné políčka nad najvyššou stavbou
  // (bez stavieb na hornom okraji zóny)
  function defLineY() {
    let r = null;
    for (const b of st.blds) if ((r == null || b.r < r) && inZone(b.c, b.r)) r = b.r; // bane na rude za zónou šík nepresúvajú dopredu (horda by prešla popri ňom)
    return r == null ? tileY(zoneTopRow()) + 2 : Math.max(G.gy0 + 24, tileY(r - 2) + T / 2);
  }
  function updateFormations(dt, musterY) {
    const cx = G.gx0 + G.cols * T / 2;
    if (!st.form) st.form = { inf: { x: cx, y: musterY }, arc: { x: cx, y: musterY + 16 }, contact: false };
    const F = st.form;
    const live = st.soldiers.filter(s => !s.dead && !s.fly && !s.helper && !s.siege && !s.skel);
    const archers = live.filter(s => s.archer);
    let infBack = musterY;
    {
      const knights = live.filter(s => s.ktype === 'knight' || s.ktype === 'gob'), spears = live.filter(s => s.ktype === 'spear'), riders = live.filter(s => s.ktype === 'rider');
      // šík ide oproti najbližšej pozemnej horde, no nie hlbšie než k zhromaždisku pred zónou
      const th = nearestFoe(F.inf.x, F.inf.y, false);
      const atk = armyAttacks(), cp = th || !atk ? null : nearestCampPart(F.inf.x, F.inf.y);
      const pl = st.formPlan || {}, kN = Math.max(knights.length, pl.knight || 0), sN = Math.max(spears.length, pl.spear || 0);
      if (!atk) { // obrana: celý šík sa poskladá dopredu od posledného radu, ktorý stojí 2 políčka nad najvyššou stavbou; stojí pevne
        const back = defLineY(), iRows = formRows(kN) + formRows(sN);
        const aN = archers.length ? Math.max(archers.length, st.arcPlan || 0) : 0; F.arcN = aN; // podľa miest v rade – padlý lukostrelec rad neposunie
        F.arcY = back - Math.max(0, formRows(aN) - 1) * FORM_ROW;
        stepAnchor(F.inf, cx, aN ? F.arcY - 10 - iRows * FORM_ROW : back - Math.max(0, iRows - 1) * FORM_ROW, dt);
      }
      else if (th) stepAnchor(F.inf, th.x, Math.max(G.gy0 + 24, Math.min(musterY, th.y + 18)), dt);
      else if (cp) stepAnchor(F.inf, cp.x, cp.y + 16, dt); // horda nikde – šík sa presunie k táboru
      else stepAnchor(F.inf, cx, musterY, dt);
      let front;
      if (atk) F.hold = {}; // v útoku pevné miesta neplatia
      const kRows = formRows(atk ? knights.length : kN);
      if (atk) {
        front = formSlots(knights.length, F.inf.x, F.inf.y);
        assignSlots(knights, front);
        assignSlots(spears, formSlots(spears.length, F.inf.x, F.inf.y + kRows * FORM_ROW));
      } else { // obrana: každý drží svoje miesto, rady majú od začiatku vlny plnú veľkosť
        front = holdGroup('knight', knights, kN, F.inf.x, F.inf.y);
        holdGroup('spear', spears, sN, F.inf.x, F.inf.y + kRows * FORM_ROW);
      }
      // jazdci na krídlach predného radu
      const xs = front.length ? front.map(p => p.x) : [F.inf.x];
      const l = Math.min(...xs), r = Math.max(...xs), rs = riders.slice().sort((p, q) => p.x - q.x), nl = Math.ceil(rs.length / 2);
      if (!atk) { // obrana: jazdci majú pevné miesta na krídlach (podľa plánu) a držia si ich
        const rN = Math.max(rs.length, pl.rider || 0), hl = Math.ceil(rN / 2), wing = [];
        for (let i = 0; i < rN; i++) { const left = i < hl, k = left ? hl - 1 - i : i - hl; wing.push({ x: Math.max(formLeft(), Math.min(formRight(), left ? l - formGap() * (k + 1) : r + formGap() * (k + 1))), y: F.inf.y + (k % 2) * 4 }); }
        holdGroup('rider', riders, rN, 0, 0, wing);
      } else rs.forEach((u, i) => {
        const left = i < nl, k = left ? nl - 1 - i : i - nl;
        const x = left ? l - formGap() * (k + 1) : r + formGap() * (k + 1);
        u.fslot = { x: Math.max(formLeft(), Math.min(formRight(), x)), y: F.inf.y + (k % 2) * 4 };
      });
      infBack = F.inf.y + (kRows + formRows(atk ? spears.length : sN)) * FORM_ROW;
      if (atk) for (const u of knights.concat(spears, riders)) u.fslot = passSlot(u.fslot);
      // zrazil sa šík s hordou? potom sa pešiaci pustia aj do nepriateľov o kus ďalej
      F.contact = live.some(s => s.ktype && s.tgt && !s.tgt.dead && Math.hypot(s.tgt.x - s.x, s.tgt.y - s.y) < 14);
    }
    // lukostrelci: v útoku rad na dostrel od najbližšieho nepriateľa (aj letca), vždy za pešiakmi
    if (archers.length && !armyAttacks()) holdArchers(archers, cx, F.arcY, dt); // posledný rad, hneď za šíkom
    else if (archers.length) {
      for (const u of archers) u.hs = null;
      // útok: rad stojí tesne za pešiakmi a ide s nimi – pred hordou necúva (inak by opustil útočiace jednotky), ustúpi len s nimi
      let tx = cx, ty = Math.max(G.gy0 + 30, infBack + 10);
      const th = nearestFoe(F.arc.x, F.arc.y, false), cp = th ? null : nearestCampPart(F.arc.x, F.arc.y); // rad sa riadi pozemnou hordou – za letcami (sokoly, netopiere) necúva, na tie sa len otočí a strieľa, kým sú na dostrel (zvyšok vybavia veže)
      if (th) tx = cx + (th.x - cx) * 0.4; // do strán len kúsok – dostrel stačí, rad nebehá za každým nepriateľom
      else if (cp) { tx = cp.x; ty = Math.min(ty + 2, cp.y + archReach() - 12); } // horda nikde – za pešiakmi pri tábore (na dostrel od neho)
      // presun po krokoch (aj do strán a dopredu): rad stojí a strieľa; až keď je jeho cieľové miesto o ARC_STEP ďalej, presunie sa naraz
      // (lukostrelci sklonia luk, otočia sa a prejdú, potom sa zas otočia k horde) – plynulý posun by ich nechal kĺzať či cúvať so zameraným lukom
      const far = Math.hypot(tx - F.arc.x, ty - F.arc.y);
      // pri ústupe (rozhodne sa na začiatku presunu) odstúpi o kus ďalej, aby ďalší ústup prišiel neskôr – viac času strieľať
      if (!F.arcMove && far >= ARC_STEP) { F.arcMove = true; F.arcOver = ty > F.arc.y + ARC_STEP / 2 ? ARC_OVER : 0; }
      if (F.arcMove) ty += F.arcOver || 0;
      if (F.arcMove && Math.hypot(tx - F.arc.x, ty - F.arc.y) < 1) F.arcMove = false;
      if (!F.arcMove) { tx = F.arc.x; ty = F.arc.y; }
      stepAnchor(F.arc, tx, ty, dt, ARC_SPD);
      assignSlots(archers, formSlots(archers.length, F.arc.x, F.arc.y));
      for (const u of archers) u.fslot = passSlot(u.fslot);
    }
    F.rearY = Math.max(infBack, ...archers.map(u => u.fslot ? u.fslot.y : u.y)); // zadný okraj armády – za ním sa držia liečitelia
    if (!armyAttacks()) { // obrana: liečitelia majú pevné miesta v rade za lukostrelcami
      const ms = st.soldiers.filter(s => s.helper === 'chapel' && !s.dead);
      if (ms.length) holdGroup('monk', ms, Math.max(ms.length, (st.formPlan || {}).monk || 0), cx, F.rearY + 12);
    }
  }
  // obrana: skupina (rytieri, kopijníci, jazdci, lukostrelci, liečitelia) má n pevných miest; každý drží svoje (u.hs) –
  // po padlom ostane medzera, ktorú zaplní nový; preskupí sa len, keď sa zmení počet miest. pre = hotové miesta (jazda na krídlach)
  function holdGroup(name, units, n, x, y, pre) {
    const F = st.form, H = (F.hold = F.hold || {})[name] || (F.hold[name] = {});
    n = Math.max(n, units.length);
    const key = pre ? pre.map(p => Math.round(p.x) + ',' + Math.round(p.y)).join(';') : Math.round(x) + ',' + Math.round(y) + ',' + n;
    if (H.key !== key) {
      const same = H.slots && H.slots.length === n; // posun celého radu: každý si drží svoje miesto
      H.key = key; H.slots = (pre || formSlots(n, x, y)).map(passSlot);
      if (!same) for (const u of units) u.hs = null;
    }
    const used = new Set();
    for (const u of units) { if (u.hs != null && u.hs < H.slots.length && !used.has(u.hs)) used.add(u.hs); else u.hs = null; }
    for (const u of units) if (u.hs == null) { // nový: najbližšie voľné miesto
      let bi = 0, bd = 1e9;
      H.slots.forEach((p, i) => { const d = Math.hypot(p.x - u.x, p.y - u.y); if (!used.has(i) && d < bd) { bd = d; bi = i; } });
      u.hs = bi; used.add(bi);
    }
    for (const u of units) u.fslot = H.slots[u.hs];
    return H.slots;
  }
  // obrana: rad lukostrelcov stojí pevne za šíkom (nejde za hordou) a každý drží svoje miesto – po padlom ostane medzera,
  // ktorú zaplní až nový lukostrelec; rad sa celý preskupí, len keď lukostrelcov pribudne viac, než je miest.
  // Strieľa len ten, kto má niekoho na dostrel (updateArcher).
  function holdArchers(archers, cx, ty, dt) {
    stepAnchor(st.form.arc, cx, ty, dt);
    holdGroup('arc', archers, st.form.arcN || 0, st.form.arc.x, st.form.arc.y);
  }

  // lukostrelci a obliehacie stroje cúvajú (smerom k radnici) o polovicu pomalšie, než idú dopredu
  const backMul = (u, x, y) => { const dy = y - u.y, d = Math.hypot(x - u.x, dy); return d > 0.5 && dy > d * 0.3 ? 0.5 : 1; };
  // lukostrelec: drží svoje miesto v rade a strieľa na hordu v dosahu (aj počas presunu)
  // pokrik: jednotky a hrdina sú rýchlejší a silnejší (lukostrelci strieľajú rýchlejšie a silnejšie)
  const CRY_SPD = 1.5, CRY_DMG = 1.8;
  function twinArrow(u, p) { // elf: každý tretí výstrel sú dva šípy – druhý letí na iného nepriateľa v dosahu, inak na toho istého
    u.shots = (u.shots || 0) + 1;
    if (u.shots % ELF_ARCHER.twin) return;
    let o = null, bd = 1e9;
    for (const e of st.enemies) {
      if (e.dead || e === p.tgt || e.y < G.gy0 + 4 || Math.hypot(e.x - u.x, e.y - u.y) > archReach()) continue;
      const d = Math.hypot(e.x - p.tgt.x, e.y - p.tgt.y);
      if (d < bd) { bd = d; o = e; }
    }
    o = o || p.tgt;
    st.proj.splice(st.proj.length - 1, 0, Object.assign({}, p, { x: p.x + 2.5, y: p.y - 2.5, tgt: o, tx: o.x, ty: o.y - o.h * 0.5 })); // pred prvý šíp: ten ostáva posledný (podľa neho sa strelec natočí)
  }
  function updateArcher(u, dt) {
    u.flash = Math.max(0, u.flash - dt);
    u.cd = Math.max(0, u.cd - dt);
    u.swing = Math.max(0, (u.swing || 0) - dt);
    let near = false, nd = 1e9;
    const prev = u.aimT;
    u.aimT = null; // na koho mieri (natočí sa k nemu a napne luk)
    { // presun na miesto v rade (aj do strán): sklonený luk, otočí sa a ide normálnou chôdzou – nekĺže ani necúva so zameraným lukom;
      // kým sa celý rad presúva, ide stále (inak by striedal chôdzu a mierenie); drobné dorovnanie (pod 3 body) ostane pri mierení
      const sl = u.fslot, d = sl ? Math.hypot(sl.x + (u.jx || 0) - u.x, sl.y + (u.jy || 0) - u.y) : 0;
      const lineMove = armyAttacks() && st.form && st.form.arcMove;
      u.retreat = lineMove ? u.retreat || d > 0.5 : d > (u.retreat ? 1.2 : 3); // koniec presunu nad hranicou pohybu (1) – inak by uviazol 0,8–1 bod od miesta v presune a nestrieľal
      // poistka: kto sa k miestu nedostane (hradba, tlačenica), po sekunde bez pokroku chvíľu stojí a strieľa
      if (u.noRepos > 0) { u.noRepos -= dt; u.retreat = false; }
      else if (u.retreat) {
        u.repT = (u.repT || 0) + dt;
        if (u.repD == null) u.repD = d;
        if (u.repT >= 1) { if (d > 3 && d > u.repD - 2) u.noRepos = 1.5; u.repT = 0; u.repD = d; } // pri presune radu ide s ním (d malé) – to nie je zaseknutie
      } else { u.repT = 0; u.repD = null; }
      // kto ide na miesto v rade (aj čerstvo zo strelnice), zastaví a strieľa, len čo má hordu na dostrel – nejde cez melu až k nej
      // a nestrieľa zblízka; na miesto dôjde, keď je po nej (pri presune celého radu v útoku ide s radom)
      if (u.retreat && !lineMove && st.enemies.some(e => !e.dead && e.y > G.gy0 + 4 && Math.hypot(e.x - u.x, e.y - u.y) <= archReach())) u.retreat = false;
    }
    if (!u.retreat) for (const e of st.enemies) {
      if (e.dead || e.y <= G.gy0 + 4) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d <= archReach()) { near = true; if (d < nd) { nd = d; u.aimT = e; } }
    }
    // drží si cieľ, kým žije a je v dosahu – inak by sa pri viacerých nepriateľoch otáčal z jedného na druhého a blikal
    if (near && prev && prev.d && !prev.dead && prev.y > G.gy0 + 4 && Math.hypot(prev.x - u.x, prev.y - u.y) <= archReach()) u.aimT = prev;
    const xbow = isNordic(), shotK = xbow ? 'bolt' : isDesert() ? 'bullet' : 'arrow', shotV = xbow ? CROSSBOW_DEF.speed : isDesert() ? 380 : 180, gun = isDesert(); // púštni strelci strieľajú z pušky: guľka (rýchla, priama) namiesto šípu
    if (near && u.cd <= 0 && shoot(u.x, u.y, u.x, u.y - 9, archReach(), shotK, shotV, u.dmg * (st.cryT > 0 ? cryDmg() : 1), 0, ARCHER_PRIO)) {
      if (gun) muzzleSmoke(u, st.proj[st.proj.length - 1]);
      u.cd = archCd() / (st.cryT > 0 ? CRY_SPD : 1) * rageMul(u); u.swing = 0.1;
      if (xbow) { const p = st.proj[st.proj.length - 1]; p.heavy = true; p.pierce = DWARF.pierce; } // strela preletí aj do ďalšieho za ním
      if (isElf()) twinArrow(u, st.proj[st.proj.length - 1]);
      u.aimT = st.proj[st.proj.length - 1].tgt || u.aimT; // vystrelil na prednostný cieľ – k nemu sa otočí
    }
    else if (!near && !u.retreat) { // nikto z hordy v dosahu – strieľa na stavbu tábora, ak na ňu dostrelí
      const o = nearestCampPart(u.x, u.y);
      if (o && Math.hypot(o.x - u.x, o.y - u.y) <= archReach()) u.aimT = campAim(o);
      if (u.cd <= 0 && o && Math.hypot(o.x - u.x, o.y - u.y) <= archReach()) {
        const a = campAim(o);
        st.proj.push({ k: shotK, heavy: xbow, x: u.x, y: u.y - 9, tgt: null, tx: a.x + (Math.random() - 0.5) * 6, ty: a.y, dmg: u.dmg * (st.cryT > 0 ? cryDmg() : 1), spd: shotV, splash: 0, vx: 0, vy: -1, campT: o });
        if (gun) muzzleSmoke(u, st.proj[st.proj.length - 1]);
        u.cd = archCd() / (st.cryT > 0 ? CRY_SPD : 1) * rageMul(u); u.swing = 0.1; AUDIO.play(shotK);
      }
    }
    // ide na svoje miesto v rade; kto mieri, stojí (drobná odchýlka pod 3 body počká – inak by kĺzal so zameraným lukom),
    // väčšiu odchýlku prejde ako presun (u.retreat: sklonený luk, chôdza)
    // obrana: horda prenikla za rad (k stavbám a hradu) a nikto iný nie je na dostrel – lukostrelec podíde k nej, kým nedostrelí
    // (inak by stál v rade a díval sa, ako mu búra hrad); keď je po nej, vráti sa na svoje miesto
    if (!near && !armyAttacks() && st.form && st.form.arcY != null) {
      let th = null, td = 1e9;
      for (const e of st.enemies) { if (e.dead || e.y <= st.form.arcY + 10) continue; const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < td) { td = d; th = e; } }
      if (th) { u.retreat = false; moveKnight(u, th.x, th.y, (u.spd || 24) * waterMul(u), dt); return; }
    }
    const sl0 = u.fslot;
    if (!sl0) return;
    const sl = { x: sl0.x + (u.jx || 0), y: sl0.y + (u.jy || 0) }; // každý stojí trochu inak, rad nie je ako podľa pravítka
    if (u._slx != null && Math.hypot(sl0.x - u._slx, sl0.y - u._sly) > 2) u.lag = 0.08 + Math.random() * 0.5; // rad sa posunul: každý zareaguje s iným oneskorením
    u._slx = sl0.x; u._sly = sl0.y;
    if (u.lag > 0) { u.lag -= dt; return; }
    if (Math.hypot(sl.x - u.x, sl.y - u.y) < 1) return;
    if (!u.retreat && u.aimT) return;
    const sp = (u.spd || 24) * waterMul(u) * (u.swing > 0 ? 0.3 : 1);
    moveKnight(u, sl.x, sl.y, sp * (u.retreat ? 1 : backMul(u, sl.x, sl.y)), dt); // pri ústupe ide normálnou chôdzou
  }

  // pomocník vyjde z budovy, keď žiadny jej pomocník nežije (prvý hneď na začiatku vlny)
  function updateHelperHome(b, dt) {
    if (st.soldiers.some(s => s.home === b && s.helper && !s.dead)) return;
    b.spawnT -= dt;
    if (b.spawnT > 0) return;
    b.spawnT = HELPER_RESPAWN;
    const key = helperKey(b), h = HELPERS[key], c = bCenter(b), hp = h.hp * lvlMul(b, 0.3);
    if (key === 'chapel' && isElf()) grassPx(); // druidka: jarná tráva pod kvety sa pripraví vopred, aby prvý kvet hru nesekol
    st.soldiers.push({ home: b, helper: key, x: c.x + 1, y: tileY(b.r) + T + 1, hp, max: hp, spd: h.spd, spr: h.spr, rate: h.rate(b), cd: 0, tgt: null, anim: 0, flash: 0, swing: 0, dead: false });
    for (let k = 0; k < 4; k++) part(c.x, tileY(b.r) + T, (Math.random() - 0.5) * 20, -Math.random() * 10, 0.3, '#c6a272', 40);
  }
  // mních ide za najviac zraneným rytierom/kráľom, remeselník k najviac poškodenej budove; inak sa vráti domov
  const HEAL_RANGE = 40; // mních lieči kúzlom z tejto vzdialenosti
  // liečenie hordy (šaman, mních, totem tábora): stroje (baranidlá, obliehacia veža) sa liečiť nedajú; obor (mamut) sa lieči
  // ako keby mal najviac 200 zdravia – percento z jeho obrovského zdravia by ho liečilo rýchlejšie, než ho hráč stihne zraniť
  const healable = o => !o.d.ram && foeSpr(o.d.spr, o) !== 'siegeTower' && foeSpr(o.d.spr, o) !== 'siegeRam';
  // z čoho sa počíta liečenie hordy: najviac zdravie bežného vojaka a s neskoršími misiami rastie len odmocninou – percento z celého zdravia
  // robilo z obrnencov a bossov nezabiteľných (zdravie hordy je tam desaťnásobné, sila veží nie)
  const HEAL_REF = 40;
  const healBase = o => Math.min(o.max, Math.min(o.d.hp, HEAL_REF) * Math.max(1, Math.sqrt(o.max / o.d.hp)));
  // orkský šaman (hráč za orkov): pri zranených zapichne palicu-totem a 5 s stojí – aura lieči a posilňuje bojovníkov okolo;
  // keď šamana zabijú, aura hneď zhasne. Potom chvíľu oddychuje, kým zapichne znova
  const TOTEM = { t: 5, cd: 2.5, r: 34, dmg: 1.25, heal: 0.7 };
  const totemOn = u => u.totemT > 0 && !u.dead;
  // elfská druidka: pri zranenom zasadí kvet a zem okolo neho sa premení na elfskú (tráva s kvietkami ako pri veži jari) – kto na nej stojí, lieči sa.
  // Ostane kvitnúť, aj keď druidka odíde alebo padne; na konci kvet zvädne a zem sa stiahne naspäť. Kto už na nej stojí, k tomu ďalší nesadí (viac druidiek sa rozdelí)
  const BLOOM = { t: 8, cd: 4, sow: 0.9, delay: 0.35, r: 32, heal: 0.4, grow: 0.9, wilt: 1.6 };
  const bloomAt = (o, foe) => (st.blooms || []).some(f => !!f.foe === !!foe && f.t > BLOOM.wilt && Math.hypot(o.x - f.x, o.y - f.y) < f.r - 3 && onBloomLand(f, o.x, o.y, true));
  const bloomR = f => { const a = Math.max(0, Math.min(1, f.age / BLOOM.grow)), b = Math.max(0, Math.min(1, f.t / BLOOM.wilt)); return (f.r + 5) * (1 - (1 - a) * (1 - a)) * Math.sqrt(b); }; // polomer premenenej zeme: rozleje sa od kvetu, na konci sa stiahne
  const bloomLand = f => f.land === undefined ? (f.land = elfLand({ x: f.x, y: f.y }, f.r, true, 1 + Math.floor(f.seed * 9973))) : f.land;
  function onBloomLand(f, x, y, grown) { // stojí na premenenej zemi (cez vodu sa nerozleje)
    if (!grown && Math.hypot(x - f.x, y - f.y) > bloomR(f)) return false;
    const L = bloomLand(f); if (!L) return false; if (L.wet === undefined) L.wet = !L.m.some(v => v);
    if (L.wet) return Math.hypot(x - f.x, y - f.y) < f.r; // zasadený na moste či v brode: zem sa nepremení, no lieči
    const px = Math.round(x * 2) - L.OX, py = Math.round(y * 2) - L.OY;
    return px >= 0 && py >= 0 && px < L.MW && py < L.MH && !!L.m[py * L.MW + px];
  }
  function updateBlooms(dt) {
    if (!st.blooms || !st.blooms.length) return;
    const now = performance.now(), fx = st.healFx || (st.healFx = []);
    for (const f of st.blooms) {
      f.age += dt; if (f.age < 0) continue;
      f.t -= dt;
      if (f.foe) for (const o of st.enemies) { // kvet druidky protivníka lieči hordu
        if (o.d.heals || !foeHurt(null, o) || !onBloomLand(f, o.x, o.y) || !mendFoe(o, f, f.heal, dt)) continue;
        if (!(o.ankhFxAt > now - 2600)) { o.ankhFxAt = now; fx.push({ u: o, t: 0, max: 0.8 }); }
        if (Math.random() < dt * 4) part(o.x + (Math.random() - 0.5) * 8, o.y - Math.random() * 8, 0, -10, 0.6, Math.random() < 0.5 ? '#a8ec8c' : '#ffffff', 0);
      }
      else for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
        const mx = o.isKing ? kingMax() : o.max;
        if (o.dead || o.siege || o.fly || !(o.hp < mx) || !onBloomLand(f, o.x, o.y)) continue;
        o.hp = Math.min(mx, o.hp + f.heal * dt);
        if (!(o.ankhFxAt > now - 2600)) { o.ankhFxAt = now; fx.push({ u: o, t: 0, max: 0.8, big: !!o.isKing }); }
        if (Math.random() < dt * 4) part(o.x + (Math.random() - 0.5) * 8, o.y - Math.random() * 8, 0, -10, 0.6, Math.random() < 0.5 ? '#a8ec8c' : '#ffffff', 0);
      }
      if (Math.random() < dt * 9) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * Math.min(f.r, bloomR(f)); part(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, (Math.random() - 0.5) * 4, -7 - Math.random() * 6, 0.8, ['#a8ec8c', '#ffffff', '#f8e070'][Math.floor(Math.random() * 3)], 0); }
    }
    st.blooms = st.blooms.filter(f => f.t > 0);
  }
  const bloomK = f => f.age < 0 ? 0 : Math.max(0, Math.min(1, f.age / 0.5, f.t / 0.6)); // rast po zasadení, vädnutie na konci
  function drawBloomGround(f) { // elfská zem okolo kvetu (pod dlažbou, stavbami a jednotkami) a slabá vlnka liečenia
    if (f.age < 0) return; const L = bloomLand(f), R = bloomR(f); if (!L || R < 0.5) return;
    const ga = g.globalAlpha, draw = () => g.drawImage(L.cv, L.OX / 2, L.OY / 2, L.MW / 2, L.MH / 2);
    if (R >= f.r + 4.9) draw();
    else { // rastie či vädne: kruh po jemných riadkoch (bez vyhladenej hrany)
      g.save(); g.beginPath();
      for (let q = -R; q < R; q += 0.5) { const w = h2(Math.sqrt(R * R - q * q)); g.rect(h2(f.x) - w, h2(f.y + q), w * 2, 0.5); }
      g.clip(); g.globalAlpha = ga * Math.min(1, f.t / BLOOM.wilt * 2); draw(); g.restore();
    }
    const w = (performance.now() / 1000 * 0.6 + f.seed) % 1, wr = Math.min(R, f.r) * w; g.globalAlpha = ga * 0.45 * (1 - w) * bloomK(f);
    for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283; fpx(f.x + Math.cos(a) * wr, f.y + Math.sin(a) * wr, '#e8ffd8', 1, 0.5); }
    g.globalAlpha = ga;
  }
  const bloomHeads = {};
  function bloomHead(r) { // veľká sedmokráska ako na palici druidky; r = polomer v polbodoch
    if (bloomHeads[r]) return bloomHeads[r];
    const n = r * 2 + 5, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = n;
    const mid = (n - 1) / 2, on = (i, j) => { const dx = i - mid, dy = (j - mid) / 0.78, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return d <= r * (0.86 + 0.16 * Math.cos(a * 8)) ? d : -1; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const d = on(i, j), dy = j - mid; let col = null;
      if (d < 0) { if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => on(i + p, j + q) >= 0)) col = '#2a3a24'; }
      else if (d < r * 0.36) col = dy > 0 ? '#d89a24' : dy < -1 ? '#fff0a0' : '#f8d048';
      else if (d < r * 0.5) col = '#c8ccc0';
      else col = Math.cos(Math.atan2(dy / 0.78, i - mid) * 8) < -0.55 ? '#c8d0d0' : dy > r * 0.3 ? '#e0e4dc' : '#ffffff';
      if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
    }
    return bloomHeads[r] = c;
  }
  function drawBloom(f) { // stonka s listami a kvet, ktorý sa po zasadení otvorí
    const k = bloomK(f); if (!k) return;
    const x = h2(f.x), y = h2(f.y), hh = 9 * k, sw = Math.sin(performance.now() / 700 + f.seed) * 0.6;
    for (let q = 0; q < hh; q += 0.5) { const o = sw * q / 9; fpx(x - 0.5 + o, y - q, '#1e5a2c', 1.5, 0.5); fpx(x + o, y - q, '#5cc25a', 0.5, 0.5); }
    if (k > 0.5) for (const s of [-1, 1]) for (let q = 0; q < 4; q += 0.5) { const lx = x + s * (0.5 + q), ly = y - 2 - (s > 0 ? 1 : 0) - Math.sin(q / 4 * 3.14) * 1.5; fpx(lx, ly + 0.5, '#1e5a2c', 0.5, 0.5); fpx(lx, ly, '#5cc25a', 0.5, 0.5); fpx(lx, ly - 0.5, '#a8ec8c', 0.5, 0.5); }
    const c = bloomHead(Math.max(2, Math.round(9 * k))); g.drawImage(c, h2(x + 0.25 + sw - c.width / 4), h2(y - hh - c.height / 4), c.width / 2, c.height / 2);
  }
  // miesta remeselníkov okolo opravovanej budovy (od stredu jej políčka): pod ňou, po bokoch, nad ňou
  const REPAIR_SPOTS = [[0, T / 2 + 3], [-T / 2 - 3, 2], [T / 2 + 3, 2], [-6, T / 2 + 5], [6, T / 2 + 5], [0, -T / 2 - 5]];
  // miesto na opravu, na ktoré sa remeselník naozaj dostane: nie v hradbe ani v hrade a s cestou od neho (inak by sa zasekol);
  // viacerí remeselníci pri jednej budove si rozdelia dosiahnuteľné miesta; null = k budove sa nedá dostať
  function repairSpot(u, tgt, slot) {
    const c = bCenter(tgt), at = tileAt(u.x, u.y), ok = [];
    for (const [ox, oy] of REPAIR_SPOTS) {
      const x = c.x + ox, y = c.y + oy, q = tileAt(x, y);
      if (!knightPass(q.c, q.r) || occAt(q.c, q.r) === tgt) continue;
      if ((q.c !== at.c || q.r !== at.r) && !knightStep(at, q)) continue;
      ok.push({ x, y });
    }
    return ok.length ? ok[slot % ok.length] : null;
  }
  function updateHelper(u, dt) {
    u.flash = Math.max(0, u.flash - dt);
    u.swing = Math.max(0, (u.swing || 0) - dt);
    if (u.home) u.rate = HELPERS[u.helper].rate(u.home);
    if (u.helper === 'chapel' && isUndead()) { updateNecro(u, dt); return; } // nemŕtvi: nekromant nelieči, dvíha kostlivcov z padlých
    if (u.totemCd > 0) u.totemCd -= dt;
    if (u.sowT > 0) { u.sowT -= dt; u.plantT = (u.plantT || 0) + dt; u.working = false; return; } // druidka práve sadí kvet: stojí so sklonenou palicou
    if (totemOn(u)) { // šaman stojí so zapichnutým totemom: aura lieči a posilňuje bojovníkov v okolí
      u.totemT -= dt; u.plantT = (u.plantT || 0) + dt; u.working = true;
      for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
        if (o === u || o.dead || o.siege || o.helper || Math.hypot(o.x - u.x, (o.y - u.y) * 1.4) > TOTEM.r) continue;
        o.auraT = 0.25; // posila trvá, kým je bojovník v aure (a chvíľu po nej)
        const mx = o.isKing ? kingMax() : o.max;
        if (o.hp < mx) o.hp = Math.min(mx, o.hp + u.rate * TOTEM.heal * dt);
      }
      if (Math.random() < dt * 14) { const a = Math.random() * 6.28, r = Math.random() * TOTEM.r; part(u.x + Math.cos(a) * r, u.y + Math.sin(a) * r / 1.4, 0, -10 - Math.random() * 8, 0.7, Math.random() < 0.5 ? '#5aff8a' : '#b8ffcc', 0); }
      if (u.totemT <= 0) { u.totemCd = TOTEM.cd; u.working = false; }
      return;
    }
    // drží sa svojho cieľa, kým ho úplne neopraví / nevylieči; až potom si vyberie najviac poškodený ďalší
    const healMax = o => o.isKing ? kingMax() : o.max;
    const valid = t => !!t && (u.helper === 'chapel'
      ? !t.dead && !t.siege && (t.isKing || st.soldiers.includes(t)) && t.hp < healMax(t) && !(isElf() && bloomAt(t))
      : st.blds.includes(t) && t.hp < bMaxHp(t));
    if (u.skip) for (const [k, v] of u.skip) { if (v <= dt) u.skip.delete(k); else u.skip.set(k, v - dt); } // odpočet vynechaných budov (6 s)
    if (u.stuckT > 2) { (u.skip = u.skip || new Map()).set(u.tgt, 6); u.tgt = null; u.stuckT = 0; } // nedostal sa k nej – chvíľu ju vynechá
    // obrana: liečiteľ drží svoje miesto v šíku (u.fslot) – lieči len toho, na koho dosiahne, keď od miesta podíde najviac o HOLD_REACH
    const hold = u.helper === 'chapel' && st.phase === 'battle' && !armyAttacks() && u.fslot ? u.fslot : null;
    const healR = u.helper === 'chapel' && isOrc() ? TOTEM.r * 0.55 : HEAL_RANGE; // šaman zapichne totem blízko zraneného (aura ho zasiahne aj so susedmi)
    const reach = o => !hold || Math.hypot(o.x - hold.x, o.y - hold.y) <= healR + HOLD_REACH;
    if (u.tgt && !reach(u.tgt)) u.tgt = null;
    if (!valid(u.tgt)) {
      u.tgt = null;
      let best = 1;
      if (u.helper === 'chapel') {
        for (const o of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
          if (o === u || o.dead || o.helper || o.siege || !reach(o) || (isElf() && (o.fly || bloomAt(o)))) continue; // obliehacie stroje liečiteľ nelieči (opravujú sa inak)
          const r = o.hp / healMax(o);
          if (r < best) { best = r; u.tgt = o; }
        }
      } else {
        for (const b of st.blds) {
          if (!BUILD[b.kind].hp || (u.skip && u.skip.get(b) > 0)) continue; // budovu, ku ktorej sa nedostal, chvíľu vynechá
          const r = b.hp / bMaxHp(b);
          if (r < best) { best = r; u.tgt = b; }
        }
      }
    }
    const tgt = u.tgt;
    let tx = 0, ty = 0;
    const monk = u.helper === 'chapel';
    if (tgt && monk && hold) { // obrana: podíde od svojho miesta k zranenému len toľko, aby naňho dosiahol
      const dx = tgt.x - hold.x, dy = tgt.y - hold.y, d = Math.hypot(dx, dy) || 1, k = Math.max(0, Math.min(HOLD_REACH, d - (healR - 6))) / d;
      tx = hold.x + dx * k; ty = hold.y + dy * k;
    }
    else if (tgt && monk) { // liečiteľ lieči kúzlom na diaľku: postaví sa za zraneného (bližšie k radnici), nie pred neho
      tx = tgt.x; ty = tgt.y + healR - 10;
    }
    else if (tgt) { // viacerí remeselníci pri jednej budove: každý má svoje dosiahnuteľné miesto okolo nej a opravy sa sčítajú
      const crew = st.soldiers.filter(o => o.helper === u.helper && !o.dead && o.tgt === tgt);
      const spot = repairSpot(u, tgt, Math.max(0, crew.indexOf(u)));
      if (!spot) { (u.skip = u.skip || new Map()).set(tgt, 6); u.tgt = null; return; } // k budove sa nedá dostať (napr. za hradbami) – nabudúce inú
      tx = spot.x; ty = spot.y;
    }
    const casting = u.working; // kto už lieči, prestane až o kus ďalej (na hranici dosahu neprepína tam a späť)
    u.working = false;
    const spd = u.spd * waterMul(u);
    if (!tgt && hold) { if (Math.hypot(hold.x - u.x, hold.y - u.y) > 1) moveKnight(u, hold.x, hold.y, spd, dt); return; } // obrana: stojí na svojom mieste
    if (!tgt && monk && st.phase === 'battle' && st.form) { // útok: nikto nie je zranený – liečiteľ ide hneď za armádou a drží sa za jej posledným radom
      const ms = st.soldiers.filter(o => o.helper === 'chapel' && !o.dead), i = ms.indexOf(u), n = ms.length;
      const x = Math.max(formLeft(), Math.min(formRight(), st.form.inf.x + (i - (n - 1) / 2) * formGap() * 2)), y = (st.form.rearY || st.form.inf.y) + 14;
      if (Math.hypot(x - u.x, y - u.y) > 2) moveKnight(u, x, y, spd, dt);
      return;
    }
    if (!tgt) { // nikto nepotrebuje pomoc – remeselník sa vráti k budove
      if (u.home && !(monk && st.phase === 'battle')) moveKnight(u, tileX(u.home.c) + T / 2 + 1, tileY(u.home.r) + T + 2, spd * 0.85, dt);
      return;
    }
    if (monk && hold ? Math.hypot(tx - u.x, ty - u.y) > 2 && Math.hypot(tgt.x - u.x, tgt.y - u.y) > healR + (casting ? 6 : 0) : monk ? Math.hypot(tgt.x - u.x, tgt.y - u.y) > healR + (casting ? 6 : 0) || (!casting && u.y < tgt.y + 4 && Math.hypot(tx - u.x, ty - u.y) > 8) /* pred zraneným ani vedľa neho neostane – obíde ho dozadu */ : Math.hypot(tx - u.x, ty - u.y) > 7 && !(casting && Math.hypot(bCenter(tgt).x - u.x, bCenter(tgt).y - u.y) < T + 6)) {
      const x0 = u.x, y0 = u.y;
      moveKnight(u, tx, ty, spd, dt);
      if (!monk) u.stuckT = Math.hypot(u.x - x0, u.y - y0) < spd * dt * 0.2 ? (u.stuckT || 0) + dt : 0; // remeselník stojí na mieste, hoci má ísť – zasekol sa
      return;
    }
    u.stuckT = 0; // kto už opravuje pri budove, toho tlačenica neodženie
    // pri cieli: lieči / opravuje
    u.working = true;
    if (monk && isOrc()) { // šaman: zapichne totem (ak ho práve neoddychuje) – lieči aura, nie lúč
      if (!(u.totemCd > 0)) { u.totemT = TOTEM.t; u.plantT = 0; u.totemFace = diag8(tgt.x - u.x, tgt.y - u.y); AUDIO.play('thud'); }
      else u.working = false;
    }
    else if (monk && isElf()) { // druidka: pod zraneným vyrastie liečivý kvet
      u.working = false;
      if (!(u.totemCd > 0)) {
        u.sowT = BLOOM.sow; u.plantT = 0; u.totemCd = BLOOM.sow + BLOOM.cd; u.totemFace = dir8(tgt.x - u.x, tgt.y - u.y);
        (st.blooms || (st.blooms = [])).push({ x: tgt.x + (tgt.x < u.x ? -8 : 8), y: tgt.y, r: BLOOM.r, t: BLOOM.t, age: -BLOOM.delay, heal: u.rate * BLOOM.heal, seed: Math.random() * 6 });
        AUDIO.play('build');
      }
    }
    else if (monk && isNordic()) ladleStep(u, tgt, dt, o => { o.hp = Math.min(o.isKing ? kingMax() : o.max, o.hp + u.rate * SOUP.every); }, false); // kuchár: polievka po porciách
    else if (monk) {
      tgt.hp = Math.min(tgt.isKing ? kingMax() : tgt.max, tgt.hp + u.rate * dt);
      if (Math.random() < 0.2) part(tgt.x + (Math.random() - 0.5) * 8, tgt.y - 4 - Math.random() * 10, (Math.random() - 0.5) * 6, -14, 0.6, Math.random() < 0.5 ? '#bfe3ff' : '#ffffff', 0);
    } else {
      tgt.hp = Math.min(bMaxHp(tgt), tgt.hp + u.rate * dt); if (isNordic()) tgt.hardT = HARD.t;
      const prev = u.cd; u.cd -= dt;
      if (prev >= 0.13 && u.cd < 0.13) { // kladivo dopadá: úder, zvuk a iskry
        AUDIO.play('thud');
        for (let k = 0; k < 4; k++) part(tx + (Math.random() - 0.5) * 8, ty - 6, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.35, isElf() && k % 2 ? '#8ad878' : Math.random() < 0.5 ? '#f8d048' : '#c6a272', 80);
      }
      if (u.cd <= 0) u.cd = 0.5; // ďalší zdvih
    }
  }

  // nekromant (nemŕtvi, krypta): drží sa za vojskom ako liečiteľ; z padlých v dosahu (nepriatelia aj vlastní vojaci) po krátkom
  // zaklínaní zdvihne kostlivca – jedného za čas podľa úrovne krypty, najviac NECRO.max(b) jeho kostlivcov naraz
  const NECRO = { r: 60, cast: 0.7, life: 8, cd: b => Math.max(1.6, 4 - 0.6 * (b.lvl - 1)), max: b => 2 + b.lvl, hp: b => OSSUARY.hp * (1 + 0.15 * (b.lvl - 1)) * (1 + 0.08 * perk('helpers')) };
  function addCorpse(x, y) {
    if (!isUndead() || st.phase !== 'battle' || !st.soldiers.some(s => s.helper === 'chapel' && !s.dead)) return;
    (st.corpses || (st.corpses = [])).push({ x, y, at: performance.now(), dead: false });
  }
  function updateNecro(u, dt) {
    const now = performance.now();
    if (st.corpses) st.corpses = st.corpses.filter(c => !c.taken && now - c.at < NECRO.life * 1000);
    u.cd = Math.max(0, (u.cd || 0) - dt);
    if (u.castT > 0) { // zaklína: stojí, palicou mieri na mŕtvolu, z ktorej stúpajú zelené iskry (oživovanie je zelené ako pri hrobovej stráži)
      u.working = true; u.castT -= dt;
      const c = u.tgt;
      if (Math.random() < dt * 20) part(c.x + (Math.random() - 0.5) * 8, c.y - Math.random() * 2, (Math.random() - 0.5) * 6, -8 - Math.random() * 10, 0.5, Math.random() < 0.6 ? '#6aff5a' : '#c8ffb0', -6);
      if (u.castT <= 0) {
        const b = u.home, hp = b ? NECRO.hp(b) : OSSUARY.hp;
        st.soldiers.push({ skel: true, necro: u, grave: true, riseT: OSSUARY.rise, x: c.x, y: c.y, hp, max: hp, dmg: OSSUARY.dmg * (b ? 1 + 0.15 * (b.lvl - 1) : 1), spd: OSSUARY.spd, cd: 0.6, tgt: null, anim: 0, flash: 0, swing: 0, dead: false, slot: st.soldierN++ });
        for (let k = 0; k < 12; k++) part(c.x + (Math.random() - 0.5) * 8, c.y - Math.random() * 2, (Math.random() - 0.5) * 12, -6 - Math.random() * 16, 0.6, k % 2 ? '#6aff5a' : '#d8ccb0', -8);
        AUDIO.play('build');
        u.tgt = null; u.working = false; u.cd = b ? NECRO.cd(b) : 3;
      }
      return;
    }
    u.working = false; u.tgt = null;
    const mine = st.soldiers.filter(s => s.necro === u && !s.dead).length;
    if (u.cd <= 0 && st.corpses && st.corpses.length && mine < (u.home ? NECRO.max(u.home) : 3)) {
      let best = null, bd = NECRO.r;
      for (const c of st.corpses) { const d = Math.hypot(c.x - u.x, c.y - u.y); if (d < bd) { bd = d; best = c; } }
      if (best) { best.taken = true; u.tgt = best; u.castT = NECRO.cast; u.face8 = dir8(best.x - u.x, best.y - u.y); AUDIO.play('unlock'); return; }
    }
    const spd = u.spd * waterMul(u), hold = st.phase === 'battle' && !armyAttacks() && u.fslot ? u.fslot : null;
    if (hold) { if (Math.hypot(hold.x - u.x, hold.y - u.y) > 1) moveKnight(u, hold.x, hold.y, spd, dt); return; } // obrana: stojí na svojom mieste v šíku
    if (st.phase === 'battle' && st.form) { // útok: ide hneď za armádou
      const ms = st.soldiers.filter(o => o.helper === 'chapel' && !o.dead), i = ms.indexOf(u), n = ms.length;
      const x = Math.max(formLeft(), Math.min(formRight(), st.form.inf.x + (i - (n - 1) / 2) * formGap() * 2)), y = (st.form.rearY || st.form.inf.y) + 14;
      if (Math.hypot(x - u.x, y - u.y) > 2) moveKnight(u, x, y, spd, dt);
      return;
    }
    if (u.home && st.phase !== 'battle') moveKnight(u, tileX(u.home.c) + T / 2 + 1, tileY(u.home.r) + T + 2, spd * 0.85, dt);
  }
  // lúč zaklínania v jemnej grafike: od palice nekromanta k mŕtvole sa vlní zelená niť, pri mŕtvole sa točí malý runový kruh
  function drawNecroBeam(u, now) {
    const c = u.tgt; if (!c || !(u.castT > 0)) return;
    const p = 1 - u.castT / NECRO.cast, x0 = u.x, y0 = u.y - 14, d = Math.hypot(c.x - x0, c.y - y0), n = Math.max(6, Math.round(d * 1.5));
    const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = Math.sin(t * 9 - now / 60) * 1.2 * Math.sin(t * Math.PI);
      const x = x0 + (c.x - x0) * t + w * (c.y - y0) / (d || 1), y = y0 + (c.y - 3 - y0) * t - w * (c.x - x0) / (d || 1);
      g.globalAlpha = 0.5 + 0.4 * Math.sin(t * 12 + now / 40); g.fillStyle = i % 3 ? '#6aff5a' : '#c8ffb0'; fineRect(x - 0.25, y - 0.25, 0.5, 0.5);
    }
    const R = 3 + p * 2;
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283 + now / 300; g.globalAlpha = 0.8; g.fillStyle = k % 4 ? '#6aff5a' : '#c8ffb0'; fineRect(c.x + Math.cos(a) * R - 0.25, c.y + Math.sin(a) * R * 0.5 - 0.25, 0.5, 0.5); }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
  }

  function ability(id) {
    if (st.phase !== 'battle' || !has(id)) return;
    if (!kingUp()) { AUDIO.play('deny'); hint(heroFell() + ' – schopnosti nefungujú'); return; }
    const a = ABIL[id];
    if (id === 'warcry') {
      if (st.cryCd > 0) { AUDIO.play('deny'); return; }
      st.cryT = (a.dur) * abilDur(id); st.cryCd = a.cd * abilCd(id); AUDIO.play('horn'); banner('Za kráľa!');
    }
  }

  // ---- kúzla ----
  function selectSpell(id) {
    if (st.phase !== 'battle' || !spellOn(id)) return;
    if (!kingUp()) { st.spellSel = null; AUDIO.play('deny'); hint(heroFell() + ' – schopnosti nefungujú'); return; }
    if (SPELLS[id].passive) { st.spellSel = null; AUDIO.play('click'); hint(POWER_INFO[id].name + ': pasívna – ' + (st[SPELLS[id].cdKey] ? 'v tejto vlne už použitá' : 'spustí sa sama, keď ' + heroName() + ' padne')); return; }
    if (SPELLS[id].instant) { st.spellSel = null; castSpell(id, st.king.x, st.king.y); return; } // bez mierenia: hneď
    if (st.spellSel === id) { st.spellSel = null; AUDIO.play('click'); return; }
    if (st[SPELLS[id].cdKey] > 0) { AUDIO.play('deny'); return; }
    st.spellSel = id; AUDIO.play('click');
  }
  // ťuk na bojisko počas boja: zvolené kúzlo sa zošle na to miesto
  let heroTap = null; // prvý ťuk dvojťuku na presun hrdinu
  function tapBattle(x, y) {
    const id = st.spellSel;
    if (!id) { // dvojťuk (do 0,4 s blízko seba) pošle hrdinu na to miesto, jeden ťuk nerobí nič
      const now = performance.now();
      if (heroTap && now - heroTap.t < 400 && Math.hypot(x - heroTap.x, y - heroTap.y) < 24) { heroTap = null; sendHero(x, y); }
      else heroTap = { t: now, x, y };
      return;
    }
    if (castSpell(id, x, y)) st.spellSel = null;
  }
  // presun hrdinu počas vlny: ťuk na bojisko ho pošle na to miesto, kde bráni okolie (na radnicu ani mimo poľa nie)
  function sendHero(x, y) {
    const k = st.king;
    if (st.phase !== 'battle') return;
    if (!kingUp()) { AUDIO.play('deny'); hint(heroFell()); return; }
    const hr = hallRect();
    x = Math.max(G.gx0 + 4, Math.min(G.gx0 + G.cols * T - 4, x)); y = Math.max(G.gy0 + 6, Math.min(hr.y0 - 4, y));
    k.post = { x, y }; k.tgt = null; k.next = null;
    st.marks.push({ x, y, life: 0.5, max: 0.5, wave: 8, post: true });
    AUDIO.play('click'); syncHeroHome();
  }
  // tlačidlo Domov (vľavo): vidno ho, len keď je hrdina mimo radnice na stanovišti
  function syncHeroHome() { const b = $('heroHome'); if (b) b.hidden = !(st.phase === 'battle' && st.king && st.king.post && !st.king.dead); }
  function castSpell(id, x, y) { // úspešne zoslaná schopnosť sa počíta do jej vylepšenia
    const ok = castSpell0(id, x, y);
    if (ok) abilityUsed(id);
    return ok;
  }
  function castSpell0(id, x, y) {
    if (st.phase !== 'battle' || !spellOn(id) || !kingUp() || st[SPELLS[id].cdKey] > 0) { AUDIO.play('deny'); return false; }
    if (id === 'volley') { volley(x, y); return true; }
    const sp = spellSpec(id), pow = spellPow() * abilPow(id), k = st.king, dm = abilDur(id);
    if (id === 'warcry') {
      st.cryT = (ABIL.warcry.dur) * dm; st.cryCd = spCd(id); AUDIO.play('horn'); banner('Pokrik!');
      return true;
    }
    if (id === 'heal') {
      k.hp = Math.min(kingMax(), k.hp + kingMax() * Math.min(1, 0.5 * abilPow(id)));
      const fx = st.healFx || (st.healFx = []);
      fx.push({ u: k, t: 0, max: 1.1, big: true });
      for (const s of st.soldiers) if (!s.dead && !s.siege && !s.fly && Math.hypot(s.x - k.x, s.y - k.y) < sp.R) { s.hp = Math.min(s.max, s.hp + s.max * Math.min(1, 0.6 * abilPow(id))); fx.push({ u: s, t: -Math.hypot(s.x - k.x, s.y - k.y) / 120, max: 0.8 }); } // vlna dorazí k vzdialenejším neskôr
      st.marks.push({ x: k.x, y: k.y, life: 0.7, max: 0.7, wave: sp.R * 0.8, heal: true });
      for (let q = 0; q < 30; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R * 0.6; part(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r * 0.6, 0, -18 - Math.random() * 10, 0.7, q % 2 ? '#9cd45a' : '#e8ffd0', 0); }
      st.healCd = spCd(id); AUDIO.play('unlock'); banner('Uzdravenie!');
      return true;
    }
    if (id === 'shield') { // vlna od paladina: budovy a radnica v dosahu sa rozžiaria a kým sa lesknú, sú nezraniteľné
      const dur = (sp.dur) * dm, inR = (px, py) => Math.hypot(px - k.x, (py - k.y) / 0.7) < sp.R;
      for (const b of st.blds) { const c = bCenter(b); if (inR(c.x, c.y)) b.holyT = dur; }
      const hr = hallRect(), hx = Math.max(hr.x0, Math.min(hr.x1, k.x)), hy = Math.max(hr.y0, Math.min(hr.y1, k.y));
      if (inR(hx, hy)) st.hallHolyT = dur;
      st.marks.push({ x: k.x, y: k.y, life: 0.6, max: 0.6, wave: sp.R, holy: true });
      for (let q = 0; q < 30; q++) { const a = q / 30 * 6.28; part(k.x + Math.cos(a) * 4, k.y + Math.sin(a) * 3, Math.cos(a) * 75, Math.sin(a) * 52, 0.5, q % 2 ? '#fff7c8' : '#f8d048', 0); }
      st.shieldCd = spCd(id); AUDIO.play('upgrade');
      return true;
    }
    if (id === 'firewall') {
      st.fireWalls.push({ x, y, w: sp.w, t: sp.dur * dm, t0: sp.dur * dm, dps: 7 * pow });
      st.fwCd = spCd(id); AUDIO.play('fire');
      return true;
    }
    if (id === 'rage') { // náčelník a orkovia v okruhu sa rozzúria: červená žiara, rýchlejšie údery
      const dur = sp.dur * dm;
      k.rageT = dur;
      for (const s of st.soldiers) if (!s.dead && !s.siege && !s.fly && !s.helper && Math.hypot(s.x - k.x, (s.y - k.y) / 0.7) < sp.R) s.rageT = dur;
      st.marks.push({ x: k.x, y: k.y, life: 0.6, max: 0.6, wave: sp.R * 0.8, rage: true });
      for (let q = 0; q < 34; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R * 0.6; part(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r * 0.6, 0, -16 - Math.random() * 14, 0.6, q % 3 ? '#e84838' : '#ff9a80', 0); }
      st.rageCd = spCd(id); AUDIO.play('horn'); banner('Zúrivosť!');
      return true;
    }
    if (id === 'roar') { // rev: tlaková vlna od náčelníka odhodí nepriateľov za jej okraj a na chvíľu ich omráči (bossov len omráči)
      for (const e of st.enemies) {
        if (e.dead) continue;
        const dx = e.x - k.x, dy = (e.y - k.y) / 0.7, d = Math.hypot(dx, dy);
        if (d >= sp.R) continue;
        damage(e, 6 * pow);
        e.stunT = Math.max(e.stunT || 0, e.d.boss ? 0.6 : 1.4);
        if (!e.d.boss && !e.d.giant) {
          const ux = d > 0.5 ? dx / d : Math.random() - 0.5, uy = d > 0.5 ? dy / d : -1, push = sp.R + 8 - d;
          e.kb = { vx: ux * push / 0.25, vy: uy * 0.7 * push / 0.25, t: 0.25 };
        }
      }
      for (let r = 0; r < 3; r++) st.marks.push({ x: k.x, y: k.y - 2, life: 0.45 + r * 0.12, max: 0.45 + r * 0.12, wave: sp.R + 2 - r * 6, roar: true });
      for (let q = 0; q < 28; q++) { const a = q / 28 * 6.28; part(k.x + Math.cos(a) * 5, k.y + Math.sin(a) * 3, Math.cos(a) * 80, Math.sin(a) * 52, 0.4, '#b8a890', 0); } // prach po zemi
      st.shake = Math.max(st.shake, 0.3);
      st.roarCd = spCd(id); AUDIO.play('boom'); AUDIO.play('horn'); banner('RAAAH!');
      return true;
    }
    if (id === 'axe') { // sekera letí k cieľu (najďalej na dosah) a späť do ruky; každého na ceste zasiahne raz tam a raz späť
      const dx = x - k.x, dy = y - (k.y - 8), d = Math.hypot(dx, dy) || 1, r = Math.min(sp.range, d);
      st.axes.push({ x: k.x, y: k.y - 8, sx: k.x, sy: k.y - 8, tx: k.x + dx / d * r, ty: k.y - 8 + dy / d * r, t: 0, dur: r / 170, back: false, hit: new Set(), rot: 0, dmg: 16 * pow });
      st.axeCd = spCd(id); AUDIO.play('arrow');
      return true;
    }
    if (id === 'curse') { // kliatba hrobu: všetci v okruhu sú na chvíľu prekliati (pomalší, väčšie zranenie)
      const dur = sp.dur * dm;
      let n = 0;
      for (const e of st.enemies) if (!e.dead && Math.hypot(e.x - x, (e.y - y) / 0.7) < sp.R) { e.curseT = Math.max(e.curseT || 0, dur); n++; }
      (st.curseFx || (st.curseFx = [])).push({ x, y, R: sp.R, at: performance.now() });
      for (let q = 0; q < 26; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R; part(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 0, -10 - Math.random() * 14, 0.7, q % 3 ? '#a860e8' : '#dcb8ff', 0); }
      st.curseCd = spCd(id); AUDIO.play('unlock');
      return true;
    }
    if (id === 'guard') { // hrobová stráž: okolo kráľa sa vyhrabú kostlivci a chvíľu bojujú za neho
      const n = sp.n + spT('guard'), hp = OSSUARY.hp * pow;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + 0.4, x0 = Math.max(G.gx0 + 4, Math.min(G.gx0 + G.cols * T - 4, k.x + Math.cos(a) * 11)), y0 = k.y + Math.sin(a) * 7;
        st.soldiers.push({ skel: true, grave: true, riseT: OSSUARY.rise + i * 0.08, lifeT: sp.dur * dm, x: x0, y: y0, hp, max: hp, dmg: OSSUARY.dmg * pow, spd: OSSUARY.spd, cd: 0.6, tgt: null, anim: 0, flash: 0, swing: 0, dead: false, slot: st.soldierN++ });
        for (let q = 0; q < 8; q++) part(x0 + (Math.random() - 0.5) * 8, y0 - Math.random() * 2, (Math.random() - 0.5) * 10, -6 - Math.random() * 12, 0.6, ['#6aff5a', '#2fae3c', '#6a4a30', '#c8ffb0'][q % 4], -8); // hrobová stráž: zelené svetlo z hrobu a hlina
      }
      st.guardCd = spCd(id); AUDIO.play('build'); banner('Hrobová stráž!');
      return true;
    }
    if (id === 'dread') { // kráľovský des: meč do zeme, od kráľa sa rozbehne veľká vlna strachu (ako zvonica, ale ďalej a dlhšie)
      const now = performance.now(), hit = new Set();
      (st.bells || (st.bells = [])).push({ x: k.x, y: k.y, R: sp.R, at: now, dmg: 4 * pow, fear: sp.fear, hold: sp.hold * dm, hit, dread: true },
        { x: k.x, y: k.y, R: sp.R * 0.82, at: now + 140, dmg: 0, fear: sp.fear, hold: sp.hold * dm, hit, dread: true }); // druhý prstenec už nikoho neľaká znova
      for (let q = 0; q < 16; q++) part(k.x + (Math.random() - 0.5) * 6, k.y, (Math.random() - 0.5) * 40, -10 - Math.random() * 20, 0.5, q % 2 ? '#6a4e34' : '#8a6440', 60); // hlina spod čepele
      st.shake = Math.max(st.shake, 0.35);
      st.dreadCd = spCd(id); AUDIO.play('bell'); AUDIO.play('boom'); banner('Kráľovský des!');
      return true;
    }
    if (id === 'sand') { // piesočná búrka: víchor piesku na mieste spomaľuje a obrusuje všetkých v ňom (aj letcov)
      st.clouds.push({ sand: true, x, y, t: sp.dur * dm, max: sp.dur * dm, R: sp.R, dps: 5 * pow, tick: 0, seed: Math.random() * 6 });
      for (let q = 0; q < 24; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R; part(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, -Math.sin(a) * 30, Math.cos(a) * 18 - 6, 0.6, q % 3 ? '#d8b878' : '#f0dca8', 0); }
      st.sandCd = spCd(id); AUDIO.play('fire'); banner('Piesočná búrka!');
      return true;
    }
    if (id === 'bless') { // požehnanie slnka: vylieči vodcu a vojakov okolo a na chvíľu im zmenší poškodenie
      const dur = sp.dur * dm, fx = st.healFx || (st.healFx = []);
      k.hp = Math.min(kingMax(), k.hp + kingMax() * 0.25 * pow); k.sunT = dur; fx.push({ u: k, t: 0, max: 1, big: true });
      for (const s of st.soldiers) if (!s.dead && !s.siege && Math.hypot(s.x - k.x, (s.y - k.y) / 0.7) < sp.R) { s.hp = Math.min(s.max, s.hp + s.max * 0.3 * pow); s.sunT = dur; fx.push({ u: s, t: -Math.hypot(s.x - k.x, s.y - k.y) / 120, max: 0.8 }); }
      st.marks.push({ x: k.x, y: k.y, life: 0.7, max: 0.7, wave: sp.R * 0.8, holy: true });
      for (let q = 0; q < 30; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R * 0.6; part(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r * 0.6, 0, -18 - Math.random() * 10, 0.7, q % 2 ? '#f0c848' : '#fff2b0', 0); }
      st.blessCd = spCd(id); AUDIO.play('unlock'); banner('Požehnanie slnka!');
      return true;
    }
    if (id === 'wrath') { // hnev slnka: lúče z neba udrú do najsilnejších nepriateľov okolo vodcu jeden po druhom
      const n = sp.n + spT('wrath');
      const pick = st.enemies.filter(e => !e.dead && e.y >= G.gy0 + 4 && Math.hypot(e.x - k.x, (e.y - k.y) / 0.7) < sp.R).sort((a, b) => b.hp - a.hp).slice(0, n);
      if (!pick.length) { AUDIO.play('deny'); return false; } // bez nepriateľov v dosahu sa nezošle
      pick.forEach((e, i) => st.sunRays.push({ e, x: e.x, y: e.y, delay: i * 0.14, t: 0.5, dmg: 22 * pow, burn: 4 * pow }));
      st.shake = Math.max(st.shake, 0.25);
      st.wrathCd = spCd(id); AUDIO.play('beam'); banner('Hnev slnka!');
      return true;
    }
    if (id === 'stomp') { // dupot: veľká tlaková vlna od golema – zraní, odhodí a omráči
      st.quakes.push({ x: k.x, y: k.y, R: sp.R, delay: 0, age: 0, max: 0.6, dmg: 9 * pow, push: 12, stun: 1.4, big: true, seed: Math.random() * 6 });
      st.shake = Math.max(st.shake, 0.35);
      st.stompCd = spCd(id); AUDIO.play('boom'); banner('Dupot!');
      return true;
    }
    if (id === 'stone') { // kamenné telo: golem stvrdne, dostáva menej a nepriatelia okolo sa musia biť s ním
      k.stoneT = sp.dur * dm;
      for (const e of st.enemies) if (!e.dead && !e.d.fly && !e.d.ram && Math.hypot(e.x - k.x, (e.y - k.y) / 0.7) < sp.R) e.foe = k;
      st.marks.push({ x: k.x, y: k.y, life: 0.6, max: 0.6, wave: sp.R * 0.8, hide: true });
      for (let q = 0; q < 26; q++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 6; part(k.x + Math.cos(a) * r, k.y - 4 - Math.random() * 12, Math.cos(a) * 10, -8 - Math.random() * 10, 0.6, q % 3 ? '#a8885a' : '#e8dcc4', 60); }
      st.stoneCd = spCd(id); AUDIO.play('upgrade'); AUDIO.play('thud'); banner('Kamenné telo!');
      return true;
    }
    if (id === 'sink') { // pohltenie pieskom: tekutý piesok drží nepriateľov na mieste a drví ich
      st.sinks.push({ x, y, R: sp.R, t: sp.dur * dm, max: sp.dur * dm, dps: 5 * pow, tick: 0, seed: Math.random() * 6 });
      for (let q = 0; q < 22; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R; part(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.55, -Math.cos(a) * 12, -10 - Math.random() * 12, 0.5, q % 3 ? '#c8a878' : '#e8dcc4', 60); }
      st.sinkCd = spCd(id); AUDIO.play('thud'); banner('Pohltenie pieskom!');
      return true;
    }
    if (id === 'gale') { // listový víchor: valí sa od kráľa cez zvolené miesto až na koniec dosahu
      const dx = x - k.x, dy = y - k.y, d = Math.hypot(dx, dy) || 1;
      st.gales.push({ x: k.x + dx / d * 8, y: k.y + dy / d * 8, ux: dx / d, uy: dy / d, left: sp.range, R: sp.R, dmg: 4 * pow, age: 0, tick: 0, got: new Set(), camp: new Set(), seed: Math.random() });
      leafBurst(k.x, k.y - 8, 18, 50);
      st.galeCd = spCd(id); AUDIO.play('fire'); banner('Listový víchor!');
      return true;
    }
    if (id === 'moon') { // mesačná čepeľ: meč sa rozžiari a každý úder vyšle letiaci kosák svetla
      k.moonT = sp.dur * dm;
      for (let q = 0; q < 26; q++) { const a = q / 26 * 6.28; part(k.x + Math.cos(a) * 10, k.y - 8 + Math.sin(a) * 7, -Math.cos(a) * 14, -Math.sin(a) * 10 - 8, 0.6, q % 2 ? '#c8f8dc' : '#ffffff', 0); }
      st.moonCd = spCd(id); AUDIO.play('beam'); banner('Mesačná čepeľ!');
      return true;
    }
    if (id === 'rebirth') { // znovuzrodenie: vojaci okolo dostanú semienko života – kto padne, raz hneď vstane
      const list = st.soldiers.filter(s => !s.dead && !s.siege && !s.fly && Math.hypot(s.x - k.x, (s.y - k.y) / 0.7) < sp.R);
      if (!list.length) { AUDIO.play('deny'); hint('Pri kráľovi nie je žiaden vojak'); return false; }
      for (const s of list) { s.sproutT = sp.dur * dm; s.sproutHp = 0.5 + 0.1 * spT('rebirth'); }
      st.marks.push({ x: k.x, y: k.y, life: 0.7, max: 0.7, wave: sp.R * 0.8, heal: true });
      for (let q = 0; q < 34; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R * 0.7; part(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r * 0.6, 0, -14 - Math.random() * 10, 0.8, ELF_LEAF[1 + q % 4], 0); }
      st.rebirthCd = spCd(id); AUDIO.play('unlock'); banner('Znovuzrodenie!');
      return true;
    }
    if (id === 'roots') { // koreňová vlna: rad koreňov od strážcu smerom k zvolenému miestu
      const dx = x - k.x, dy = y - k.y, d = Math.hypot(dx, dy) || 1;
      st.roots.push({ x: k.x, y: k.y, ux: dx / d, uy: dy / d, len: sp.range, p: 6, next: 9, age: 0, hold: sp.hold * dm, dmg: 14 * pow, hit: new Set(), spikes: [] });
      st.shake = Math.max(st.shake, 0.2);
      st.rootsCd = spCd(id); AUDIO.play('boom'); banner('Koreňová vlna!');
      return true;
    }
    if (id === 'thorns') { // tŕnistá kôra: strážca dostáva menej a kto ho udrie zblízka, zraní sa
      k.thornT = k.thornM = sp.dur * dm;
      for (let q = 0; q < 24; q++) { const a = q / 24 * 6.28; part(k.x + Math.cos(a) * 8, k.y + Math.sin(a) * 4, Math.cos(a) * 26, Math.sin(a) * 14 - 16, 0.5, q % 3 ? ELF_BARK[1 + q % 3] : '#5cc25a', 80); }
      st.thornsCd = spCd(id); AUDIO.play('upgrade'); AUDIO.play('thud'); banner('Tŕnistá kôra!');
      return true;
    }
    if (id === 'grasp') { // objatie hája: korene pritiahnu nepriateľov zo zeme k strážcovi, ktorý sa z nich vylieči
      const list = [];
      for (const e of st.enemies) {
        if (e.dead || e.d.fly || e.y < G.gy0 - 2) continue;
        const dx = e.x - k.x, dy = e.y - k.y, d = Math.hypot(dx, dy) || 1;
        if (Math.hypot(dx, dy / 0.7) >= sp.R) continue;
        let tx = e.x, ty = e.y;
        if (!bigFoe(e)) for (let s = d; s > 13; s -= 2) { const nx = k.x + dx / d * s, ny = k.y + dy / d * s; if (!footPass(nx, ny)) break; tx = nx; ty = ny; } // cez hradbu ho neprevlečie
        list.push({ e, x: e.x, y: e.y, tx, ty, free: bigFoe(e), seed: Math.random() * 6 });
      }
      if (!list.length) { AUDIO.play('deny'); return false; }
      st.grasps.push({ x: k.x, y: k.y, t: 0, max: 0.85, stun: 0.5, list });
      for (const o of list) { damage(o.e, 8 * pow); if (bigFoe(o.e)) o.e.chillT = Math.max(o.e.chillT || 0, 2); else if (!o.e.d.ram) o.e.foe = k; }
      k.hp = Math.min(kingMax(), k.hp + kingMax() * Math.min(0.4, 0.05 * list.length));
      (st.healFx || (st.healFx = [])).push({ u: k, t: 0, max: 1, big: true });
      st.shake = Math.max(st.shake, 0.25);
      st.graspCd = spCd(id); AUDIO.play('thud'); AUDIO.play('unlock'); banner('Objatie hája!');
      return true;
    }
    if (id === 'fan') { // vejár šípov: šípy sa rozletia do výseku smerom k zvolenému miestu a prestrelia každého v ceste
      const an = Math.atan2(y - (k.y - 9), x - k.x), n = sp.n + 2 * spT('fan'), hits = new Map();
      for (let q = 0; q < n; q++) {
        const a = an + (n > 1 ? (q / (n - 1) - 0.5) * (0.75 + 0.03 * n) : 0), ux = Math.cos(a), uy = Math.sin(a);
        st.fans.push({ x: k.x + ux * 7, y: k.y - 10 + uy * 6, ux, uy, left: sp.range, dmg: 11 * pow, hit: new Set(), hits });
      }
      k.face8 = dir8(x - k.x, y - k.y); k.swing = CAST_T; k.cd = Math.max(k.cd, 0.35);
      leafBurst(k.x + Math.cos(an) * 8, k.y - 10 + Math.sin(an) * 6, 14, 40);
      st.fanCd = spCd(id); AUDIO.play('arrow'); AUDIO.play('beam'); banner('Vejár šípov!');
      return true;
    }
    if (id === 'snare') { // tŕňová pasca: čaká na zemi, kým na ňu niekto stúpi; štvrtá nahradí najstaršiu
      if (!footPass(x, y)) { AUDIO.play('deny'); hint('Pasca sa dá nastražiť len na voľnú zem'); return false; }
      while (st.snares.length >= sp.max) st.snares.shift();
      st.snares.push({ x, y, R: sp.R, hold: sp.hold * dm, dmg: 16 * pow, age: 0, seed: Math.random() * 6 });
      leafBurst(x, y - 1, 12, 26);
      st.snareCd = spCd(id); AUDIO.play('thud');
      return true;
    }
    if (id === 'hunt') { // lovecký inštinkt: rýchla streľba a odrážajúce sa šípy
      k.huntT = sp.dur * dm; k.cd = Math.min(k.cd, 0.1);
      for (let q = 0; q < 28; q++) { const a = q / 28 * 6.28; part(k.x + Math.cos(a) * 11, k.y - 6 + Math.sin(a) * 7, -Math.cos(a) * 12, -Math.sin(a) * 8 - 14, 0.6, q % 3 ? ELF_LEAF[2 + q % 3] : '#f0c848', 0); }
      st.huntCd = spCd(id); AUDIO.play('horn'); banner('Lovecký inštinkt!');
      return true;
    }
    if (id === 'eye') { // krvavé oko: nad miestom sa otvorí oko, nepriatelia pod ním dostávajú väčšie poškodenie
      const dur = sp.dur * dm;
      st.eyes.push({ x, y, R: sp.R, t: dur, max: dur });
      for (const e of st.enemies) if (!e.dead && Math.hypot(e.x - x, (e.y - y) / 0.7) < sp.R) e.markT = dur;
      st.eyeCd = spCd(id); AUDIO.play('bell'); banner('Krvavé oko!');
      return true;
    }
    if (id === 'judge') { // váženie srdca: oslabených okolo skolí, ostatných zraní
      const lim = 0.3 + 0.05 * spT('judge'); let n = 0;
      for (const e of st.enemies) {
        if (e.dead || Math.hypot(e.x - k.x, (e.y - k.y) / 0.7) >= sp.R) continue;
        n++;
        const fx = st.drainFx || (st.drainFx = []);
        fx.push({ e, x: e.x, y: e.y, at: performance.now(), big: true, red: true, sparks: drainSparks(14, e.h || 8) });
        if (!e.d.boss && !e.d.giant && e.hp / e.max < lim) damage(e, e.hp + 999); else damage(e, 10 * pow);
      }
      if (!n) { AUDIO.play('deny'); return false; }
      st.marks.push({ x: k.x, y: k.y, life: 0.6, max: 0.6, wave: sp.R * 0.9, rage: true });
      st.shake = Math.max(st.shake, 0.2);
      st.judgeCd = spCd(id); AUDIO.play('boom'); banner('Váženie srdca!');
      return true;
    }
    if (id === 'chain') { // krvavý lúč: z kameňa na najbližšieho, potom preskakuje na ďalších
      const n = sp.n + spT('chain'), tip = heroTip(k), pts = [{ x: k.x + tip.x, y: k.y + tip.y }], hit = [];
      let cx = k.x, cy = k.y, reach = sp.R;
      for (let i = 0; i < n; i++) {
        let best = null, bd = 1e9;
        for (const e of st.enemies) { if (e.dead || hit.includes(e) || e.y < G.gy0 + 4) continue; const d = Math.hypot(e.x - cx, e.y - cy); if (d < reach && d < bd) { bd = d; best = e; } }
        if (!best) break;
        hit.push(best); damage(best, 16 * pow * (1 - i * 0.1)); pts.push({ x: best.x, y: best.y - (best.h || 8) * 0.5 });
        cx = best.x; cy = best.y; reach = 44;
      }
      if (!hit.length) { AUDIO.play('deny'); return false; }
      st.redChains.push({ pts, t: 0.4, max: 0.4, seed: Math.random() * 99 });
      for (const e of hit) (st.drainFx || (st.drainFx = [])).push({ e, x: e.x, y: e.y, at: performance.now(), big: false, red: true, sparks: drainSparks(9, e.h || 8) });
      st.chainCd = spCd(id); AUDIO.play('beam'); banner('Krvavý lúč!');
      return true;
    }
    if (id === 'totem') { // totem duchov: zapichne sa na miesto a lieči orkov a hrdinu okolo seba
      st.totems.push({ x, y, t: sp.dur * dm, R: sp.R });
      for (let q = 0; q < 20; q++) part(x + (Math.random() - 0.5) * 10, y - Math.random() * 6, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.5, q % 2 ? '#9cf060' : '#c6a272', 60);
      st.totemCd = spCd(id); AUDIO.play('build');
      return true;
    }
    if (id === 'poison') { // jedový mrak: zraňuje a spomaľuje všetkých v ňom
      st.clouds.push({ x, y, t: sp.dur * dm, max: sp.dur * dm, R: sp.R, dps: 6 * pow, tick: 0 });
      st.poisonCd = spCd(id); AUDIO.play('fire');
      return true;
    }
    if (id === 'hex') { // zakliatie: až traja najbližší (nie bossovia, obri ani letci) sa natrvalo premenia na netopiere hordy
      const pick = st.enemies.filter(e => !e.dead && !e.d.fly && !e.d.boss && !e.d.giant && !e.d.ram && Math.hypot(e.x - x, (e.y - y) / 0.7) < sp.R)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 1 + spT('hex')); // špeciál: 1–4 zakliati
      if (!pick.length) { AUDIO.play('deny'); return false; } // zakliatie treba zoslať na nepriateľov
      const hp = 20 * pow;
      for (const e of pick) {
        hexPuff(e);
        kill(e, true); // premenený sa počíta ako porazený (zlato aj úspechy), len bez krvi
        st.soldiers.push({ hexbat: true, fly: true, x: e.x, y: e.y - 6, hp, max: hp, dmg: 4 * pow, spd: 46, cd: 0.6, tgt: null, anim: Math.random() * 2, flash: 0, dead: false, slot: st.soldierN++ });
      }
      st.hexHold = 1.4; // ak to boli poslední nepriatelia, stavanie počká, kým sa netopiere ukážu
      st.hexCd = spCd(id); AUDIO.play('unlock');
      return true;
    }
    if (id === 'reap') { // žatva: švih kosou dookola, zraní všetkých v kruhu a za každého zasiahnutého sa rytierka vylieči
      k.swing = 0.3; k.cd = Math.max(k.cd, 0.35); // prehrá švih kosou, rany padnú až so sekom
      strikeLater(k, heroLag(), () => {
        const hit = st.enemies.filter(e => !e.dead && !e.d.egg && Math.hypot(e.x - k.x, (e.y - k.y) / 0.7) < sp.R);
        for (const e of hit) damage(e, 16 * pow);
        k.hp = Math.min(kingMax(), k.hp + kingMax() * 0.04 * hit.length);
        for (const e of hit) e.flash = 0.15;
        for (const e of hit) for (let q = 0; q < 4; q++) part(e.x, e.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 25, 0.35, q % 2 ? '#35ddda' : '#c8fffa', 60);
      });
      st.reapFx.push({ x: k.x, y: k.y, R: sp.R, t: 0, max: 0.65, a0: (k.face8 || 0) * Math.PI / 4 });
      for (let q = 0; q < 36; q++) { const a = q / 36 * 6.28; part(k.x + Math.cos(a) * sp.R * 0.8, k.y - 4 + Math.sin(a) * sp.R * 0.5, Math.cos(a) * 40 - Math.sin(a) * 30, Math.sin(a) * 26 + Math.cos(a) * 18 - 10, 0.5, ['#ffffff', '#aaffff', '#35ddda'][q % 3], 30); } // iskry odletujú v smere švihu
      st.reapCd = spCd(id); AUDIO.play('clang'); AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.25);
      return true;
    }
    if (id === 'oath') { // prísaha za hrobom: kým trvá, rana, ktorá by ju zabila, ju nechá stáť a chvíľu je nezraniteľná
      k.oathT = sp.dur * dm; k.oathImm = sp.imm + spT('oath');
      for (let q = 0; q < 18; q++) part(k.x + (Math.random() - 0.5) * 10, k.y - Math.random() * 16, (Math.random() - 0.5) * 10, -10 - Math.random() * 16, 0.6, q % 3 ? '#54406e' : '#35ddda', 0);
      st.oathCd = spCd(id); AUDIO.play('upgrade'); banner('Prísaha za hrobom!');
      return true;
    }
    if (id === 'banner') { // čierny prápor: zapichne sa na miesto, kto je pri ňom, dostáva menšie poškodenie
      st.banners.push({ x, y, t: sp.dur * dm, max: sp.dur * dm, R: sp.R });
      for (let q = 0; q < 16; q++) part(x + (Math.random() - 0.5) * 8, y, (Math.random() - 0.5) * 30, -8 - Math.random() * 16, 0.5, q % 2 ? '#6a4a30' : '#54406e', 60);
      st.bannerCd = spCd(id); AUDIO.play('build');
      return true;
    }
    if (id === 'swarm') { // roj duchov: z pána duchov vybehnú duchovia a každý sa sám vrhne na iného z najbližších nepriateľov
      const pick = st.enemies.filter(e => !e.dead && !e.d.egg).sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y));
      if (!pick.length) { AUDIO.play('deny'); hint('Nie je na koho poslať roj'); return false; }
      const n = sp.n[Math.min(3, spT('swarm'))], tip = heroTip(k);
      for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random() * 0.3; (st.ghosts || (st.ghosts = [])).push({ x: k.x + Math.cos(a) * 5, y: k.y - 8 + Math.sin(a) * 3, t: GHOST_WAIT + GHOST_RISE, launch: 0.25, lvx: Math.cos(a) * 60, lvy: Math.sin(a) * 40 - 15, dmg: sp.dmg * pow, splash: sp.splash, big: true, tgt: pick[i % pick.length], trail: [] }); } // najprv sa rozletia do kruhu, potom sa vrhnú
      for (let q = 0; q < 30; q++) { const a = q / 30 * 6.28; part(k.x + tip.x, k.y + tip.y, Math.cos(a) * 50, Math.sin(a) * 35 - 10, 0.5, ['#ffffff', '#aaffff', '#35ddda'][q % 3], -10); }
      st.swarmCd = spCd(id); AUDIO.play('unlock'); st.shake = Math.max(st.shake, 0.12); banner('Roj duchov!');
      return true;
    }
    if (id === 'drain') { // vysatie duše: lúč z pazúra do najsilnejšieho nepriateľa v okolí – čo mu vezme, vráti hradu
      const t = st.enemies.filter(e => !e.dead && !e.d.egg && Math.hypot(e.x - x, (e.y - y) / 0.7) < sp.R).sort((a, b) => b.hp - a.hp)[0];
      if (!t) { AUDIO.play('deny'); return false; }
      const dur = sp.dur * dm * (1 + 0.25 * spT('drain'));
      st.soulBeam = { tgt: t, t: dur, max: dur, dps: 9 * pow, seed: Math.random() * 6 };
      st.drainCd = spCd(id); AUDIO.play('unlock');
      return true;
    }
    if (id === 'charge') { // nápor: vojvoda sa rozbehne k miestu (najďalej na dosah), nepriatelia na ceste odletia nabok
      const dx = x - k.x, dy = y - k.y, d = Math.hypot(dx, dy) || 1, r = Math.min(sp.range, d);
      const tx = Math.max(G.gx0 + 4, Math.min(G.gx0 + G.cols * T - 4, k.x + dx / d * r));
      k.charge = { tx, ty: k.y + dy / d * r, hit: new Set(), dmg: 18 * pow };
      k.tgt = null; k.next = null;
      st.chargeCd = spCd(id); AUDIO.play('horn'); banner('Nápor!');
      return true;
    }
    if (id === 'hide') { // medvedia koža: vojvoda a všetky jeho jednotky na bojisku dostávajú polovičné poškodenie
      const dur = sp.dur * dm;
      k.hideT = dur;
      for (const s of st.soldiers) if (!s.dead) s.hideT = dur;
      st.marks.push({ x: k.x, y: k.y, life: 0.6, max: 0.6, wave: sp.R * 0.8, hide: true });
      for (let q = 0; q < 30; q++) { const a = Math.random() * 6.28, r = Math.random() * sp.R * 0.6; part(k.x + Math.cos(a) * r, k.y + Math.sin(a) * r * 0.6, 0, -14 - Math.random() * 12, 0.6, q % 3 ? '#a86c38' : '#eee6cc', 0); }
      st.hideCd = spCd(id); AUDIO.play('upgrade'); banner('Medvedia koža!');
      return true;
    }
    if (id === 'feast') { // vojvodova hostina: silnejšie údery, každý zásah vojvodu lieči
      k.feastT = sp.dur * dm;
      st.marks.push({ x: k.x, y: k.y, life: 0.5, max: 0.5, wave: 18, rage: true });
      for (let q = 0; q < 20; q++) part(k.x + (Math.random() - 0.5) * 14, k.y - 4 - Math.random() * 14, (Math.random() - 0.5) * 20, -10 - Math.random() * 16, 0.5, q % 2 ? '#c81818' : '#ff6a50', 40);
      st.feastCd = spCd(id); AUDIO.play('kingHit'); banner('Vojvodova hostina!');
      return true;
    }
    if (id === 'teleport') {
      for (let q = 0; q < 18; q++) part(k.x, k.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 30, 0.5, q % 2 ? '#c8a0ff' : '#ffffff', 20);
      k.tpFrom = { x: k.x, y: k.y }; // odtiaľto sa teleportovala – sem sa po údere vráti
      k.x = Math.max(G.gx0 + 4, Math.min(G.gx0 + G.cols * T - 4, x)); k.y = y; k.tgt = null; k.next = null;
      k.tpBack = 0.45; // po údere sa hneď vráti teleportom na pôvodné miesto
      // tlaková vlna: zasiahnutých odhodí za jej okraj a na 2 s omráči (vojvodcu a veľkráľa len omráči)
      for (const e of st.enemies) {
        if (e.dead) continue;
        const dx = e.x - k.x, dy = (e.y - k.y) / 0.7, d = Math.hypot(dx, dy);
        if (d >= sp.R) continue;
        damage(e, 10 * pow);
        e.stunT = Math.max(e.stunT || 0, e.d.boss ? 0.8 : 2);
        if (!e.d.boss) {
          const ux = d > 0.5 ? dx / d : Math.random() - 0.5, uy = d > 0.5 ? dy / d : -1, push = sp.R + 5 - d;
          e.kb = { vx: ux * push / 0.22, vy: uy * 0.7 * push / 0.22, t: 0.22 };
        }
      }
      for (let q = 0; q < 50; q++) { const a = Math.random() * 6.28, v = 30 + Math.random() * 60; part(k.x, k.y - 4, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 8, 0.55, ['#c8a0ff', '#ffffff', '#8a5ae0', '#e0d0ff'][q % 4], 30); }
      for (let q = 0; q < 24; q++) { const a = q / 24 * 6.28; part(k.x + Math.cos(a) * 6, k.y + Math.sin(a) * 4, Math.cos(a) * 70, Math.sin(a) * 45, 0.35, '#b8a890', 0); } // prach po zemi
      st.marks.push({ x: k.x, y: k.y, life: 0.5, max: 0.5, wave: sp.R + 4 });
      st.shake = Math.max(st.shake, 0.25);
      st.tpCd = spCd(id); AUDIO.play('bolt');
      return true;
    }
    if (id === 'fireball') { // guľa padá z neba a vybuchne
      st.fallFx.push({ x, y, t: 0.35, max: 0.35 });
      AUDIO.play('fire');
    } else if (id === 'freeze') {
      const dur = (sp.dur) * dm;
      for (const e of st.enemies) if (!e.dead && Math.hypot(e.x - x, (e.y - y) / 0.7) < sp.R) e.frostT = Math.max(e.frostT || 0, dur);
      for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, r = Math.random() * sp.R; part(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, (Math.random() - 0.5) * 10, -6 - Math.random() * 10, 0.9, ['#ffffff', '#e0f4ff', '#88c8ff'][k % 3], 0); }
      st.marks.push({ x, y, life: 0.6, max: 0.6, ice: true });
      AUDIO.play('unlock');
    } else if (id === 'lightning') { // zasiahne najbližšieho nepriateľa a preskočí na ďalších dvoch
      const near = (px, py, skip) => { let b = null, bd = sp.reach; for (const e of st.enemies) { if (e.dead || skip.includes(e)) continue; const d = Math.hypot(e.x - px, e.y - py); if (d < bd) { bd = d; b = e; } } return b; };
      const hit = [];
      let cur = near(x, y, hit);
      if (!cur) { AUDIO.play('deny'); return false; } // blesk treba zoslať na nepriateľa
      const pts = [{ x: cur.x + 6, y: Math.max(0, cur.y - 120) }];
      // špeciál: reťazový blesk (1–4 nepriatelia)
      for (let n = 0; n < 1 + spT('lightning') && cur; n++) { hit.push(cur); pts.push({ x: cur.x, y: cur.y - cur.h * 0.5 }); cur = near(cur.x, cur.y, hit); }
      hit.forEach((e, n) => { damage(e, (n ? 21 : 35) * pow); e.stunT = Math.max(e.stunT || 0, e.d.boss ? 0.8 : 2); }); // blesk omráči na 2 s (bossov kratšie)
      for (const e of hit) st.marks.push({ x: e.x, y: e.y, life: 1.3, max: 1.3, bolt: true, seed: Math.random() * 6.28 }); // záblesk na zemi pod zasiahnutým
      st.bolts.push({ pts, life: 0.3, max: 0.3 });
      AUDIO.play('bolt'); AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.15);
    }
    st[sp.cdKey] = spCd(id);
    return true;
  }
  // výbuch ohnivej gule
  function fireballBlast(x, y) {
    const sp = spellSpec('fireball'), pow = spellPow() * abilPow('fireball');
    for (const e of st.enemies) {
      if (e.dead || Math.hypot(e.x - x, (e.y - y) / 0.7) > sp.R) continue;
      e.burnT = 3; e.burnDps = Math.max(e.burnDps || 0, 4 * pow);
      damage(e, 20 * pow);
    }
    for (const o of campLive()) if (Math.hypot(o.x - x, (o.y - y) / 0.7) <= sp.R + 6) hitCamp(o, 30 * pow); // podpáli aj stavby tábora
    for (let k = 0; k < 80; k++) { const a = Math.random() * 6.28, v = 25 + Math.random() * 80; part(x, y - 3, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 30, 0.35 + Math.random() * 0.5, ['#fff7c8', '#f8d048', '#f89838', '#d83818', '#3e2614'][k % 5], 70); }
    for (let k = 0; k < 14; k++) part(x + (Math.random() - 0.5) * 14, y - 4 - Math.random() * 6, (Math.random() - 0.5) * 12, -10 - Math.random() * 10, 1.1 + Math.random() * 0.6, k % 2 ? '#4a3e38' : '#6a5c52', -4); // stĺp dymu
    (st.blasts || (st.blasts = [])).push({ x, y, t: 0, max: 0.6, R: sp.R });
    st.marks.push({ x, y, life: 4, max: 4, scorch: true, R: sp.R, seed: Math.random() * 6.28 });
    AUDIO.play('boom'); st.shake = Math.max(st.shake, 0.45);
  }

  function volley(x, y) {
    if (st.volleyT > 0) { st.marks.push({ x, y, life: 0.25, max: 0.25, no: true }); AUDIO.play('deny'); return; }
    st.volleyT = volleyCd();
    AUDIO.play('volley');
    st.marks.push({ x, y, life: 0.7, max: 0.7 });
    const R = 13 * (1 + 0.25 * spT('volley')); // špeciál: širšia salva
    for (let k = 0; k < 7 + 2 * spT('volley'); k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
      const tx = x + Math.cos(a) * r, ty = y + Math.sin(a) * r * 0.7;
      st.drops.push({ x: tx, ty, y: ty - 80, delay: k * 0.04 + Math.random() * 0.05, dmg: volleyDmg() * abilPow('volley') });
    }
  }

  // fialový obláčik dymu pri premene na netopiera
  function hexPuff(e) { for (let q = 0; q < 14; q++) { const a = Math.random() * 6.28, v = 10 + Math.random() * 25; part(e.x, e.y - 5, Math.cos(a) * v, Math.sin(a) * v - 8, 0.45, ['#e8e0f0', '#c8a0ff', '#ffffff'][q % 3], 0); } }
  // totemy (liečenie orkov okolo) a jedové mraky šamana
  function updateShamanFx(dt) {
    for (const tm of st.totems) {
      tm.t -= dt;
      for (const u of st.soldiers.concat(st.king && !st.king.dead ? [st.king] : [])) {
        if (u.dead || u.siege || u.fly || Math.hypot(u.x - tm.x, (u.y - tm.y) / 0.7) > tm.R) continue;
        const mx = u.isKing ? kingMax() : u.max;
        if (u.hp < mx) { u.hp = Math.min(mx, u.hp + mx * 0.07 * dt); if (Math.random() < dt * 4) part(u.x + (Math.random() - 0.5) * 6, u.y - 4 - Math.random() * 8, 0, -14, 0.5, Math.random() < 0.5 ? '#9cf060' : '#e8ffd0', 0); }
      }
    }
    st.totems = st.totems.filter(tm => tm.t > 0);
    for (const c of st.clouds) {
      c.t -= dt; c.tick -= dt;
      if (c.tick <= 0) { // zásah jedu dvakrát za sekundu, nie každú snímku
        c.tick = 0.5;
        for (const e of st.enemies) if (!e.dead && (c.sand || !e.d.fly) && Math.hypot(e.x - c.x, (e.y - c.y) / 0.7) < c.R) { damage(e, c.dps * 0.5); e.chillT = Math.max(e.chillT || 0, c.sand ? 1 : 0.8); }
      }
      if (c.sand) continue; // piesočná búrka má vlastné zrnká (drawSand)
      if (Math.random() < dt * 10) part(c.x + (Math.random() - 0.5) * c.R * 1.6, c.y - Math.random() * 6, (Math.random() - 0.5) * 4, -6 - Math.random() * 6, 0.8, Math.random() < 0.5 ? '#62c030' : '#9cf060', 0);
    }
    st.clouds = st.clouds.filter(c => c.t > 0);
    for (const r of st.sunRays || []) { // lúč hnevu slnka: po oneskorení dopadne, zraní a zapáli cieľ (alebo miesto, kde stál)
      if (r.delay > 0) { r.delay -= dt; if (r.e && !r.e.dead) { r.x = r.e.x; r.y = r.e.y; } continue; }
      if (!r.hit) {
        r.hit = true;
        if (r.e && !r.e.dead) { damage(r.e, r.dmg); r.e.burnT = Math.max(r.e.burnT || 0, 3); r.e.burnDps = Math.max(r.e.burnDps || 0, r.burn); }
        for (let q = 0; q < 12; q++) { const a = Math.random() * 6.28, v = 14 + Math.random() * 30; part(r.x, r.y - 2, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 10, 0.45, ['#fff8ec', '#f0c848', '#d8a830'][q % 3], 60); }
        AUDIO.play('fire');
      }
      r.t -= dt;
    }
    st.sunRays = (st.sunRays || []).filter(r => r.delay > 0 || r.t > 0);
    updateHits(dt); updateQuakes(dt); updateElfFx(dt); updateThickets(dt); updateFlies(dt); updateSpringWaves(dt);
    for (const o of st.eyes || []) o.t -= dt;
    st.eyes = (st.eyes || []).filter(o => o.t > 0);
    for (const c of st.redChains || []) c.t -= dt;
    st.redChains = (st.redChains || []).filter(c => c.t > 0);
    for (const e of st.enemies) if (e.markT > 0) e.markT -= dt;
    for (const s of st.sinks || []) { // tekutý piesok: kto je v ňom (na zemi), nepohne sa ani neudrie; bossa a obra len spomalí
      s.t -= dt; s.tick -= dt;
      const hit = s.tick <= 0; if (hit) s.tick = 0.5;
      for (const e of st.enemies) {
        if (e.dead || e.d.fly || Math.hypot(e.x - s.x, (e.y - s.y) / 0.55) >= s.R) continue;
        if (e.d.boss || e.d.giant) e.chillT = Math.max(e.chillT || 0, 0.6); else { e.stunT = Math.max(e.stunT || 0, 0.25); e.kb = null; }
        if (hit) damage(e, s.dps * 0.5);
        if (Math.random() < dt * 3) part(e.x + (Math.random() - 0.5) * 6, e.y - 1, (Math.random() - 0.5) * 10, -6 - Math.random() * 8, 0.4, '#c8a878', 40);
      }
    }
    st.sinks = (st.sinks || []).filter(s => s.t > 0);
    for (const pl of st.pools) { // kto vojde do mláky jedu, toho spomalí a otrávi
      pl.t -= dt; pl.tick -= dt;
      if (pl.molten) { // žeravý kov: kto v ňom stojí, horí
        if (Math.random() < dt * 9) part(pl.x + (Math.random() - 0.5) * pl.R * 1.4, pl.y + (Math.random() - 0.5) * pl.R * 0.6, (Math.random() - 0.5) * 6, -10 - Math.random() * 12, 0.5, MOLTEN[2 + Math.floor(Math.random() * 3)], -6);
        if (pl.tick <= 0) { pl.tick = 0.2; for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.hypot(e.x - pl.x, (e.y - pl.y) / 0.5) < pl.R + 1) { e.burnT = Math.max(e.burnT || 0, 0.8); e.burnDps = Math.max(e.burnDps || 0, pl.dps); } }
        continue;
      }
      if (pl.tick <= 0) {
        pl.tick = 0.4;
        for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.hypot(e.x - pl.x, (e.y - pl.y) / 0.5) < pl.R) {
          e.chillT = Math.max(e.chillT || 0, pl.chill); if (pl.pitch) continue; // smola len zlepí
          e.venomT = Math.max(e.venomT || 0, 1); e.venomDps = Math.max(e.venomDps || 0, pl.dps);
        }
      }
    }
    st.pools = st.pools.filter(pl => pl.t > 0);
  }
  function drawTotem(tm, time) {
    {
      const fr = BSPR.orcTotem[Math.floor(time * 3) % 2], a = Math.min(1, tm.t * 2);
      g.globalAlpha = 0.18 * a; g.fillStyle = '#9cf060'; g.beginPath(); g.ellipse(tm.x, tm.y, tm.R, tm.R * 0.7, 0, 0, 6.29); g.fill();
      g.globalAlpha = 0.6 * a; g.strokeStyle = '#9cf060'; g.lineWidth = 1; g.beginPath(); g.ellipse(tm.x, tm.y, tm.R, tm.R * 0.7, 0, 0, 6.29); g.stroke();
      g.globalAlpha = 1;
      shadow(tm.x, tm.y, 4);
      g.drawImage(fr.c, Math.round(tm.x - fr.w / 2), Math.round(tm.y - fr.h + 2));
    }
  }
  // pixelový kotúč (bez vyhladenia), aby mrak aj mláka mali ostré okraje ako ostatná grafika
  function pxDisc(cx, cy, rx, ry, col) {
    g.fillStyle = col;
    for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))); g.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2 + 1, 1); }
  }
  // jedový mrak: výrazný žiarivý zelený plyn, ktorý šľahá ako oheň – nad žiariacou škvrnou na zemi sa vlnia jazyky plynu
  // (tmavá päta, jasný vrch, svetlé jadro), mihocú sa, rastú a klesajú; pod nimi aditívna žiara (jemná mriežka)
  // piesočná búrka v jemnej mriežke: piesková škvrna na zemi, nad ňou krúžia zrnká piesku a prachové pásy v rôznych výškach
  function drawSand(c, time) {
    const a = Math.min(1, c.t / 0.4, (c.max - c.t) / 0.3 + 0.2), R = c.R, ry = R * 0.6;
    g.globalAlpha = 0.45 * a; g.fillStyle = '#c8a060'; g.beginPath(); g.ellipse(c.x, c.y, R, ry, 0, 0, 6.29); g.fill();
    g.globalAlpha = 0.35 * a; g.fillStyle = '#e8d098'; g.beginPath(); g.ellipse(c.x, c.y - 3, R * 0.75, ry * 0.7, 0, 0, 6.29); g.fill();
    for (let k = 0; k < 130; k++) { // zrnká: každé krúži po svojom polomere a výške, vnútorné rýchlejšie
      const u = (k * 0.618034 + c.seed) % 1, rr = 0.2 + 0.8 * ((k * 0.381966) % 1), h = (k * 7 % 13) * 1.6;
      const ang = u * 6.283 + time * (3.2 - rr * 1.6), x = c.x + Math.cos(ang) * R * rr, y = c.y + Math.sin(ang) * ry * rr - h;
      g.globalAlpha = a * (0.75 + 0.25 * Math.sin(ang * 2 + k)); fpx(x, y, k % 4 === 0 ? '#fff0c8' : k % 3 === 0 ? '#8a5a28' : '#e0c080', k % 3 === 0 ? 1 : 0.5, k % 3 === 0 ? 1 : 0.5);
    }
    for (let b = 0; b < 4; b++) { // prachové pásy (oblúky víchra) v rôznych výškach, chvost bledne
      const ph = time * (2.4 + b * 0.5) + b * 1.7, hh = 2 + b * 4, rf = 0.9 - b * 0.16;
      for (let j = 0; j < 34; j++) { const ang = ph + j * 0.07; g.globalAlpha = a * 0.85 * (j / 34); fpx(c.x + Math.cos(ang) * R * rf, c.y + Math.sin(ang) * ry * rf - hh, j > 28 ? '#fff0c8' : '#e8cc90', 1.5, 1); }
    }
    g.globalAlpha = 1;
  }
  // lúč hnevu slnka: zlatý stĺp svetla z neba s bielym jadrom; pri dopade sa rozšíri a dohasne, na zemi žiari kruh
  // tlaková vlna golema (úder päsťami aj dupot): po dopade zraní všetkých na zemi v okruhu, malých odhodí od stredu
  function updateQuakes(dt) {
    for (const e of st.enemies) if (e.runeT > 0) e.runeT -= dt; // oddych po omráčení runovou vežou
    for (const q of st.quakes || []) {
      if (q.delay > 0) { q.delay -= dt; continue; }
      if (!q.hit) {
        q.hit = true;
        for (const e of st.enemies) {
          if (e.dead || e.d.fly) continue;
          const dx = e.x - q.x, dy = (e.y - q.y) / 0.7, d = Math.hypot(dx, dy);
          if (d >= q.R && e !== q.tgt) continue;
          damage(e, q.dmg);
          if (e.dead) continue;
          if (q.rune) { if (e.runeT > 0) continue; e.runeT = q.stun + RUNE_REST; }
          if (q.stun) e.stunT = Math.max(e.stunT || 0, e.d.boss || e.d.giant ? q.stun * 0.35 : q.stun);
          if (q.push && !e.d.boss && !e.d.giant && !e.d.ram) {
            const ux = d > 0.5 ? dx / d : Math.random() - 0.5, uy = d > 0.5 ? dy / d : 0.5, push = q.push * (1 - Math.min(1, d / q.R) * 0.5);
            e.kb = { vx: ux * push / 0.18, vy: uy * 0.7 * push / 0.18, t: 0.18 };
          }
        }
        if (q.rune) for (let i = 0; i < 30; i++) { // fialové iskry a kamienky vyskočia zo zeme po celom kruhu
          const a = Math.random() * 6.28, d = q.R * Math.sqrt(Math.random());
          part(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.7, 0, -14 - Math.random() * 18, 0.5, ['#ffffff', '#a8d4f4', '#787d8a', '#575b67'][i % 4], 70);
        }
        const n = q.rune ? 0 : q.big ? 26 : 10;
        for (let i = 0; i < n; i++) { // úlomky kameňa a piesok odletia od miesta úderu
          const a = Math.random() * 6.28, v = (q.big ? 40 : 22) + Math.random() * (q.big ? 40 : 20);
          part(q.x + Math.cos(a) * 2, q.y + Math.sin(a), Math.cos(a) * v, Math.sin(a) * v * 0.5 - 14 - Math.random() * 16, 0.45, (q.leaf ? ['#8a5e36', '#5cc25a', '#5a3a22', '#2f8a3e'] : ['#c8a878', '#8a6a40', '#e8dcc4', '#6b4a12'])[i % 4], 90);
        }
        st.shake = Math.max(st.shake, q.big ? 0.35 : q.rune ? 0.08 : 0.1);
        AUDIO.play(q.big ? 'boom' : 'thud');
      }
      q.age += dt;
    }
    st.quakes = (st.quakes || []).filter(q => q.delay > 0 || q.age < q.max);
  }
  // kresba vlny v jemnej mriežke: tmavá prasklina v zemi pod úderom, piesočný prstenec, ktorý sa rozbehne do strán a zbledne,
  // za ním prach nadvihnutý zo zeme (pri dupote dva prstence)
  function drawQuake(q) {
    if (q.delay > 0) return;
    const C = q.rune ? ['#ffffff', '#dcf0ff', '#a8d4f4', '#5c9cd0'] : q.leaf ? ['#e8ffd8', '#a8ec8c', '#5cc25a', '#8a5e36'] : ['#fff0c8', '#e8dcc4', '#c8a878', '#d8bc8c']; // strážca hája: lístie a hlina, golem: piesok
    const t = Math.min(1, q.age / q.max), ease = 1 - Math.pow(1 - t, 2.2), a = 1 - t;
    if (q.rune) for (let i = 0; i < 8; i++) { // ľadovo žiariace praskliny, ktoré sa rozbehnú od veže s vlnou
      const ang = q.seed + i * 0.785, L = q.R * 0.85 * ease;
      for (let r = 7; r < L; r += 0.5) { const wob = Math.sin(r * 0.55 + i * 2) * 1.6 + Math.sin(r * 1.7 + i) * 0.6, x = q.x + Math.cos(ang) * r - Math.sin(ang) * wob, y = q.y + (Math.sin(ang) * r + Math.cos(ang) * wob) * 0.7; g.globalAlpha = 0.9 * Math.min(1, a * 1.6); fpx(x, y + 0.5, '#2c4a68'); fpx(x, y, r < L * 0.6 ? '#ffffff' : '#88c8f4'); }
    }
    else for (let i = 0; i < (q.big ? 8 : 5); i++) { // praskliny: lomené čiary zo stredu, blednú
      const ang = q.seed + i * (6.283 / (q.big ? 8 : 5)), L = q.R * (q.big ? 0.55 : 0.45) * (0.7 + 0.3 * Math.sin(i * 3.1 + q.seed));
      g.globalAlpha = 0.85 * Math.min(1, (1 - t) * 1.6);
      for (let r = 1; r < L; r += 0.5) { const wob = Math.sin(r * 0.9 + i) * 0.8; fpx(q.x + Math.cos(ang) * r - Math.sin(ang) * wob, q.y + (Math.sin(ang) * r + Math.cos(ang) * wob) * 0.55, r < L * 0.5 ? '#3a2a1c' : '#5a3a24'); }
    }
    for (const [k, lag] of q.big ? [[1, 0], [0.62, 0.18]] : [[1, 0]]) { // prstenec (pri dupote aj druhý, menší a oneskorený)
      const tt = Math.max(0, Math.min(1, (q.age / q.max - lag) / (1 - lag))); if (tt <= 0) continue;
      const e2 = 1 - Math.pow(1 - tt, 2.2), r = Math.max(2, q.R * k * e2), ry = r * 0.7, n = Math.max(16, Math.round(r * 5));
      for (let j = 0; j < n; j++) { // vlna je zreteľná na každej zemi (aj na piesku): tmavý tieň zvonka, biela hrana, piesočný val a prach za ňou
        const ang = j / n * 6.283, c = Math.cos(ang), s = Math.sin(ang), cx = q.x + c * r, cy = q.y + s * ry, al = 1 - tt;
        g.globalAlpha = al * 0.6; fpx(cx + c * 0.5, cy + s * 0.5 + 0.5, '#3a2a1c');                // tieň pred vlnou
        g.globalAlpha = al; fpx(cx, cy, '#ffffff'); fpx(cx, cy - 0.5, C[0]);                   // svetlá hrana (dva body na výšku)
        g.globalAlpha = al * 0.9; fpx(cx - c * 0.5, cy - s * 0.5 - 1, C[1]); fpx(cx - c, cy - s * 0.6 - 1, C[2]); // val piesku za hranou
        if (j % 2 === 0) { g.globalAlpha = al * 0.7; fpx(cx - c * 1.5, cy - s * 0.9 - 2 - (j % 4) * 0.5, C[3]); } // zvírený prach nad valom
      }
    }
    g.globalAlpha = 0.3 * a; g.fillStyle = q.rune ? '#4a7098' : '#5a3a24'; g.beginPath(); g.ellipse(q.x, q.y, Math.max(1, q.R * ease * 0.9), Math.max(1, q.R * ease * 0.63), 0, 0, 6.29); g.fill(); // prachový závoj
    g.globalAlpha = 1;
  }
  // ---- schopnosti elfov ----
  // kráľ: listový víchor (nesie nepriateľov so sebou), mesačná čepeľ (každý úder vyšle letiaci kosák svetla), znovuzrodenie (padlý vojak raz vstane)
  // strážca hája: koreňová vlna (rad koreňov prebodne a drží), tŕnistá kôra (vracia rany), objatie hája (korene pritiahnu hordu k strážcovi)
  const ELF_LEAF = ['#1e5a2c', '#2f8a3e', '#5cc25a', '#a8ec8c', '#e8ffd8'], ELF_BARK = ['#2a1a10', '#5a3a22', '#8a5e36', '#b88850'];
  const bigFoe = e => e.d.boss || e.d.giant || e.d.ram || e.d.king || e.d.colossus || e.d.guardian; // príliš ťažký na odnesenie či pritiahnutie
  const leafBurst = (x, y, n, v) => { for (let q = 0; q < n; q++) { const a = Math.random() * 6.28, s = v * (0.4 + Math.random() * 0.6); part(x, y, Math.cos(a) * s, Math.sin(a) * s * 0.6 - 10, 0.6, ELF_LEAF[1 + q % 4], 30); } };
  const footPass = (x, y) => { const t = tileAt(x, y); return knightPass(t.c, t.r); };
  function updateElfFx(dt) {
    for (const w of st.gales || []) { // víchor sa valí svojím smerom, malých nepriateľov krúti v sebe a nesie ďalej
      const v = Math.min(w.left, 62 * dt); w.x += w.ux * v; w.y += w.uy * v; w.left -= v; w.age += dt; w.tick -= dt;
      const hit = w.tick <= 0; if (hit) w.tick = 0.3;
      for (const e of st.enemies) {
        if (e.dead || e.y < G.gy0 - 2) continue;
        const near = Math.hypot(e.x - w.x, (e.y - w.y) / 0.7) < w.R;
        if (near && hit) damage(e, w.dmg);
        if (e.dead) continue;
        if (bigFoe(e)) { if (near) e.chillT = Math.max(e.chillT || 0, 0.6); continue; }
        if (near) w.got.add(e);
        if (!w.got.has(e)) continue;
        const ph = w.age * 7 + (e.ph || 0) * 6, dx = w.x + Math.cos(ph) * w.R * 0.45 - e.x, dy = w.y + Math.sin(ph) * w.R * 0.3 - e.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, 130 * dt);
        const nx = e.x + dx / d * s, ny = e.y + dy / d * s;
        e.stunT = Math.max(e.stunT || 0, 0.3); e.kb = null;
        if (e.d.fly || footPass(nx, ny)) { e.x = nx; e.y = ny; } else w.got.delete(e); // o hradbu sa z víchra vytrhne
      }
      for (const o of campLive()) if (!w.camp.has(o) && Math.hypot(o.x - w.x, o.y - 6 - w.y) < w.R) { w.camp.add(o); hitCamp(o, w.dmg * 3); }
      if (w.left <= 0) { for (const e of w.got) if (!e.dead) e.stunT = Math.max(e.stunT || 0, 0.9); leafBurst(w.x, w.y - 8, 26, 60); AUDIO.play('thud'); }
    }
    st.gales = (st.gales || []).filter(w => w.left > 0);
    for (const m of st.moons || []) { // mesačné kosáky: letia rovno a prejdú cez všetkých
      const v = Math.min(m.left, 190 * dt); m.x += m.ux * v; m.y += m.uy * v; m.left -= v;
      for (const e of st.enemies) if (!e.dead && !m.hit.has(e) && Math.hypot(e.x - m.x, e.y - (e.h || 10) * 0.4 - m.y) < 9) {
        m.hit.add(e); damage(e, m.dmg);
        for (let q = 0; q < 4; q++) part(e.x, e.y - 6, m.ux * 30 + (Math.random() - 0.5) * 30, m.uy * 30 - Math.random() * 20, 0.3, q % 2 ? '#e8fff0' : '#9ce8c0', 0);
      }
      for (const o of campLive()) if (!m.hit.has(o) && Math.hypot(o.x - m.x, o.y - 8 - m.y) < 11) { m.hit.add(o); hitCamp(o, m.dmg * 0.6); }
    }
    st.moons = (st.moons || []).filter(m => m.left > 0);
    for (const m of st.fans || []) { // vejár: každý šíp prejde cez všetkých, jedného nepriateľa zrania najviac dva šípy
      const v = Math.min(m.left, 230 * dt); m.x += m.ux * v; m.y += m.uy * v; m.left -= v;
      for (const e of st.enemies) if (!e.dead && !m.hit.has(e) && (m.hits.get(e) || 0) < 2 && Math.hypot(e.x - m.x, e.y - (e.h || 10) * 0.5 - m.y) < 7) {
        m.hit.add(e); m.hits.set(e, (m.hits.get(e) || 0) + 1); damage(e, m.dmg);
        for (let q = 0; q < 4; q++) part(e.x, e.y - 6, m.ux * 34 + (Math.random() - 0.5) * 26, m.uy * 34 - Math.random() * 18, 0.3, ELF_LEAF[2 + q % 3], 0);
      }
      for (const o of campLive()) if (!m.hit.has(o) && (m.hits.get(o) || 0) < 2 && Math.hypot(o.x - m.x, o.y - 8 - m.y) < 10) { m.hit.add(o); m.hits.set(o, (m.hits.get(o) || 0) + 1); hitCamp(o, m.dmg * 0.7); }
      if (Math.random() < dt * 14) part(m.x, m.y, (Math.random() - 0.5) * 8, 4, 0.35, ELF_LEAF[2 + Math.floor(Math.random() * 2)], 10);
    }
    st.fans = (st.fans || []).filter(m => m.left > 0);
    for (const s of st.snares || []) { // pasca: krátko sa zakoreňuje, potom ju spustí prvý nepriateľ na zemi
      s.age += dt;
      if (s.age < 0.35 || !st.enemies.some(e => !e.dead && !e.d.fly && Math.hypot(e.x - s.x, (e.y - s.y) / 0.7) < 7)) continue;
      s.done = true;
      const r = { x: s.x, y: s.y, len: 0, p: 0, next: 1, age: 0, hold: s.hold, hit: new Set(), spikes: [] }; // tŕne = korene bez ďalšieho postupu, ostanú, kým držia
      const n = Math.round(s.R * 0.9);
      for (let q = 0; q < n; q++) { const a = q * 2.39996 + s.seed, d = Math.sqrt((q + 0.5) / n), c = Math.cos(a) * d; r.spikes.push({ x: s.x + c * s.R, y: s.y + Math.sin(a) * d * s.R * 0.7, at: d * 0.12, h: 8 + Math.random() * 5, lean: -c * 5, leaf: q % 3 === 0 }); }
      st.roots.push(r);
      for (const e of st.enemies) {
        if (e.dead || e.d.fly || Math.hypot(e.x - s.x, (e.y - s.y) / 0.7) >= s.R + 2) continue;
        damage(e, s.dmg);
        if (e.dead) continue;
        const big = bigFoe(e), h = big ? 0.6 : s.hold;
        e.stunT = Math.max(e.stunT || 0, h); e.rootT = Math.max(e.rootT || 0, h); if (big) e.chillT = Math.max(e.chillT || 0, s.hold); else e.kb = null;
      }
      for (let q = 0; q < 18; q++) { const a = Math.random() * 6.28, v = 18 + Math.random() * 30; part(s.x + Math.cos(a) * 4, s.y, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 24, 0.5, q % 3 ? ELF_BARK[1 + q % 3] : '#5cc25a', 90); }
      st.shake = Math.max(st.shake, 0.18); AUDIO.play('boom');
    }
    st.snares = (st.snares || []).filter(s => !s.done);
    for (const r of st.roots || []) { // korene vyrážajú zo zeme jeden za druhým smerom od strážcu
      r.age += dt;
      if (r.p < r.len) {
        r.p = Math.min(r.len, r.p + 170 * dt);
        while (r.next <= r.p) {
          const j = (Math.random() - 0.5) * 7, x = r.x + r.ux * r.next - r.uy * j, y = r.y + r.uy * r.next + r.ux * j * 0.7;
          r.spikes.push({ x, y, at: r.age, h: 9 + Math.random() * 6, lean: (Math.random() - 0.5) * 5, leaf: Math.random() < 0.5 });
          part(x, y, (Math.random() - 0.5) * 30, -20 - Math.random() * 16, 0.45, ELF_BARK[1 + Math.floor(Math.random() * 3)], 90);
          r.next += 3;
        }
        const hx = r.x + r.ux * r.p, hy = r.y + r.uy * r.p;
        for (const e of st.enemies) {
          if (e.dead || e.d.fly || r.hit.has(e) || Math.hypot(e.x - hx, (e.y - hy) / 0.8) > 10) continue;
          r.hit.add(e); damage(e, r.dmg);
          if (e.dead) continue;
          if (bigFoe(e)) { e.stunT = Math.max(e.stunT || 0, 0.5); e.chillT = Math.max(e.chillT || 0, r.hold); }
          else { e.stunT = Math.max(e.stunT || 0, r.hold); e.kb = null; }
          e.rootT = Math.max(e.rootT || 0, bigFoe(e) ? 0.5 : r.hold);
        }
      }
    }
    st.roots = (st.roots || []).filter(r => r.age < r.len / 170 + r.hold + 0.4);
    for (const h of st.grasps || []) { // objatie hája: úponky sa natiahnu a potom pritiahnu nepriateľov k strážcovi
      h.t += dt;
      const p = Math.max(0, Math.min(1, (h.t - 0.18) / 0.4)), k = p * p * (3 - 2 * p);
      for (const o of h.list) {
        if (o.e.dead || o.free) continue;
        o.e.stunT = Math.max(o.e.stunT || 0, h.stun); o.e.kb = null;
        if (p < 1 || !o.done) { o.e.x = o.x + (o.tx - o.x) * k; o.e.y = o.y + (o.ty - o.y) * k; if (p >= 1) o.done = true; }
      }
    }
    st.grasps = (st.grasps || []).filter(h => h.t < h.max);
    for (const e of st.enemies) if (e.rootT > 0) e.rootT -= dt;
    for (const u of st.soldiers.concat(st.king ? [st.king] : [])) {
      if (u.sproutT > 0) { u.sproutT -= dt; if (Math.random() < dt * 4) part(u.x + (Math.random() - 0.5) * 8, u.y - 2 - Math.random() * 10, (Math.random() - 0.5) * 5, -9, 0.5, ELF_LEAF[2 + Math.floor(Math.random() * 3)], 0); }
      if (u.moonT > 0) { u.moonT -= dt; if (Math.random() < dt * 9) part(u.x + (Math.random() - 0.5) * 12, u.y - 4 - Math.random() * 16, 0, -8, 0.5, Math.random() < 0.6 ? '#c8f8dc' : '#ffffff', 0); }
      if (u.thornT > 0) u.thornT -= dt;
      if (u.huntT > 0) { u.huntT -= dt; if (Math.random() < dt * 9) part(u.x + (Math.random() - 0.5) * 12, u.y - 2 - Math.random() * 16, 0, -10, 0.5, Math.random() < 0.5 ? '#f0c848' : '#a8ec8c', 0); }
    }
  }
  // zásah šípu lovkyne: pár lístkov; v loveckom inštinkte z neho vyletí ďalší šíp na najbližšieho iného nepriateľa (raz)
  function leafHit(p) {
    for (let q = 0; q < 4; q++) part(p.tx, p.ty, (p.vx || 0) * 24 + (Math.random() - 0.5) * 30, (p.vy || 0) * 24 - Math.random() * 16, 0.3, ELF_LEAF[1 + q], 40);
    if (!p.hop) return;
    let best = null, bd = 46;
    for (const e of st.enemies) { if (e.dead || e === p.tgt || e.y < G.gy0 - 2) continue; const d = Math.hypot(e.x - p.tx, e.y - e.h * 0.5 - p.ty); if (d < bd) { bd = d; best = e; } }
    if (best) st.proj.push({ k: 'leaf', glow: true, x: p.tx, y: p.ty, tgt: best, tx: best.x, ty: best.y - best.h * 0.5, dmg: p.dmg * p.hop, spd: 290, splash: 0, vx: 0, vy: -1 });
  }
  // šíp lovkyne: biela strela so zeleným operením a tmavým lemom; žiariaci (vejár, inštinkt) má za sebou svetlú zelenú stopu
  function drawLeafArrow(x, y, ux, uy, glow, a = 1) {
    const L = 14, ox = Math.abs(ux) > Math.abs(uy) ? 0 : 0.5, oy = 0.5 - ox;
    if (glow) for (let k = L + 22; k >= 2; k--) { g.globalAlpha = a * 0.55 * (1 - k / (L + 23)); const w = k < L ? 1.5 : 1; fpx(x - ux * k / 2 - w / 2 + 0.25, y - uy * k / 2 - w / 2 + 0.25, k < L ? '#a8ec8c' : '#5cc25a', w, w); }
    g.globalAlpha = a;
    for (let k = 0; k < L; k++) for (const s of [1, -1]) fpx(x - ux * k / 2 + ox * s, y - uy * k / 2 + oy * s, '#10281a');
    for (let k = 0; k < L; k++) fpx(x - ux * k / 2, y - uy * k / 2, k < 3 ? '#ffffff' : k > L - 5 ? (k % 2 ? '#a8ec8c' : '#5cc25a') : '#f0ead8');
    for (const s of [1, -1]) fpx(x - ux * (L - 2) / 2 + ox * 2 * s, y - uy * (L - 2) / 2 + oy * 2 * s, '#5cc25a'); // operenie
    g.globalAlpha = 1;
  }
  // nastražená pasca: veniec tŕnistých úponkov na zemi s jemne pulzujúcim svetlom, aby hráč vedel, kde čaká
  function drawSnare(s, time) {
    const k = Math.min(1, s.age / 0.35), R = 7 * k, pu = 0.5 + 0.5 * Math.sin(time * 3 + s.seed);
    g.globalAlpha = 0.22 + 0.14 * pu; g.fillStyle = '#a8ec8c'; g.beginPath(); g.ellipse(s.x, s.y, R + 2, (R + 2) * 0.6, 0, 0, 6.29); g.fill(); g.globalAlpha = 1;
    for (let b = 0; b < 2; b++) for (let j = 0; j < 64; j++) { // dva prepletené úponky
      const an = j / 64 * 6.283, r = R + Math.sin(an * 5 + b * 3.14 + s.seed) * 1.2, x = s.x + Math.cos(an) * r, y = s.y + Math.sin(an) * r * 0.6;
      fpx(x, y + 0.5, '#2a1a10', 1, 0.5); fpx(x, y, b ? '#5a3a22' : '#8a5e36', 1, 0.5);
    }
    for (let j = 0; j < 10; j++) { // tŕne smerom dovnútra a hore, medzi nimi lístky
      const an = j / 10 * 6.283 + s.seed, x = s.x + Math.cos(an) * R, y = s.y + Math.sin(an) * R * 0.6, inx = -Math.cos(an);
      if (j % 3 === 2) { fpx(x - 1, y - 1, '#2f8a3e', 1.5, 0.5); fpx(x - 0.5, y - 1.5, '#a8ec8c', 1, 0.5); continue; }
      for (let q = 0; q < 5 * k; q++) { const px = x + inx * q * 0.4, w = q < 2 ? 1 : 0.5; fpx(px - 0.5, y - q * 0.5, '#2a1a10', w + 1, 0.5); fpx(px, y - q * 0.5, q > 2 ? '#f0dcb0' : '#b88850', w, 0.5); }
    }
  }
  // lovecký inštinkt: pri nohách lovkyne krúži veniec zlatých a zelených lístkov
  function drawHunt(k, time, front) {
    const a = Math.min(1, k.huntT / 0.4);
    for (let i = 0; i < 14; i++) {
      const an = i / 14 * 6.283 + time * 3.2, s = Math.sin(an); if ((s > 0) !== front) continue;
      const x = k.x + Math.cos(an) * 10, y = k.y + s * 5 - 1 - Math.sin(time * 5 + i) * 1.2, c = i % 3 ? ['#5cc25a', '#a8ec8c'][i % 2] : '#f0c848';
      g.globalAlpha = a; fpx(x - 0.5, y + 0.5, '#12401e', 2, 0.5); fpx(x - 0.5, y, c, 2, 0.5); fpx(x, y - 0.5, c, 1, 0.5);
    }
    g.globalAlpha = 1;
  }
  // listový víchor: lievik z krúžiacich listov, medzi nimi svetlé pásy vetra, na zemi točiaci sa kruh
  const GALE_LEAF = ['#2f8a3e', '#5cc25a', '#8ee070', '#c8f8a0', '#f0e070']; // svetlé lístie, aby bolo víchor vidno aj na tráve a nad hordou
  function drawGale(w) {
    const a = Math.min(1, w.age / 0.2, w.left / 14 + 0.15), t = w.age, R = w.R, H = 46;
    g.globalAlpha = 0.3 * a; g.fillStyle = '#d8f8c8'; g.beginPath(); g.ellipse(w.x, w.y + 1, R * 1.05, R * 0.6, 0, 0, 6.29); g.fill();
    for (let b = 0; b < 10; b++) { // pásy vetra: smerom hore sa lievik rozširuje a mierne sa vlní
      const h = b * H / 10, r = R * (0.45 + 0.085 * b), sw = Math.sin(t * 4 + b * 0.6) * 2, ph = t * (9 - b * 0.4) + b * 1.9, n = Math.round(r * 6);
      for (let j = 0; j < n; j++) { const f = j / n, an = ph + f * 4.2, bk = Math.sin(an) < 0; g.globalAlpha = a * f * (bk ? 0.45 : 0.95); fpx(w.x + sw + Math.cos(an) * r, w.y - h + Math.sin(an) * r * 0.36, f > 0.6 ? '#ffffff' : '#c8f0c0', 0.5, bk ? 0.5 : 1); }
    }
    for (let k = 0; k < 170; k++) { // listy: každý má výšku, polomer a rýchlosť; otáčaním sa mení jeho šírka
      const u = (k * 0.618034 + w.seed) % 1, up = (u + t * 0.35) % 1, h = up * H, r = R * (0.42 + 0.85 * up) * (0.75 + 0.3 * ((k * 0.381966) % 1)), an = k * k * 0.713 + t * (8.5 - up * 3), x = w.x + Math.sin(t * 4 + up * 6) * 2 + Math.cos(an) * r, y = w.y - h + Math.sin(an) * r * 0.36, back = Math.sin(an) < 0;
      g.globalAlpha = a * (up > 0.85 ? (1 - up) / 0.15 : 1);
      const c = GALE_LEAF[back ? k % 2 : 1 + k % 4], wide = Math.abs(Math.sin(an * 2 + k)) > 0.4, d = k % 2 ? 0.5 : -0.5;
      if (!back) fpx(x - 0.5, y + 1, '#12401e', wide ? 3 : 2, 0.5); // tmavá spodná hrana listu
      fpx(x, y, c, wide ? 2.5 : 1.5, 0.5); fpx(x + 0.5, y + d, c, wide ? 1.5 : 1, 0.5);
      if (!back && k % 3 === 0) fpx(x + 0.5, y, '#f4ffe8', 1, 0.5);
    }
    g.globalAlpha = 1;
  }
  // letiaci mesačný kosák: oblúk natočený v smere letu, v strede hrubší, biela hrana vpredu a zelenkavý dosvit za ním
  function drawMoonBlade(m) {
    const a = Math.min(1, m.left / 18), an = Math.atan2(m.uy, m.ux);
    for (let q = 3; q >= 0; q--) {
      const ox = m.x - m.ux * q * 3.5, oy = m.y - m.uy * q * 3.5;
      for (let j = -26; j <= 26; j++) {
        const f = j / 26, th = an + f * 1.35, w = 2.6 * (1 - f * f);
        for (let r = 0; r <= w; r += 0.5) {
          g.globalAlpha = a * (q ? 0.22 / q : 1);
          const R = 8 - r, cx = ox - m.ux * 4 + Math.cos(th) * R, cy = oy - m.uy * 4 + Math.sin(th) * R;
          fpx(cx, cy, q ? '#7ad8a8' : r < 0.5 ? '#ffffff' : r < 1.5 ? '#e0ffec' : '#7ad8a8');
        }
      }
    }
    g.globalAlpha = 1;
  }
  // koreň zo zeme: zahnutý, dole hrubý, hore ostrý; svetlo zľava, na niektorých lístok
  function drawRootSpike(s, r) {
    const t = r.age - s.at, end = r.len / 170 + r.hold + 0.4 - r.age, k = Math.min(1, t / 0.1) * Math.min(1, Math.max(0, end / 0.45)), H = s.h * k;
    if (H < 0.5) return;
    g.globalAlpha = 0.6; fpx(s.x - 2.5, s.y, '#2a1a10', 5, 0.5); fpx(s.x - 1.5, s.y + 0.5, '#2a1a10', 3.5, 0.5); g.globalAlpha = 1; // rozrytá hlina
    const D = Math.round((s.h - H) * 2) / 2; // o toľko je koreň zasunutý v zemi: vidno vrchnú časť, špička je hore až do konca
    for (let q = 0; q < H; q += 0.5) {
      const y = q + D, f = Math.min(1, y / s.h), w = Math.max(0.5, 3 * (1 - f)), x = s.x + s.lean * f * f + Math.sin(f * 5 + s.lean) * 0.6;
      fpx(x - w / 2 - 0.5, s.y - q, '#2a1a10', w + 1, 0.5);
      fpx(x - w / 2, s.y - q, '#8a5e36', w, 0.5); fpx(x - w / 2, s.y - q, '#b88850', 0.5, 0.5); if (w > 1) fpx(x + w / 2 - 0.5, s.y - q, '#5a3a22', 0.5, 0.5);
      if (Math.round(y * 2) % 7 === 3 && f > 0.25 && f < 0.8) fpx(x + w / 2, s.y - q - 0.5, '#d8b880', 1, 0.5); // tŕň
    }
    if (s.leaf && s.h * 0.6 - D > 1) { const x = s.x + s.lean * 0.36, y = s.y - s.h * 0.6 + D; fpx(x - 2.5, y - 0.5, '#2f8a3e', 1.5, 0.5); fpx(x - 2, y - 1, '#5cc25a', 1.5, 0.5); }
  }
  // chytený nepriateľ: korene omotané okolo nôh
  function drawRooted(e) {
    const w = Math.max(5, (e.w || 10) * 0.45), a = Math.min(1, e.rootT / 0.3);
    g.globalAlpha = a;
    for (let b = 0; b < 3; b++) for (let j = 0; j <= 24; j++) {
      const f = j / 24, an = f * Math.PI, x = e.x + Math.cos(an) * w, y = e.y - b * 2 + Math.sin(an) * 2 + (f - 0.5) * (b % 2 ? 2 : -2);
      fpx(x, y + 0.5, '#2a1a10', 0.5, 0.5); fpx(x, y - 0.5, b === 1 ? '#5a3a22' : '#8a5e36', 0.5, 1); if (j % 6 === 2) fpx(x, y - 1, '#5cc25a', 1, 0.5);
    }
    g.globalAlpha = 1;
  }
  // tŕnistá kôra: veniec tŕnistých koreňov okolo nôh strážcu (zadná polovica za ním, predná pred ním)
  function drawThorns(k, front) {
    const a = Math.min(1, k.thornT / 0.4), grow = Math.min(1, (k.thornM - k.thornT) / 0.25), t = performance.now() / 1000;
    g.globalAlpha = a;
    for (let i = 0; i < 16; i++) {
      const an = i / 16 * 6.283 + 0.2, s = Math.sin(an); if ((s > 0) !== front) continue;
      const x = k.x + Math.cos(an) * 12, y = k.y + 1 + s * 6, H = (i % 2 ? 11 : 8) * grow, out = Math.cos(an) * 5;
      for (let h = 0; h < H; h += 0.5) { const f = h / 11, w = Math.max(0.5, 3 * (1 - f)), px = x + out * f * f; fpx(px - w / 2 - 0.5, y - h, '#2a1a10', w + 1, 0.5); fpx(px - w / 2, y - h, f > 0.45 ? '#f0dcb0' : f > 0.2 ? '#b88850' : '#8a5e36', w, 0.5); }
      if (i % 3 === 0) { fpx(x - 0.5, y - 1.5, '#5cc25a', 1.5, 0.5); fpx(x, y - 2, '#a8ec8c', 0.5, 0.5); }
    }
    for (let j = 0; j < 60; j++) { const an = j / 60 * 6.283, s = Math.sin(an); if ((s > 0) !== front) continue; const wv = Math.sin(an * 8 + t) * 0.5; fpx(k.x + Math.cos(an) * 12, k.y + 1 + s * 6 + wv, j % 3 ? '#5a3a22' : '#8a5e36', 1, 1); }
    g.globalAlpha = 1;
  }
  // znovuzrodenie: okolo nôh vojaka veniec lístkov a nad hlavou klíčok, kým ho semienko chráni
  function drawSprout(u, time) {
    const a = Math.min(1, u.sproutT / 0.5), y = Math.round(u.y - 17) + Math.sin(time * 3 + (u.slot || 0)) * 0.5;
    g.globalAlpha = 0.85 * a;
    for (let i = 0; i < 10; i++) { const an = i / 10 * 6.283 + time * 0.8; fpx(u.x + Math.cos(an) * 5, u.y + 0.5 + Math.sin(an) * 2.5, i % 2 ? '#5cc25a' : '#a8ec8c', 1, 0.5); }
    g.globalAlpha = a;
    for (const [dx, dy, c, w] of [[0, 1.5, '#1e5a2c', 0.5], [0, 1, '#2f8a3e', 0.5], [0, 0.5, '#2f8a3e', 0.5], [-1.5, 0, '#5cc25a', 1.5], [0.5, 0, '#5cc25a', 1.5], [-2, -0.5, '#a8ec8c', 1.5], [1, -0.5, '#a8ec8c', 1.5], [-2, -1, '#1e5a2c', 1], [1.5, -1, '#1e5a2c', 1]]) fpx(u.x + dx, y + dy, c, w, 0.5);
    g.globalAlpha = 1;
  }
  // objatie hája: od strážcu ku každému chytenému vedie vlniaci sa koreň, ktorý sa pri ťahaní skracuje
  function drawGrasp(h) {
    const ext = Math.min(1, h.t / 0.18), a = Math.min(1, (h.max - h.t) / 0.25);
    for (const o of h.list) {
      const dx = o.e.x - h.x, dy = o.e.y - h.y, L = Math.hypot(dx, dy) || 1, n = Math.ceil(L * 2 * ext), nx = -dy / L, ny = dx / L;
      for (let j = 0; j < n; j++) {
        const f = j / (L * 2), wv = Math.sin(f * 14 + o.seed + h.t * 5) * 2.2 * Math.sin(Math.min(1, f) * Math.PI), x = h.x + dx * f + nx * wv, y = h.y + dy * f + ny * wv * 0.7, w = 2.5 - 1.5 * f;
        g.globalAlpha = a; fpx(x - w / 2, y + 0.5, '#2a1a10', w, 1); fpx(x - w / 2, y - 0.5, '#8a5e36', w, 1); fpx(x - w / 2, y - 0.5, '#b88850', w * 0.5, 0.5);
        if (j % 11 === 5) { fpx(x + (j % 2 ? 1 : -2), y - 1, '#5cc25a', 1.5, 0.5); fpx(x + (j % 2 ? 1.5 : -1.5), y - 1.5, '#a8ec8c', 0.5, 0.5); }
      }
    }
    g.globalAlpha = 1;
  }
  // tekutý piesok v jemnej mriežke: tmavšia prepadnutá jama, zrnká stekajú v špirále do stredu, okraj sa vlní
  function drawSink(s, time) {
    const a = Math.min(1, s.t / 0.4, (s.max - s.t) / 0.3 + 0.2), R = s.R, ry = R * 0.55;
    g.globalAlpha = 0.55 * a; g.fillStyle = '#a8885a'; g.beginPath(); g.ellipse(s.x, s.y, R, ry, 0, 0, 6.29); g.fill();
    g.globalAlpha = 0.5 * a; g.fillStyle = '#8a6a40'; g.beginPath(); g.ellipse(s.x, s.y + 0.5, R * 0.62, ry * 0.62, 0, 0, 6.29); g.fill();
    g.globalAlpha = 0.6 * a; g.fillStyle = '#5a3a24'; g.beginPath(); g.ellipse(s.x, s.y + 1, R * 0.22, ry * 0.22, 0, 0, 6.29); g.fill();
    for (let k = 0; k < 110; k++) { // zrnká: krúžia a padajú k stredu, potom sa objavia znova na okraji
      const u = ((k * 0.618034 + s.seed + time * 0.35) % 1), rr = 1 - u, ang = k * 2.399 + u * 5 + s.seed;
      g.globalAlpha = a * (0.4 + 0.6 * rr); fpx(s.x + Math.cos(ang) * R * rr, s.y + Math.sin(ang) * ry * rr, k % 5 === 0 ? '#3a2a1c' : k % 2 ? '#e8dcc4' : '#d8bc8c');
    }
    for (let j = 0; j < 60; j++) { const ang = j / 60 * 6.283, w = 1 + 0.06 * Math.sin(ang * 5 + time * 4); g.globalAlpha = a * 0.8; fpx(s.x + Math.cos(ang) * R * w, s.y + Math.sin(ang) * ry * w, '#e8dcc4'); } // zvlnený okraj
    g.globalAlpha = 1;
  }
  // krvavé oko v jemnej mriežke: na zemi červený kruh so značkami, nad ním vo vzduchu oko (biela očná guľa, červená dúhovka, čierna zrenica),
  // ktoré sa otvorí, pomaly žmurká a na konci sa zavrie
  function drawBloodEyeGround(o, time) {
    const a = Math.min(1, o.t / 0.4, (o.max - o.t) / 0.25), R = o.R, ry = R * 0.7, n = Math.max(40, Math.round(R * 7));
    g.globalAlpha = 0.18 * a; g.fillStyle = '#a81010'; g.beginPath(); g.ellipse(o.x, o.y, R, ry, 0, 0, 6.29); g.fill();
    for (let j = 0; j < n; j++) { const ang = j / n * 6.283 - time * 0.4; if (j % 5 > 2) continue; g.globalAlpha = 0.8 * a; fpx(o.x + Math.cos(ang) * R, o.y + Math.sin(ang) * ry, j % 5 === 0 ? '#ff9080' : '#c81818'); }
    g.globalAlpha = 1;
  }
  function drawBloodEye(o, time) {
    const a = Math.min(1, o.t / 0.4, (o.max - o.t) / 0.25), open = Math.min(1, (o.max - o.t) / 0.35, o.t / 0.3) * (Math.sin(time * 1.3) > 0.97 ? 0.2 : 1);
    const cx = o.x, cy = o.y - o.R * 0.7 - 12 + Math.sin(time * 2) * 1, W = 11, H = Math.max(0.5, 6 * open);
    for (let y = -H - 1; y <= H + 1; y += 0.5) for (let x = -W - 1; x <= W + 1; x += 0.5) { // mandľový tvar: viečka sa zbiehajú do špičiek
      const lid = H * (1 - (x * x) / (W * W)), ay = Math.abs(y);
      if (lid <= 0 && Math.abs(x) > W) continue;
      if (ay > lid + 1) continue;
      if (ay > lid) { g.globalAlpha = a; fpx(cx + x, cy + y, '#3a0606'); continue; } // tmavý lem viečok
      const r = Math.hypot(x, y);
      g.globalAlpha = a; fpx(cx + x, cy + y, r < 1.6 ? '#0e0b08' : r < 4.6 ? (r < 3 ? '#ff5040' : r < 3.8 ? '#c81818' : '#7a0c10') : y < -lid * 0.45 ? '#e8c8b8' : '#f8ece4');
    }
    if (open > 0.5) { g.globalAlpha = a; fpx(cx - 1.5, cy - 2, '#ffffff'); fpx(cx - 1, cy - 2, '#ffffff'); } // odlesk
    for (let k = 0; k < 6; k++) { const u = (time * 0.6 + k / 6) % 1; g.globalAlpha = a * (1 - u) * 0.8; fpx(cx + Math.cos(k * 1.7) * (W + 2) * (1 - u * 0.4), cy + Math.sin(k * 1.7) * 3 + u * (o.R * 0.7 + 8), '#ff5040'); } // kvapky svetla padajú k zemi
    g.globalAlpha = 1;
  }
  // nad označeným nepriateľom malé červené oko (jemná mriežka)
  function drawEyeMark(e, time) {
    const x = e.x, y = Math.round(e.y - (e.h || 10) - 5) + Math.sin(time * 4 + (e.ph || 0)) * 0.5, a = Math.min(1, e.markT / 0.3);
    for (const [dx, dy, c] of [[-1.5, 0, '#5a0808'], [-1, -0.5, '#f0e0d0'], [-0.5, -0.5, '#c81818'], [0, -0.5, '#c81818'], [0.5, -0.5, '#f0e0d0'], [1, 0, '#5a0808'], [-1, 0, '#f0e0d0'], [-0.5, 0, '#ff5040'], [0, 0, '#0e0b08'], [0.5, 0, '#f0e0d0'], [-1, 0.5, '#5a0808'], [-0.5, 0.5, '#c81818'], [0, 0.5, '#c81818'], [0.5, 0.5, '#5a0808']]) { g.globalAlpha = a; fpx(x + dx, y + dy, c); }
    g.globalAlpha = 1;
  }
  // krvavý lúč v jemnej mriežke: lomená čiara od kameňa cez zasiahnutých, biele jadro, červený okraj, mihotá sa a zhasne
  function drawRedChain(c) {
    const a = c.t / c.max;
    for (let i = 0; i < c.pts.length - 1; i++) {
      const p0 = c.pts[i], p1 = c.pts[i + 1], L = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, n = Math.ceil(L * 2), nx = -(p1.y - p0.y) / L, ny = (p1.x - p0.x) / L;
      for (let j = 0; j <= n; j++) {
        const f = j / n, w = Math.sin(f * Math.PI) * Math.sin(f * 17 + c.seed + i * 3 + c.t * 40) * 2.2, x = p0.x + (p1.x - p0.x) * f + nx * w, y = p0.y + (p1.y - p0.y) * f + ny * w;
        g.globalAlpha = a * 0.55; fpx(x - 0.5, y, '#8a0c0c', 1.5, 0.5); fpx(x, y - 0.5, '#8a0c0c', 0.5, 1.5);
        g.globalAlpha = a; fpx(x, y, a > 0.6 ? '#ffe0d0' : '#ff5040');
      }
    }
    g.globalAlpha = 1;
  }
  function drawSunRay(r) {
    if (r.delay > 0.12) return;
    const pre = r.delay > 0, p = pre ? 0 : 1 - r.t / 0.5, a = pre ? 0.35 : 1 - p, top = r.y - 140, w = pre ? 1 : 2.5 + 2 * (1 - p);
    g.globalAlpha = 0.45 * a; for (let y = top; y < r.y; y += 0.5) fpx(r.x - w, y, '#f0c848', w * 2, 0.5);
    g.globalAlpha = 0.9 * a; for (let y = top; y < r.y; y += 0.5) fpx(r.x - w * 0.35, y, y > r.y - 30 ? '#ffffff' : '#fff2b0', w * 0.7, 0.5);
    if (!pre) { g.globalAlpha = 0.6 * a; g.strokeStyle = '#f0c848'; g.lineWidth = 0.5; g.beginPath(); g.ellipse(r.x, r.y, 6 + 10 * p, (6 + 10 * p) * 0.5, 0, 0, 6.29); g.stroke(); }
    g.globalAlpha = 1;
  }
  function drawClouds(time) {
    for (const c of st.clouds) if (c.sand) drawSand(c, time);
    for (const c of st.clouds) {
      if (c.sand) continue;
      const a = Math.min(1, c.t / 0.4, (c.max - c.t) / 0.4 + 0.15), R = c.R, ry = R * 0.55;
      g.save();
      g.globalCompositeOperation = 'lighter'; // žiara plynu na zemi
      g.globalAlpha = 0.35 * a; g.fillStyle = '#3a8a2a'; g.beginPath(); g.ellipse(c.x, c.y, R + 2, ry + 1.5, 0, 0, 6.29); g.fill();
      g.globalAlpha = (0.22 + 0.08 * Math.sin(time * 6)) * a; g.fillStyle = '#7ad040'; g.beginPath(); g.ellipse(c.x, c.y - 1, R * 0.7, ry * 0.65, 0, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.5 * a; fDisc(c.x, c.y, R, ry, '#10300c'); // tmavá škvrna, z ktorej plyn šľahá
      g.globalAlpha = 0.6 * a; fDisc(c.x, c.y, R - 1.5, ry - 1, '#1e4a14');
      const tongues = [];
      const n = Math.round(10 + R * 0.5);
      for (let k = 0; k < n; k++) { // jazyky plynu rozložené po ploche (stále miesta, mihocú sa)
        const u = (k * 0.618034 + c.x * 0.013) % 1, v = ((k * 0.381966 + c.y * 0.017) % 1);
        const ang = u * 6.283, rr = Math.sqrt(v) * 0.85;
        tongues.push({ x: c.x + Math.cos(ang) * R * rr, y: c.y + Math.sin(ang) * ry * rr, k });
      }
      tongues.sort((p, q) => p.y - q.y);
      for (const tg of tongues) {
        const ph = tg.k * 1.9 + c.x * 0.05, H = (8 + (tg.k % 4) * 2.2) * (0.75 + 0.35 * Math.sin(time * 5 + ph)) * a, W = 2 + (tg.k % 3) * 0.6;
        const steps = Math.max(3, Math.round(H * 2));
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 * a; g.fillStyle = '#7ad040';
        g.beginPath(); g.ellipse(tg.x, tg.y - H * 0.4, W + 1.5, H * 0.6 + 1, 0, 0, 6.29); g.fill(); // žiara jazyka
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.95 * a;
        for (let j = 0; j <= steps; j++) { // od päty k špičke: zužuje sa a mení farbu, špička sa kýve
          const f = j / steps, w = W * Math.pow(1 - f, 0.7) + 0.25, sway = Math.sin(time * 7 + ph + f * 3) * f * 1.6;
          const col = f < 0.2 ? '#2a6a1e' : f < 0.45 ? '#3a8a2a' : f < 0.7 ? '#7ad040' : f < 0.9 ? '#c8f070' : '#f0ffd0';
          fDisc(tg.x + sway, tg.y - f * H, w, 0.5, col);
          if (f > 0.2 && f < 0.75 && w > 0.9) fpx(tg.x + sway - 0.25, tg.y - f * H, f < 0.5 ? '#7ad040' : '#e0ffb0', 0.5, 0.5); // svetlé jadro
        }
        if ((Math.floor(time * 10) + tg.k) % 7 === 0) fpx(tg.x + Math.sin(time * 9 + ph) * 1.5, tg.y - H - 1.5, '#c8f070'); // odtrhnutý jazýček nad špičkou
      }
      g.restore();
    }
  }
  // mláka smoly: tmavohnedá až čierna lesklá kaluž v jemnej mriežke (pol bodu), pomaly bublá a stmavne, kým zaschne
  // dym z komína vyhne a para nad kotlom kuchyne trpaslíkov (hráč aj hrad nepriateľa); x = stred stavby, top = vrch kresby
  function bldPuffs(kind, x, top, t) {
    if (kind === 'workshop') puffs(x + 3, top, t, 11, '#9da3af', '#575b67', 0.6);
    else if (kind === 'chapel') { puffs(x - 2, top + 3, t, 7, '#f0f4f8', '#c4cad4', 0.5); puffs(x + 2, top + 3, t * 0.9 + 1.7, 7, '#f0f4f8', '#c4cad4', 0.45); }
  }
  // obláčiky dymu či pary stúpajúce z bodu (x, y): 3 za sebou, cestou rastú, vietor ich nesie doprava a miznú
  function puffs(x, y, t, h, lite, dark, alpha) {
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.35 + k / 3) % 1, r = 1 + p * 1.5, px = h2(x + p * p * 4 + Math.sin(t * 1.3 + k * 2) * 0.7), py = h2(y - p * h);
      g.globalAlpha = alpha * (p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85);
      fDisc(px, py, r, r, dark); fDisc(px - 0.5, py - 0.5, r * 0.6, r * 0.6, lite);
    }
    g.globalAlpha = 1;
  }
  function fDisc(cx, cy, rx, ry, col) {
    g.fillStyle = col;
    for (let y = -ry; y <= ry + 0.01; y += 0.5) { const w = Math.round(rx * 2 * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.25)) ** 2))) / 2; g.fillRect(h2(cx - w), h2(cy + y), w * 2 + 0.5, 0.5); }
  }
  function drawPitchPool(pl, time) {
    const a = Math.min(1, pl.t / 0.6), R = pl.R * (0.55 + 0.45 * Math.min(1, (pl.max - pl.t) * 6)), ry = R * 0.5;
    g.globalAlpha = 0.92 * a;
    fDisc(pl.x, pl.y, R + 0.5, ry + 0.5, '#0c0806');
    fDisc(pl.x, pl.y, R, ry, '#241810');
    fDisc(pl.x - 0.5, pl.y - 0.5, Math.max(0.5, R - 2), Math.max(0.5, ry - 1.5), '#3a2818');
    fpx(pl.x - R * 0.45, pl.y - ry * 0.45, '#8a6a48', 1, 0.5); fpx(pl.x - R * 0.45, pl.y - ry * 0.45, '#c8a880'); // lesk
    const ph = (time * 1.2 + pl.x * 0.13) % 1; // bublina na hladine: nafúkne sa a praskne
    if (ph < 0.6) { const bx = pl.x + R * 0.3, by = pl.y + ry * 0.1; fpx(bx - 0.5, by - 0.5, '#5a4430', ph < 0.3 ? 0.5 : 1, ph < 0.3 ? 0.5 : 1); fpx(bx - 0.5, by - 0.5, '#9a7a58'); }
    g.globalAlpha = 1;
  }
  // mláka jedu z orkského kotla: zelená kaluž na zemi, bublá a pomaly vysychá
  function drawPools(time) {
    for (const pl of st.acidPools || []) { // kyselinová mláka po bombe roja: žltozelená, bublá, ku koncu bledne
      const a = Math.min(1, pl.t / 0.6), R = pl.R * (0.5 + 0.5 * Math.min(1, (pl.max - pl.t) * 8)), ry = R * 0.5;
      g.globalAlpha = 0.85 * a;
      fDisc(pl.x, pl.y, R + 0.5, ry + 0.5, '#2a3008');
      fDisc(pl.x, pl.y, R, ry, '#5a6a18');
      fDisc(pl.x - 0.5, pl.y - 0.5, Math.max(0.5, R - 1.5), Math.max(0.5, ry - 1), '#8aa820');
      fDisc(pl.x - 1, pl.y - 0.5, Math.max(0.5, R - 4), Math.max(0.5, ry - 2), '#c8e838');
      for (let k = 0; k < 3; k++) { const ph = (time * 1.8 + k * 0.37 + pl.x * 0.05) % 1, bx = pl.x + (k - 1) * R * 0.45, by = pl.y + ((k * 7) % 3 - 1) * ry * 0.3; if (ph < 0.6) { fpx(bx - 0.5, by - 0.5, '#c8e838', ph < 0.3 ? 0.5 : 1, ph < 0.3 ? 0.5 : 1); fpx(bx - 0.5, by - 0.5, '#f0ff90'); } }
      g.globalAlpha = 1;
    }
    for (const pl of st.pools) {
      if (pl.molten) { drawMolten(pl, time); continue; }
      if (pl.pitch) { drawPitchPool(pl, time); continue; }
      // jemná mriežka (ako smola): tmavý okraj, zelená hladina v troch odtieňoch, lesk a bublinka, ktorá sa nafúkne a praskne
      const a = Math.min(1, pl.t / 0.5), R = pl.R * (0.6 + 0.4 * Math.min(1, (pl.max - pl.t) * 6)), ry = R * 0.5;
      g.globalAlpha = 0.9 * a;
      fDisc(pl.x, pl.y, R + 0.5, ry + 0.5, '#10200a');
      fDisc(pl.x, pl.y, R, ry, '#2a6a1e');
      fDisc(pl.x - 0.5, pl.y - 0.5, Math.max(0.5, R - 1.5), Math.max(0.5, ry - 1), '#3a8a2a');
      fDisc(pl.x - 1, pl.y - 0.5, Math.max(0.5, R - 3.5), Math.max(0.5, ry - 2), '#7ad040');
      fpx(pl.x - R * 0.45, pl.y - ry * 0.45, '#c8f070', 1, 0.5); fpx(pl.x - R * 0.45, pl.y - ry * 0.45, '#f0ffd0'); // lesk
      const ph = (time * 1.5 + pl.x * 0.1) % 1;
      if (ph < 0.6) { const bx = pl.x + R * 0.3, by = pl.y + ry * 0.1; fpx(bx - 0.5, by - 0.5, '#7ad040', ph < 0.3 ? 0.5 : 1, ph < 0.3 ? 0.5 : 1); fpx(bx - 0.5, by - 0.5, '#e0ffb0'); }
      g.globalAlpha = 1;
    }
  }
  // nápor vojvodu: rúti sa k cieľu, každého na ceste raz zraní, odhodí nabok a omráči (bossov a obrov len zraní a omráči)
  function updateCharge(k, dt) {
    const c = k.charge, dx = c.tx - k.x, dy = c.ty - k.y, d = Math.hypot(dx, dy), v = 110 * dt;
    k.flash = Math.max(0, k.flash - dt); k.anim += dt * 12;
    if (d <= v) { k.x = c.tx; k.y = c.ty; k.charge = null; st.shake = Math.max(st.shake, 0.2); AUDIO.play('thud'); }
    else {
      const nx = k.x + dx / d * v, ny = k.y + dy / d * v, t = tileAt(nx, ny);
      if (!knightPass(t.c, t.r)) { k.charge = null; st.shake = Math.max(st.shake, 0.2); AUDIO.play('thud'); } // nápor sa zastaví o hradbu
      else { k.x = nx; k.y = ny; }
    }
    if (Math.random() < 0.7) part(k.x + (Math.random() - 0.5) * 12, k.y, (Math.random() - 0.5) * 20, -6 - Math.random() * 10, 0.4, '#b8a890', 0); // prach spod láb
    const ux = d > 0.5 ? dx / d : 0, uy = d > 0.5 ? dy / d : -1;
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || c.hit.has(e) || Math.hypot(e.x - k.x, (e.y - k.y) / 0.7) > 11) continue;
      c.hit.add(e); damage(e, c.dmg);
      e.stunT = Math.max(e.stunT || 0, e.d.boss || e.d.giant ? 0.5 : 1.2);
      if (!e.d.boss && !e.d.giant) { // odhodí kolmo na smer náporu, na tú stranu, kde nepriateľ stojí
        const side = (e.x - k.x) * -uy + (e.y - k.y) * ux >= 0 ? 1 : -1, px = -uy * side, py = ux * side;
        e.kb = { vx: (px * 22 + ux * 10) / 0.25, vy: (py * 22 + uy * 10) * 0.7 / 0.25, t: 0.25 };
      }
      for (let q = 0; q < 5; q++) part(e.x, e.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 30, 0.35, q % 2 ? '#f8d048' : '#ffffff', 60);
      AUDIO.play('clang');
    }
  }
  // zúrivosť (odpočet a červené iskry) a letiace sekery náčelníka
  function updateChiefFx(dt) {
    for (const u of st.soldiers.concat(st.king ? [st.king] : [])) {
      if (u.rageT > 0) {
        u.rageT -= dt;
        if (Math.random() < dt * 8) part(u.x + (Math.random() - 0.5) * 8, u.y - 4 - Math.random() * 10, (Math.random() - 0.5) * 6, -14, 0.4, Math.random() < 0.6 ? '#e84838' : '#ff9a80', 0);
      }
      if (u.hideT > 0) { // medvedia koža: z chránených stúpajú chumáče hnedej srsti a kostené úlomky
        u.hideT -= dt;
        if (Math.random() < dt * 6) part(u.x + (Math.random() - 0.5) * 8, u.y - 4 - Math.random() * 10, (Math.random() - 0.5) * 6, -10, 0.5, Math.random() < 0.6 ? '#a86c38' : '#eee6cc', 0);
      }
      if (u.stoneT > 0) { u.stoneT -= dt; if (Math.random() < dt * 5) part(u.x + (Math.random() - 0.5) * 12, u.y - 2 - Math.random() * 16, (Math.random() - 0.5) * 6, 6, 0.5, Math.random() < 0.6 ? '#8a6a40' : '#d8bc8c', 60); } // kamenné telo: padá z golema štrk
      if (u.sunT > 0) { u.sunT -= dt; if (Math.random() < dt * 6) part(u.x + (Math.random() - 0.5) * 8, u.y - 2 - Math.random() * 14, 0, -12, 0.5, Math.random() < 0.6 ? '#f0c848' : '#fff2b0', 0); } // požehnanie slnka: zlaté iskry
      if (u.oathT > 0) { u.oathT -= dt; if (Math.random() < dt * 5) part(u.x + (Math.random() - 0.5) * 8, u.y - 2 - Math.random() * 14, 0, -10, 0.5, Math.random() < 0.5 ? '#54406e' : '#35ddda', 0); } // prísaha za hrobom
      if (u.immT > 0) { u.immT -= dt; if (Math.random() < dt * 14) part(u.x + (Math.random() - 0.5) * 10, u.y - Math.random() * 16, (Math.random() - 0.5) * 8, -16, 0.4, Math.random() < 0.5 ? (isElf() ? '#e8ffd8' : '#aaffff') : isElf() ? '#5cc25a' : '#35ddda', 0); } // nezraniteľná
      if (u.feastT > 0) { u.feastT -= dt; if (Math.random() < dt * 6) part(u.x + (Math.random() - 0.5) * 10, u.y - 6 - Math.random() * 12, 0, -8, 0.5, Math.random() < 0.6 ? '#c81818' : '#ff6a50', 0); }
    }
    for (const b of st.banners) b.t -= dt; st.banners = st.banners.filter(b => b.t > 0); // čierne prápory rytierky
    for (const f of st.reapFx) f.t += dt; st.reapFx = st.reapFx.filter(f => f.t < f.max);
    for (const a of st.axes) {
      a.rot += dt * 22;
      const k = st.king;
      if (!a.back) {
        a.t += dt;
        const p = Math.min(1, a.t / a.dur);
        a.x = a.sx + (a.tx - a.sx) * p; a.y = a.sy + (a.ty - a.sy) * p;
        if (p >= 1) { a.back = true; a.hit = new Set(); }
      } else { // späť do ruky náčelníka (aj keď sa medzitým pohol); keď padne, sekera dopadne na zem
        const hx = k && !k.dead ? k.x : a.sx, hy = k && !k.dead ? k.y - 8 : a.sy, d = Math.hypot(hx - a.x, hy - a.y), v = 190 * dt;
        if (d <= v + 2) { a.done = true; continue; }
        a.x += (hx - a.x) / d * v; a.y += (hy - a.y) / d * v;
      }
      for (const e of st.enemies) if (!e.dead && !a.hit.has(e) && Math.hypot(e.x - a.x, (e.y - e.h * 0.4) - a.y) < 8) {
        a.hit.add(e); damage(e, a.dmg);
        for (let q = 0; q < 4; q++) part(e.x, e.y - 6, (Math.random() - 0.5) * 40, -Math.random() * 25, 0.3, '#e84838', 90);
      }
      for (const o of campLive()) if (!a.hit.has(o) && Math.hypot(o.x - a.x, o.y - 8 - a.y) < 12) { a.hit.add(o); hitCamp(o, a.dmg * 0.6); }
    }
    st.axes = st.axes.filter(a => !a.done);
  }
  // letiaca sekera: drevené porisko a oceľová čepeľ, točí sa okolo stredu
  const AXE_IMG = (() => {
    const c = document.createElement('canvas'); c.width = 11; c.height = 11;
    const x = c.getContext('2d'), px = (a, b, col) => { x.fillStyle = col; x.fillRect(a, b, 1, 1); };
    for (let i = 2; i <= 9; i++) { px(i, 10 - i + 1, '#1c140e'); px(i, 10 - i, '#a86c38'); }
    for (let yy = 0; yy <= 4; yy++) for (let xx = 6; xx <= 10; xx++) if (xx - 6 + yy <= 5 && !(xx === 6 && yy === 4)) px(xx, yy, xx === 10 || yy === 0 ? '#f4f4f8' : '#a0a0aa');
    return c;
  })();
  function drawAxes() {
    for (const a of st.axes) {
      g.save(); g.translate(Math.round(a.x), Math.round(a.y)); g.rotate(Math.round(a.rot / (Math.PI / 4)) * Math.PI / 4); // otočenie po 45° ostane pixelové
      g.drawImage(AXE_IMG, -5, -5); g.restore();
    }
  }
  function update(dt) {
    if (st.spawnQ.length) {
      st.spawnT -= dt;
      if (st.spawnT <= 0) { spawnFromCamp(st.spawnQ.shift()); st.spawnT = st.spawnQ.length ? st.spawnQ[0].gap : 0; }
    }
    updateGuardians(dt);
    updateAcid(dt);
    for (const e of st.enemies) { if (!e.dead) updateEnemy(e, dt); if (st.phase !== 'battle') return; }
    updateBurrows(dt);
    updateCamp(dt);
    separate();
    keepAshore(st.enemies);
    keepFoesOutOfCamp();
    keepFoesOutOfWalls();
    unstickFoes(dt);
    // budovy
    for (const b of st.blds) {
      b.flash = Math.max(0, b.flash - dt);
      if (isBell(b)) { b.cd -= dt; if (b.cd <= 0 && ringBell(b)) b.cd = bCd(b); }
      else if (isRune(b)) { b.cd -= dt; if (b.cd <= 0 && runeQuake(b)) b.cd = bCd(b); }
      else if (isFirefly(b)) { b.cd -= dt; if (b.cd <= 0 && sendFlies(b)) b.cd = bCd(b); }
      else if (isAnkh(b)) { b.cd -= dt; if (b.cd <= 0 && ankhPulse(b)) b.cd = bCd(b); }
      else if (b.kind === 'tower' || b.kind === 'mage' && !iceMage(b)) { b.cd -= dt; if (b.cd <= 0 && fireFrom(b)) b.cd = bCd(b); }
      else if (b.kind === 'icetower' || iceMage(b)) { b.cd -= dt; if (b.cd <= 0 && fireIce(b)) b.cd = bCd(b); }
      else if (b.kind === 'pitch') { b.cd -= dt; if (b.cd <= 0 && (isSpirit(b) ? soulDrain(b) : isCobra(b) ? fireCobra(b) : isRoot(b) ? growThicket(b) : isFoundry(b) ? pourMetal(b) : firePitch(b))) b.cd = bCd(b); }
      else if (isMirror(b)) mirrorBeam(b, dt);
      else if (isSpring(b)) { b.cd -= dt; if (b.cd <= 0) { springHeal(b); b.cd = 1; } }
      else if (isOssuary(b)) { } // kostnica nestrieľa: pôsobí mŕtva zem (vstávanie kostlivcov v kill)
      else if (isCannon(b)) updateCannon(b, dt);
      else if (b.kind === 'ballista') { b.cd -= dt; b.fired = Math.max(0, (b.fired || 0) - dt); if (b.cd <= 0 && (isTreb(b) ? fireTrebuchet(b) : fireBallista(b))) b.cd = bCd(b); }
      else if (b.unit) { b.unit.cd -= dt; b.unit.swing = Math.max(0, (b.unit.swing || 0) - dt); if (b.unit.cd <= 0 && fireWallUnit(b)) b.unit.cd = uCd(b.unit); }
      else if (homeUnit(b)) updateBarracks(b, dt);
      else if (b.kind === 'range') updateRange(b, dt);
      else if (b.kind === 'falconry' && !isDesert()) updateFalconry(b, dt);
      else if (helperKey(b)) updateHelperHome(b, dt);
      else if (b.kind === 'beartrap' && b.armT > 0) b.armT -= dt;
    }
    // rytieri
    // rytieri: pochodujú pred zónu a bijú sa s najbližšou hordou (kým bojujú, horda stojí)
    const musterY = musterYOf();
    updateFormations(dt, musterY);
    updateBlooms(dt);
    // koľko vojakov už mieri na ktorého nepriateľa – ďalší si radšej vyberú iného (nenahrnú sa všetci na jedného)
    for (const e of st.enemies) e.atkN = 0;
    for (const s of st.soldiers) if (!s.dead && s.tgt && !s.tgt.dead && s.tgt.atkN != null) s.tgt.atkN++;
    const F = st.form;
    if (!st.king || st.king.dead) for (const s of st.soldiers) if (s.hexbat && !s.dead) { // padol šaman: netopiere zo zakliatia sa rozplynú
      s.dead = true;
      for (let k = 0; k < 8; k++) part(s.x + (Math.random() - 0.5) * 6, s.y - 14 + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 16, -6 - Math.random() * 12, 0.6, ['#7ad040', '#3a8a2a', '#2e2a38', '#c8f070'][k % 4], -10);
    }
    for (const s of st.soldiers) {
      if (s.dead) continue;
      if ((s.kb || s.fear) && unitShoved(s, dt)) continue;
      if (s.stunT > 0) { s.stunT -= dt; s.flash = Math.max(0, s.flash - dt); continue; } // omráčený dupnutím veľkráľa
      if (s.helper) { updateHelper(s, dt); continue; }
      if (s.fly) { updateFalcon(s, dt); continue; }
      if (s.archer) { if (armyAttacks() && st.camp && (isAssault() || !nearestFoe(s.x, s.y, false))) assaultArcherSpot(s); updateArcher(s, dt); continue; }
      if (s.siege) { updateSiege(s, dt); continue; }
      if (s.skel) { // kostlivec: vyhrabe sa zo zeme, potom ide na najbližšieho; hrobová stráž sa po čase rozpadne
        if (s.riseT > 0) { s.riseT -= dt; continue; }
        if (s.lifeT != null && (s.lifeT -= dt) <= 0) { s.dead = true; skelCrumble(s); continue; }
        updateFighter(s, dt, s.x, s.y, 70, s.dmg, false, moveKnight); continue; }
      if (isAssault() && armyAttacks()) { assaultKnight(s, dt); continue; } // útok na hrad: bez šíku, každý bojuje alebo búra
      const prev = s.tgt;
      {
        // pešiak drží miesto v šíku a bije sa s tým, kto príde k jeho miestu; po zrážke šíku s hordou siaha ďalej,
        // jazdec sa pohybuje voľne; kto prerazil za šík, toho prenasleduje ktokoľvek
        const sl = s.fslot || { x: G.gx0 + G.cols * T / 2, y: musterY };
        const atk = armyAttacks();
        let aggro = !atk ? (s.ktype === 'rider' ? RIDER_HOLD : HOLD_REACH) : s.ktype === 'rider' ? 9999 : F.contact ? CLASH : ENGAGE; // obrana: drží šík, bije len toho, kto príde k nemu (jazda vyráža skôr)
        if (!atk && st.enemies.some(e => !e.dead && !e.d.fly && enemyFights(e) && Math.hypot(e.x - sl.x, e.y - sl.y) <= HOLD_HELP)) aggro = Math.max(aggro, HOLD_HELP); // obrana: boj pri šíku – pridá sa
        // obrana hradu má prednosť: kto búcha do hradu, po tom ide každý pešiak a jazdec (aj keby mal iný cieľ pri hradbách)
        if (!(s.tgt && !s.tgt.dead && atHall(s.tgt))) { const ht = nearestEnemyWhere(s.x, s.y, atHall, true); if (ht) s.tgt = ht; }
        if (!s.tgt || s.tgt.dead) { const leak = nearestEnemyWhere(s.x, s.y, e => e.y > F.inf.y + 14 && e.y > G.gy0 + 4, true); if (leak) s.tgt = leak; }
        if (s.tgt && !s.tgt.dead && (s.tgt.y > F.inf.y + 14 || atHall(s.tgt))) aggro = 9999;
        // nikto z hordy na dosah zrážky a nikto neprerazil za šík – tlačí dopredu a búra tábor (hordu stretne cestou)
        // búra len stavbu tábora, ku ktorej vedie cesta (najprv hradby a brány, potom to, čo sa za nimi otvorí)
        const cp = atk && st.camp && (!s.tgt || s.tgt.dead) && !nearestEnemy(s.x, s.y, ENGAGE, false, e => !skipped(s, e)) ? nearestReachablePart(s, dt) : null; // nepriateľa, ku ktorému niet cesty (strelec na hradbe), si nevšíma
        if (cp) { s.tgt = null; strikeAt(s, cp.o, cp.sp, dt); }
        else updateFighter(s, dt, sl.x, sl.y, aggro, s.dmg, false, moveKnight);
      }
      if (s.tgt && s.tgt !== prev && !s.tgt.dead) s.tgt.atkN = (s.tgt.atkN || 0) + 1;
    }
    st.soldiers = st.soldiers.filter(s => !s.dead);
    separateSoldiers();
    separateFlyers(st.soldiers.filter(s => s.fly && !s.dead)); separateFlyers(st.enemies.filter(e => !e.dead && e.d.fly && !e.d.swarm)); // vtáky, netopiere a duchovia sa nezlejú do jedného bodu
    keepOutOfWalls();
    // kráľ
    const k = st.king;
    if (k.dead) k.deadT += dt;
    else {
      const hd = heroDef();
      if (k.tpBack > 0) { // čarodejka po údere teleportom: chvíľu stojí na mieste, potom sa vráti k radnici
        k.tpBack -= dt;
        if (k.tpBack <= 0) {
          for (let q = 0; q < 16; q++) part(k.x, k.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 30, 0.5, q % 2 ? '#c8a0ff' : '#ffffff', 20);
          const h = k.tpFrom || heroPos(k); k.x = h.x; k.y = h.y; k.tgt = null; k.next = null; k.tpFrom = null; // späť, odkiaľ sa teleportovala
          for (let q = 0; q < 16; q++) part(k.x, k.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 30, 0.5, q % 2 ? '#c8a0ff' : '#ffffff', 20);
          AUDIO.play('bolt');
        }
      } else if (k.escape) heroEscape(k, dt); // vychádza z hradby
      else if (st.joy && !k.charge && heroJoy(k, dt)) { /* hráč ho vedie ovládačom */ }
      else if (k.charge) updateCharge(k, dt);
      else if (hd.range) updateSorc(k, dt);
      else {
        const h = heroPos(k), aggro = hd.reach + T;
        const cp = (!k.tgt || k.tgt.dead) && !heroFoeNear(aggro) ? heroMeleeCampTarget(k, aggro) : null; // bez nepriateľa búra tábor pri sebe
        if (cp) heroStrikeCamp(k, cp, dt);
        else { k.aim = null; updateFighter(k, dt, h.x, h.y, aggro, kingDmg(), true, moveKnight); } // vyráža o políčko pred stavebnú zónu (či od stanovišťa), chodí len cez brány
      }
      const rg = heroRegen(); if (rg && k.hp < kingMax()) k.hp = Math.min(kingMax(), k.hp + kingMax() * rg / 100 * dt); // regenerácia (% zdravia za sekundu)
      if (hd.aura) { // paladin lieči rytierov okolo seba
        const rate = hd.aura;
        for (const s of st.soldiers) if (!s.dead && !s.siege && s.hp < s.max && Math.hypot(s.x - k.x, s.y - k.y) < 30) {
          s.hp = Math.min(s.max, s.hp + rate * dt);
          if (Math.random() < 0.04) part(s.x + (Math.random() - 0.5) * 6, s.y - 8, 0, -12, 0.5, '#9cd45a', 0);
        }
      }
    }
    // horiace stavby tábora (sud smoly z orkského vrhača): poškodenie počas horenia, plamene a dym nad stavbou
    if (st.camp) for (const o of st.camp.parts) if (o.burnT > 0 && o.hp > 0) {
      o.burnT -= dt; const d = o.burnDps * dt;
      if (o.hp - d <= 0) hitCamp(o, d); else o.hp -= d;
      if (Math.random() < 0.4) part(o.x + (Math.random() - 0.5) * 12, o.y - 6 - Math.random() * 10, (Math.random() - 0.5) * 6, -14 - Math.random() * 10, 0.5, ['#fff070', '#f89838', '#d83818', '#3e3e4c'][Math.random() * 4 | 0], -8);
    }
    // horiaca smola na zemi (sud z orkského vrhača): kto cez ňu ide, začne horieť
    if (st.pitchFires && st.pitchFires.length) {
      for (const pf of st.pitchFires) {
        pf.t -= dt;
        for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.abs(e.y - pf.y) < 6 && Math.abs(e.x - pf.x) < pf.w / 2) { e.burnT = Math.max(e.burnT || 0, 1.5); e.burnDps = Math.max(e.burnDps || 0, pf.dps); }
      }
      st.pitchFires = st.pitchFires.filter(pf => pf.t > 0);
    }
    if (st.sunFlashes && st.sunFlashes.length) { for (const sf of st.sunFlashes) sf.t -= dt; st.sunFlashes = st.sunFlashes.filter(sf => sf.t > 0); } // záblesk slnečného balvanu dohasína
    // svätý štít a ohnivá stena dohasínajú
    for (const sh of st.shields) sh.t -= dt;
    for (const b of st.blds) if (b.holyT > 0) b.holyT -= dt; // svätý štít dohasína
    if (st.hallHolyT > 0) st.hallHolyT -= dt;
    st.shields = st.shields.filter(sh => sh.t > 0);
    for (const fw of st.fireWalls) {
      fw.t -= dt;
      for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.abs(e.y - fw.y) < 6 && Math.abs(e.x - fw.x) < fw.w / 2) {
        e.burnT = Math.max(e.burnT || 0, 1.5); e.burnDps = Math.max(e.burnDps || 0, fw.dps);
      }
      if (Math.random() < 0.45) { const u = 0.15 + Math.random() * 0.7; part(fw.x - fw.w / 2 + u * fw.w, fw.y - 4, (Math.random() - 0.5) * 6, -12 - Math.random() * 10, 0.5, ['#fff7c8', '#f8d048', '#f89838'][Math.random() * 3 | 0], -10); }
    }
    st.fireWalls = st.fireWalls.filter(fw => fw.t > 0);
    // strely
    for (const p of st.proj) {
      if (p.lance) { // šíp balisty: letí rovno, prebodne každého na zemi (ďalší dostanú o štvrtinu menej)
        const step = p.spd * dt;
        p.x += p.vx * step; p.y += p.vy * step; p.trav += step;
        for (const e of st.enemies) if (!e.dead && !e.d.fly && !p.hit.has(e) && Math.hypot(e.x - p.x, (e.y - e.h * 0.5) - p.y) < 6) {
          p.hit.add(e); hitDir = [p.vx, p.vy]; hitSingle = true; damage(e, p.dmg * (p.hit.size === 1 ? 1 : 0.75)); hitDir = null;
          for (let k = 0; k < 4; k++) part(e.x, e.y - e.h * 0.5, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.3, blood(e) || '#8c2018', 80);
        }
        if (p.trav >= p.max || p.y < -10 || p.x < -10 || p.x > W + 10) p.done = true;
        continue;
      }
      if (p.arc) { // balvan z katapultu letí po oblúku na miesto
        p.t += dt / p.dur;
        const t = Math.min(1, p.t);
        p.x = p.sx + (p.tx - p.sx) * t; p.gy = p.sy + (p.ty - p.sy) * t; p.y = p.gy - Math.sin(Math.PI * t) * p.h;
        if (p.t >= 1) { impact(p); p.done = true; }
        continue;
      }
      if (p.tgt && !p.tgt.dead) { p.tx = p.tgt.x; p.ty = p.tgt.y - p.tgt.h * 0.5; }
      const dx = p.tx - p.x, dy = p.ty - p.y, dist = Math.hypot(dx, dy), step = p.spd * dt;
      if (dist > 0.001) { p.vx = dx / dist; p.vy = dy / dist; }
      if (p.k === 'fire' && Math.random() < 0.8) part(p.x, p.y, (Math.random() - 0.5) * 10, -Math.random() * 10, 0.3, Math.random() < 0.5 ? '#f89838' : '#d83818', 0);
      if (p.k === 'venom' || p.k === 'pitch') { // chuchvalec (jed / smola) letí po oblúku a odkvapkáva
        const done = 1 - Math.min(1, dist / p.d0); p.lift = Math.sin(done * Math.PI) * Math.min(p.molten ? 20 : p.k === 'pitch' ? 14 : 26, p.d0 * 0.35);
        if (p.molten) part(p.x, p.y - p.lift, (Math.random() - 0.5) * 8, 4, 0.35, MOLTEN[1 + Math.floor(Math.random() * 4)], 60);
        else if (Math.random() < 0.4) part(p.x, p.y - p.lift, (Math.random() - 0.5) * 6, 4, 0.35, p.k === 'pitch' ? (Math.random() < 0.5 ? '#3a2818' : '#1e140c') : Math.random() < 0.5 ? '#7cd04a' : '#4ca02a', 60);
      }
      if (p.k === 'cobra' && Math.random() < 0.6) part(p.x, p.y, (Math.random() - 0.5) * 6, 2, 0.25, Math.random() < 0.5 ? '#a8e070' : '#62a03a', 20); // kvapky jedu za letiacou slinou
      if (p.k === 'soul' && Math.random() < 0.8) part(p.x, p.y, (Math.random() - 0.5) * 10, -Math.random() * 10, 0.35, Math.random() < 0.5 ? '#35ddda' : '#c8fffa', 0);
      if (p.k === 'spirit' && Math.random() < 0.8) part(p.x, p.y, (Math.random() - 0.5) * 10, -Math.random() * 10, 0.35, Math.random() < 0.5 ? '#9cf060' : '#d8ffa0', 0);
      if (dist <= step) { impact(p); p.done = true; }
      else { p.x += p.vx * step; p.y += p.vy * step; }
    }
    st.proj = st.proj.filter(p => !p.done);
    updateDrains(dt); // duchová veža: vysatie života po zablysnutí
    updateBells(); // zvonica smrti: vlna strachu
    updateGhosts(dt); // duchovia padlých čiernych rytierov
    updateSoul(dt); // lúč vysatia duše a reťaze pána duchov
    if (st.curseFx && st.curseFx.length) { const now = performance.now(); st.curseFx = st.curseFx.filter(c => now - c.at < CURSE_FX * 1000); }
    // šípy goblinov
    for (const p of st.eproj) {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), stp = (p.acid ? 95 : 130) * dt; // kyselina letí pomalšie ako šíp
      p.vx = dx / (d || 1); p.vy = dy / (d || 1);
      if (d <= stp) {
        p.done = true;
        if (p.acid) for (let k = 0; k < 7; k++) part(p.tx, p.ty, (Math.random() - 0.5) * 30, -Math.random() * 22, 0.35 + Math.random() * 0.2, ['#f0ff90', '#c8e838', '#8aa820'][k % 3], 70); // kyselina sa rozstrekne
        if (p.tgt === HALL) hitHall(p.dmg, p.tx);
        else if (p.tgt.kind) { if (st.blds.includes(p.tgt)) hitBuilding(p.tgt, p.dmg); }
        else if (!p.tgt.dead) hitUnit(p.tgt, p.dmg, true);
        if (p.pierce) foePierce(p);
        if (st.phase !== 'battle') return;
      } else { p.x += p.vx * stp; p.y += p.vy * stp; }
    }
    st.eproj = st.eproj.filter(p => !p.done);
    // salva
    for (const dr of st.drops) {
      if (dr.delay > 0) { dr.delay -= dt; continue; }
      dr.y += 300 * dt;
      if (dr.y >= dr.ty) {
        dr.done = true;
        for (const e of st.enemies) {
          if (!e.dead && Math.abs(e.x - dr.x) < e.w * 0.5 + 2 && Math.abs((e.y - e.h * 0.4) - dr.ty) < e.h * 0.5 + 3) damage(e, dr.dmg);
        }
        for (let q = 0; q < 3; q++) part(dr.x, dr.ty, (Math.random() - 0.5) * 25, -Math.random() * 20, 0.3, '#967048', 80);
      }
    }
    st.drops = st.drops.filter(d => !d.done);
    st.enemies = st.enemies.filter(e => !e.dead);
    st.volleyT = Math.max(0, st.volleyT - dt);
    st.cryT = Math.max(0, st.cryT - dt); st.cryCd = Math.max(0, st.cryCd - dt);
    st.freezeCd = Math.max(0, st.freezeCd - dt); st.fireCd = Math.max(0, st.fireCd - dt); st.boltCd = Math.max(0, st.boltCd - dt);
    for (const key of ['shieldCd', 'healCd', 'fwCd', 'tpCd', 'rageCd', 'roarCd', 'axeCd', 'curseCd', 'guardCd', 'dreadCd', 'totemCd', 'poisonCd', 'hexCd', 'chargeCd', 'hideCd', 'feastCd', 'swarmCd', 'drainCd', 'reapCd', 'oathCd', 'bannerCd', 'sandCd', 'blessCd', 'wrathCd', 'stompCd', 'stoneCd', 'sinkCd', 'eyeCd', 'judgeCd', 'chainCd', 'galeCd', 'moonCd', 'rebirthCd', 'rootsCd', 'thornsCd', 'graspCd', 'fanCd', 'snareCd', 'huntCd']) st[key] = Math.max(0, (st[key] || 0) - dt);
    updateShamanFx(dt);
    updateChiefFx(dt);
    for (const f of st.fallFx) { // padajúca ohnivá guľa s chvostom iskier
      f.t -= dt;
      const fy = f.y - 90 * Math.max(0, f.t / f.max), fx = f.x + 30 * Math.max(0, f.t / f.max);
      for (let k = 0; k < 8; k++) part(fx + (Math.random() - 0.5) * 4, fy + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 10 + 12, -14 - Math.random() * 10, 0.35, ['#fff7c8', '#f8d048', '#f89838', '#d83818'][k % 4], 0);
      if (Math.random() < 0.6) part(fx + 3, fy - 2, 8, -10, 0.6, '#4a3e38', -6); // dym za guľou
      if (f.t <= 0) { f.done = true; fireballBlast(f.x, f.y); }
    }
    st.fallFx = st.fallFx.filter(f => !f.done);
    updateDwarfFx(dt);
    for (const bl of st.blasts || []) bl.t += dt;
    for (const cf of st.castFx || []) cf.t += dt;
    st.castFx = (st.castFx || []).filter(cf => cf.t < cf.max);
    for (const h of st.healFx || []) h.t += dt;
    st.healFx = (st.healFx || []).filter(h => h.t < h.max);
    st.blasts = (st.blasts || []).filter(bl => bl.t < bl.max);
    updateFx(dt);
    if (st.hexHold > 0) st.hexHold -= dt;
    if (isAssault()) { if (st.phase === 'battle') updateAssault(DT); }
    else if (st.phase === 'battle' && !st.spawnQ.length && !st.enemies.some(e => !e.d.heals && !e.d.mends) && !(st.burrows && st.burrows.length) && !(st.hexHold > 0)) {
      for (const e of st.enemies) if (e.d.heals) { for (let k = 0; k < 8; k++) part(e.x, e.y - 6, (Math.random() - 0.5) * 30, -Math.random() * 30, 0.5, k % 2 ? '#5aff8a' : '#ffffff', 20); } // osamotení liečitelia zmiznú
      st.enemies = [];
      endWave();
    }
  }

  function impact(p) { // smer strely pre štít štítonoša
    hitDir = p.arc ? [p.tx - p.sx, p.ty - p.sy] : p.vx != null ? [p.vx, p.vy] : null; hitSingle = !p.splash && p.k !== 'rock';
    try { impact0(p); } finally { hitDir = null; }
    if (p.k === 'leaf') leafHit(p);
  }
  function impact0(p) {
    if (p.campT) { hitCamp(p.campT, p.dmg); if (p.k !== 'rock') return; } // šíp či balvan do stavby tábora (balvan zraní aj hordu okolo)
    if (p.k === 'rock' && p.skull) { // lebka z lebkometu: na zemi chvíľu horí tyrkysový oheň (páli hordu), zasiahnutá stavba tábora horí tyrkysovo
      (st.pitchFires || (st.pitchFires = [])).push({ teal: true, x: p.tx, y: p.ty + 3, w: 18, t: 3, t0: 3, dps: p.dmg * 0.15, spots: [-5, 0, 5].map(dx => ({ dx: dx + (Math.random() - 0.5) * 3, dy: (Math.random() - 0.5) * 3, ph: Math.random() * 7 })) });
      if (p.campT && p.campT.hp > 0) { if (!(p.campT.burnT > 0)) p.campT.fireSpots = null; p.campT.burnT = 3.5; p.campT.burnT0 = 3.5; p.campT.burnDps = p.dmg * 0.1; p.campT.burnTeal = true; }
      for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, sp = 15 + Math.random() * 35; part(p.tx, p.ty, Math.cos(a) * sp, Math.sin(a) * sp - 18, 0.45 + Math.random() * 0.3, ['#e8fffc', '#35ddda', '#1e9a98', '#d8ccb0'][k % 4], 60); } // tyrkysové iskry a úlomky lebky
    }
    if (p.k === 'rock' && p.sun) { // slnečný balvan z púštneho vrhača: zlatý záblesk slnka a pieskovcové úlomky
      (st.sunFlashes || (st.sunFlashes = [])).push({ x: p.tx, y: p.ty, t: 0.45, t0: 0.45 });
      for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, sp = 15 + Math.random() * 35; part(p.tx, p.ty, Math.cos(a) * sp, Math.sin(a) * sp - 18, 0.45 + Math.random() * 0.3, ['#fff8c0', '#f8e070', '#e8b830', '#d8b880'][k % 4], 60); }
    }
    if (p.k === 'rock' && p.seed) { // semeno zo semenometu: pukne a na okamih z neho vyrazia tŕnisté korene (len pre oko, zraní dopad ako pri balvane)
      const ct = p.campT, cy = ct && ct.y != null ? ct.y : p.ty, R = 11, sp = [], sd = Math.random() * 6.28; // pri stavbe tábora korene obrastú jej pätu spredu
      for (let q = 0; q < 10; q++) { const a = q * 2.39996 + sd, d = Math.sqrt((q + 0.5) / 10), c = Math.cos(a) * d, w = Math.sin(a) * d; sp.push({ x: p.tx + c * R, y: cy + (ct ? 0.5 + Math.abs(w) * 3 : w * R * 0.7), at: d * 0.12, h: 7 + Math.random() * 4, lean: -c * 5, leaf: q % 3 === 0 }); }
      (st.roots || (st.roots = [])).push({ x: p.tx, y: cy, len: 0, p: 0, next: 1, age: 0, hold: 0.9, hit: new Set(), spikes: sp });
      for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, v = 15 + Math.random() * 35; part(p.tx, p.ty, Math.cos(a) * v, Math.sin(a) * v - 18, 0.45 + Math.random() * 0.3, ['#fff2b0', '#f0c848', '#c89a2a', '#5cc25a'][k % 4], 60); }
    }
    if (p.k === 'rock' && p.fire) { // sud smoly z orkského vrhača: na zemi ostane horiaca smola (páli hordu), zasiahnutá stavba tábora chvíľu horí
      (st.pitchFires || (st.pitchFires = [])).push({ x: p.tx, y: p.ty + 3, w: 22, t: 3.5, t0: 3.5, dps: p.dmg * 0.18, spots: [-7, 0, 7].map(dx => ({ dx: dx + (Math.random() - 0.5) * 3, dy: (Math.random() - 0.5) * 3, ph: Math.random() * 7 })) });
      if (p.campT && p.campT.hp > 0) { if (!(p.campT.burnT > 0)) p.campT.fireSpots = null; p.campT.burnT = 4; p.campT.burnT0 = 4; p.campT.burnDps = p.dmg * 0.12; }
      for (let k = 0; k < 16; k++) { const a = Math.random() * 6.28, sp = 15 + Math.random() * 35; part(p.tx, p.ty, Math.cos(a) * sp, Math.sin(a) * sp - 18, 0.45 + Math.random() * 0.3, ['#fff070', '#f89838', '#d83818', '#2a1c12'][k % 4], 60); }
    }
    if (p.k === 'rock') {
      AUDIO.play('boom');
      for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.hypot(e.x - p.tx, (e.y - 3) - p.ty) <= p.splash + (e.d.giant ? 8 : 0)) damage(e, p.dmg * (p.cannon && !p.siege && bigFoe(e) ? CANNON_DEF.big : 1), p.siege);
      if (p.cannon) { // výbušná guľa: ohnivý výbuch, dym a spálená zem
        (st.blasts || (st.blasts = [])).push({ x: p.tx, y: p.ty + 3, t: 0, max: 0.5, R: p.splash });
        st.marks.push({ x: p.tx, y: p.ty + 3, life: 3, max: 3, scorch: true, R: p.splash * 0.8, seed: Math.random() * 6.28 });
        for (let k = 0; k < 30; k++) { const a = Math.random() * 6.28, v = 20 + Math.random() * 55; part(p.tx, p.ty, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 22, 0.3 + Math.random() * 0.4, ['#fff7c8', '#f8d048', '#f89838', '#2a2a32'][k % 4], 60); }
        for (let k = 0; k < 8; k++) part(p.tx + (Math.random() - 0.5) * 12, p.ty - Math.random() * 5, (Math.random() - 0.5) * 10, -10 - Math.random() * 8, 0.9 + Math.random() * 0.5, k % 2 ? '#4a4a52' : '#6a6a74', -4);
        st.shake = Math.max(st.shake, 0.2);
      }
      for (let k = 0; k < 18; k++) { const a = Math.random() * 6.28, sp = 15 + Math.random() * 40; part(p.tx, p.ty, Math.cos(a) * sp, Math.sin(a) * sp - 15, 0.4 + Math.random() * 0.3, (p.sun ? ['#b8945c', '#8a6a40', '#d8b880', '#1c140e'] : p.seed ? ['#8a5e36', '#5a3a22', '#b88850', '#4a8a3e'] : ['#848490', '#525262', '#967048', '#1c140e'])[k % 4], 90); } // pieskovec po slnečnom balvane
      st.shake = Math.max(st.shake, 0.08);
      return;
    }
    if (p.splash) {
      AUDIO.play('boom');
      for (const e of st.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.tx, dy = (e.y - e.h * 0.5) - p.ty;
        if (dx * dx + dy * dy <= p.splash * p.splash) damage(e, p.dmg);
      }
      for (let k = 0; k < 22; k++) {
        const a = Math.random() * 6.28, s = 20 + Math.random() * 50;
        part(p.tx, p.ty, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.3, (p.k === 'soul' ? ['#ffffff', '#aaffff', '#35ddda', '#1e8a88'] : p.k === 'spirit' ? ['#ffffff', '#d8ffa0', '#62c030', '#24581a'] : ['#fff070', '#f89838', '#d83818', '#3e2614'])[k % 4], 0);
      }
    } else if (p.molten) moltenSplash(p);
    else if (p.k === 'pitch') { // smola zo smolnej veže: šplechne, zasiahnutého zraní a zlepí, na zemi ostane lepkavá tmavá mláka
      const gy = p.tgt ? p.tgt.y : p.ty + 4;
      for (const e of st.enemies) if (!e.dead && !e.d.fly && e !== p.tgt && Math.hypot(e.x - p.tx, (e.y - e.h * 0.5) - p.ty) < 8) e.chillT = Math.max(e.chillT || 0, p.chill * 0.6);
      if (p.tgt && !p.tgt.dead) { damage(p.tgt, p.dmg); p.tgt.chillT = Math.max(p.tgt.chillT || 0, p.chill); }
      st.pools.push({ x: p.tx, y: gy, R: 6, t: 2.2, max: 2.2, dps: 0, chill: p.chill * 0.5, tick: 0, pitch: true });
      for (let k = 0; k < 12; k++) { const a = Math.PI + Math.random() * Math.PI, v = 12 + Math.random() * 26; part(p.tx, gy - 2, Math.cos(a) * v, Math.sin(a) * v, 0.45, ['#4a3220', '#2a1c12', '#140e08', '#6a4c30'][k % 4], 90); }
      part(p.tx, gy - 3, (Math.random() - 0.5) * 4, -10, 0.8, '#4a4a52', -5); // obláčik dymu z horúcej smoly
      AUDIO.play('hit');
    } else if (p.k === 'cobra') { // jed kobry: zraní a pridá vrstvu jedu (najviac 5) – otrávený pomaly stráca zdravie, čím viac vrstiev, tým rýchlejšie
      const e = p.tgt;
      if (e && !e.dead) {
        damage(e, p.dmg);
        if (!(e.venomT > 0)) e.cobraN = 0;
        e.cobraN = Math.min(COBRA_DEF.stack, (e.cobraN || 0) + 1);
        e.venomT = Math.max(e.venomT || 0, COBRA_DEF.dur); e.venomDps = Math.max(e.venomDps || 0, p.dmg * COBRA_DEF.dps * e.cobraN);
      }
      for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, v = 8 + Math.random() * 18; part(p.tx, p.ty, Math.cos(a) * v, Math.sin(a) * v - 4, 0.3, ['#e8f8a0', '#a8e070', '#62a03a'][k % 3], 40); }
    } else if (p.k === 'venom') { // jed z kotla: šplechne, okolo zostane mláka, zasiahnutí sú otrávení (jed + spomalenie)
      for (const e of st.enemies) if (!e.dead && !e.d.fly && Math.hypot(e.x - p.tx, (e.y - e.h * 0.5) - p.ty) < 12) {
        e.chillT = Math.max(e.chillT || 0, p.chill || 2); e.venomT = Math.max(e.venomT || 0, p.chill || 2); e.venomDps = Math.max(e.venomDps || 0, p.dmg * 0.4);
      }
      if (p.tgt && !p.tgt.dead) damage(p.tgt, p.dmg);
      const gy = p.tgt ? p.tgt.y : p.ty + 4;
      st.pools.push({ x: p.tx, y: gy, R: 7, t: 1.6, max: 1.6, dps: p.dmg * 0.3, chill: (p.chill || 2) * 0.5, tick: 0 });
      for (let k = 0; k < 12; k++) { const a = Math.PI + Math.random() * Math.PI, v = 15 + Math.random() * 30; part(p.tx, gy - 2, Math.cos(a) * v, Math.sin(a) * v, 0.4, ['#c8ff8a', '#7cd04a', '#4ca02a'][k % 3], 90); }
      AUDIO.play('hit');
    } else if (p.k === 'ice') { // ľadová strela: spomalí cieľ aj tých okolo, pri dopade sa rozletia ľadové úlomky
      for (const e of st.enemies) if (!e.dead && Math.hypot(e.x - p.tx, (e.y - e.h * 0.5) - p.ty) < 12) e.chillT = Math.max(e.chillT || 0, p.chill || 2);
      if (p.tgt && !p.tgt.dead) damage(p.tgt, p.dmg);
      for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, v = 10 + Math.random() * 25; part(p.tx, p.ty, Math.cos(a) * v, Math.sin(a) * v - 6, 0.35, k % 2 ? '#e8f8ff' : '#88d0f0', 40); }
    } else if (p.tgt && !p.tgt.dead) {
      if (p.k === 'farrow') { p.tgt.burnT = 3; p.tgt.burnDps = Math.max(p.tgt.burnDps || 0, p.dmg * 0.5); }
      damage(p.tgt, p.dmg, p.siege);
      if (p.pierce) boltPierce(p);
    } else part(p.tx, p.ty, 0, -10, 0.2, '#bcc0cc', 0);
  }

  function updateFx(dt) {
    for (const b of st.bolts) b.life -= dt; // blesk dohasne aj po konci vlny (posledný zásah prepne hru do stavania)
    st.bolts = st.bolts.filter(b => b.life > 0);
    for (const q of st.parts) { q.life -= dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.98; }
    st.parts = st.parts.filter(q => q.life > 0);
    for (const t of st.texts) { t.life -= dt; t.y -= 14 * dt; }
    st.texts = st.texts.filter(t => t.life > 0);
    for (const m of st.marks) m.life -= dt;
    st.marks = st.marks.filter(m => m.life > 0);
    st.shake = Math.max(0, st.shake - dt);
    if (st.king) st.king.flash = Math.max(0, (st.king.flash || 0) - dt);
    if (st.king && st.king.fadeT != null) st.king.fadeT += dt;
    for (const b of st.blds) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
  }

  // ---------------- Render ----------------
  // kde snímka (jemná kresba) skutočne stojí: najspodnejší riadok kresby a šírka postavy pri zemi (v bodoch hry), raz za snímku
  // minW = najmenšia šírka riadku zeme v bodoch hry: mág má palicu, ktorej hrot šikmo nahor siaha pod rúcho –
  // tieň sa zarovnal na hrot a mág vyzeral, že letí (kopytá jazdca sú rovnako úzke, preto len pre mága)
  function footOf(fr, minW) {
    if (fr._foot) return fr._foot;
    const c = fr.c, k = c.width / fr.w, d = (fr.px || c.getContext('2d').getImageData(0, 0, c.width, c.height)).data; // pixely kresby, ak ich snímka má (bez čítania z grafickej karty)
    let by = -1;
    for (let y = c.height - 1; y >= 0 && by < 0; y--) { let n = 0; for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128 && ++n >= (minW || 0.5) * k) { by = y; break; } }
    let x0 = c.width, x1 = -1;
    for (let y = Math.max(0, by - 3 * k); y <= by; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    return (fr._foot = by < 0 ? { y: fr.h - U8_PB, x0: fr.w / 2 - 2, x1: fr.w / 2 + 2 } : { y: (by + 1) / k, x0: x0 / k, x1: (x1 + 1) / k });
  }
  function shadow(x, y, r) {
    g.fillStyle = 'rgba(10,8,6,0.38)';
    for (let dx = -r; dx <= r; dx++) g.fillRect(Math.round(x) + dx, Math.round(y) - 1, 1, Math.abs(dx) >= r - 1 ? 1 : 2);
  }

  // ork v 8 smeroch: natočí sa k protivníkovi či k tomu, čo búra, inak smerom chôdze (na začiatku k pevnosti);
  // snímka chôdze podľa prejdenej cesty, úder = napriahnutie, švih a dokončenie, lukostrelec napne a pustí tetivu
  function enemy8Frame(e, set) {
    const mvx = e.x - (e._lx == null ? e.x : e._lx), mvy = e.y - (e._ly == null ? e.y : e._ly);
    e._lx = e.x; e._ly = e.y;
    const d = Math.hypot(mvx, mvy), moving = stillFor(e, d > 0.03) < 4 && !e.attacking;
    if (d > 0.03) e._wd = (e._wd || 0) + d;
    const foe = e.foe && !e.foe.dead ? e.foe : null, busy = e.attacking || e.lunge > 0;
    const sd = smoothDir(e, mvx, mvy);
    if (foe) turn8(e, dir8(foe.x - e.x, foe.y - e.y), 3);
    else if (busy && e.aimP) turn8(e, dir8(e.aimP.x - e.x, e.aimP.y - e.y), 3);
    else if (moving) turn8(e, sd, 5);
    if (e.face8 == null) e.face8 = 2;
    if (e.totemT > 0 || e.sowT > 0) { e.face8 = e.totemFace; return plantFr(set[e.face8].atk, e.plantT); } // šaman zapichol palicu, druidka sadí kvet
    if (foeK(e) === 'ncook' && e.healTgt && !e.healTgt.dead) { e.face8 = dir8(e.healTgt.x - e.x, e.healTgt.y - e.y); return ladleFr(set[e.face8].atk, e.ladle || 0); } // kuchár podáva polievku
    if (e.mending && e.fix) { const c = set[e.face8 = dir8(e.fix.x - e.x, e.fix.y - e.y)].atk; return c[Math.floor(performance.now() / 120) % c.length]; } // opravár búcha kladivom do stavby
    if (e.castT > 0 && e.tgt) { const c = set[e.face8 = dir8(e.tgt.x - e.x, e.tgt.y - e.y)].atk; return c[Math.min(c.length - 1, Math.floor((1 - e.castT / NECRO.cast) * c.length))]; } // nekromant dvíha kostlivca
    if (e.healTgt && !e.healTgt.dead && foeK(e) === 'dpriest') { const c = set[e.face8 = dir8(e.healTgt.x - e.x, e.healTgt.y - e.y)].atk; return c[Math.floor(performance.now() / 120) % c.length]; } // kňaz slnka čaruje vo všetkých smeroch
    if (e.healTgt && !e.healTgt.dead && e.d.heals && set[e.healTgt.y < e.y - 2 ? 6 : 2].atk) { e.face8 = e.healTgt.y < e.y - 2 ? 6 : 2; const c = set[e.face8].atk; return c[Math.floor(performance.now() / 120) % c.length]; } // mních lieči: kúzlo len smerom hore a dole, snímky útoku dokola (ako liečiteľ hráča)
    const v = set[e.face8];
    if (e.d.bomb && e.fuse > 0) return v.atk[Math.min(v.atk.length - 1, Math.floor((1 - e.fuse / BOMB_FUSE) * v.atk.length))]; // kyselinová bomba sa nafukuje
    if (set.gun) { // puška (snímky PixelLabu: 0 dvíha, 1–2 mieri, 3 výstrel so zábleskom): po výstrele záblesk, potom spätný ráz, pri čakaní na ďalší výstrel mieri
      const t = (performance.now() - (e._shotAt || -1e9)) / 1000;
      if (t < 0.2) return v.atk[3]; if (t < 0.34) return v.atk[1]; if (t < 0.46) return v.atk[0]; if (busy) return v.atk[2];
    }
    if (set.bow) { if (e.lunge > 0) return bowFr(set, v, 1 - e.lunge / 0.15, 1); if (busy) return bowFr(set, v, null, e.atk < 0.3 ? 1 : e.atk < 0.6 ? 0.99 : 0); } // luk: výstrel a návrat, pred výstrelom príprava a mierenie
    if (set.slashT) { // dlhší sek s efektom (trubec roja: ružový šľah kosákov) – úder trvá len 0,15 s, šľah ostane vidieť dlhšie
      const now = performance.now();
      if (e.lunge > 0 && !(now - (e._slashAt || 0) < set.slashT * 1000)) e._slashAt = now;
      const p = (now - (e._slashAt || 0)) / 1000;
      if (p < set.slashT) return v.atk[Math.min(v.atk.length - 1, 1 + Math.floor(p / set.slashT * (v.atk.length - 1)))]; // snímky úderu za sebou
    }
    if (foeK(e) === 'dbeast' && busy && !(e.lunge > 0)) return v.atk[0]; // puškár na zveri medzi výstrelmi mieri
    if (e.lunge > 0 && !set.bow) return swingFr(v, e.lunge);
    else if (busy && e.atk < 0.3) return windFr(v, e.atk > 0.15);
    return moving ? v.walk[Math.floor((e._wd || 0) / (set.stride || 3.2)) % v.walk.length] : v.idle; // sady hrdinov (kráľ, paladin ako nepriatelia) nemajú vlastný krok
  }
  let enemyN = 0; // poradové číslo nepriateľa (stále poradie pri rovnakej hĺbke)
  // nepriatelia z rás sú ovládnutí rojom: nakazená sada (fialová, oči, kryštály); hmyz roja je roj sám
  const SWARM_KIN = { guardian: 1, acidbomb: 1, colossus: 1, brood: 1, egg: 1, burrow: 1, fly: 1, shieldb: 1, spitter: 1, drone: 1 }; // sprity hmyzu (d.spr)
  const foeSet8 = e => { const k = foeSpr(e.d.spr, e), s = SPR[k + '8'], L = lookOf(e); if (k === 'nSiegeRam' && s && s.art && s !== SPR.siegeRam8) return infectNordicRam(s); return s && !SWARM_KIN[e.d.spr] ? infectSet(s, KIN_SPR[L] && KIN_SPR[L][e.d.spr] === k ? (L === 'elf' ? 'elfUnit' : L === 'nordic' ? (k === 'nram' || k === 'ncook' || k === 'nsmith' || k === 'nheli' ? 'nordicRam' : 'nordicUnit') : L) : L === 'undead' || L === 'human' ? L : L === 'nordic' ? foeRace() : 'orc') : s; };
  // svit očí a kryštálov nakazenej snímky: pomalý pulz, raz za čas záblesk
  function drawInfGlow(fr, x, y, time, ph) {
    if (!fr.glow) return;
    const p = 0.35 + 0.35 * Math.sin(time * 5 + (ph || 0)) + ((time + (ph || 0)) % 2.6 < 0.12 ? 0.5 : 0);
    g.globalAlpha = Math.max(0, Math.min(1, p));
    g.drawImage(fr.glow, x, y, fr.w, fr.h);
    g.globalAlpha = 1;
  }
  function drawEnemy(e, time) {
    if (e.raised) { // kostlivec zdvihnutý nekromantom hordy vylieza zo zeme so zeleným svitom hrobu
      const rise = e.riseT > 0 ? 1 - e.riseT / OSSUARY.rise : 1;
      if (rise < 1) e.graveAt = null; else if (e.graveAt == null) e.graveAt = time;
      e.graveT = rise < 1 ? 0 : time - e.graveAt;
      if (e.graveT < GRAVE_FADE) drawGraveGlow(e, Math.max(0, rise), time);
      if (rise < 1) { g.save(); g.beginPath(); g.rect(e.x - 12, e.y - 24, 24, 24.5); g.clip(); g.translate(0, Math.round((1 - rise) * 14 * 2) / 2); drawEnemyBody(e, time); g.restore(); return; }
    }
    drawEnemyBody(e, time);
    if (e.d.ram && foeSpr(e.d.spr, e) === 'nSiegeRam') ramSteam(e, { ax: 16, ay: 24 });
    if (e.sweepAt) drawSweep(e); // sek glejou
  }
  function drawEnemyBody(e, time) {
    const set8 = foeSet8(e);
    if (set8 && !e.d.fly) {
      let fr, x, y;
      if (set8.vox) { // baran, obrí baran, mamut: 3D model, akcia = úder kmeňom či dupnutie
        const mvx = e.x - (e._lx == null ? e.x : e._lx), mvy = e.y - (e._ly == null ? e.y : e._ly), d = Math.hypot(mvx, mvy);
        e._lx = e.x; e._ly = e.y;
        if (d > 0.02) e._mvT = performance.now(); // obraz sa kreslí častejšie ako krok hry (60/s) – snímka bez posunu ešte nie je státie (inak bliká chôdza/státie a stroj seká)
        const moving = !e.attacking && performance.now() - (e._mvT || 0) < 120;
        if (moving && d > 0.02) { e._wd = (e._wd || 0) + d; e.face8 = dir8(mvx, mvy); }
        else if ((e.attacking || e.lunge > 0) && e.aimP) e.face8 = e.d.ram ? (e.aimP.y < e.y ? 6 : 2) : dir8(e.aimP.x - e.x, e.aimP.y - e.y); // baranidlo búši len nahor alebo nadol
        if (e.face8 == null) e.face8 = 2;
        const v = set8[e.face8];
        fr = e.lunge > 0 ? v.act : set8.art && e.attacking && e.atk < 0.4 ? v.atk[Math.floor((1 - e.atk / 0.4) * (v.atk.length - 1))] : moving ? v.walk[Math.floor(e._wd / set8.stride) % v.walk.length] : v.idle; // kresba z PixelLabu: napriahnutie pred nárazom
        x = Math.round((e.x - fr.ax) * BR) / BR; y = Math.round((e.y - fr.ay) * BR) / BR; // jemná kresba: posun po polbodoch, pomalý stroj sa inak posúva trhane
      } else {
        // aura šamana hordy so zapichnutou palicou leží na zemi pod jednotkami (drawGroundAuras)
        fr = enemy8Frame(e, set8); x = Math.round(e.x - fr.w / 2); y = Math.round(e.y - fr.h) + U8_PB;
      }
      shadow(e.x, e.y, Math.ceil(e.w * 0.35));
      if (e.d.boss) drawBossAura(e, time, e.w, e.h, false);
      g.drawImage(e.flash > 0 ? hitSpr(fr) : fr.c, x, y, fr.w, fr.h);
      if (e.d.boss) drawBossAura(e, time, e.w, e.h, true);
      if (!(e.flash > 0)) drawInfGlow(fr, x, y, time, e.ph);
      if (e.stunT > 0 && !(e.lullT > 0)) drawEnemyStun(e, Math.round(e.y - e.h), time);
      return;
    }
    const frames = SPR[foeSpr(e.d.spr, e)];
    if (e.aura || (e.d.guardian && e.screamT > 0)) { // posilnený strážcom kryštálu: jemná červená žiara pod ním (pri výkriku žiari strážca)
      g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,60,80,' + (e.d.guardian ? 0.35 : 0.12 + Math.sin(time * 6 + (e.ph || 0)) * 0.05) + ')';
      g.beginPath(); g.ellipse(e.x, e.y - (e.d.guardian ? 16 : 2), e.d.guardian ? 22 : e.w * 0.45, e.d.guardian ? 20 : 3, 0, 0, 6.29); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    if (e.d.swarm && SPR.fly8) { drawSwarm(e, time); return; }
    if (e.d.egg) { // vajíčko: pred vyliahnutím sa trasie a pulzuje
      const fr = SPR.egg[0], sh = e.hatch < 1.2 ? Math.round(Math.sin(time * 40 + e.ph) * (1.2 - e.hatch)) * 0.5 : 0;
      shadow(e.x, e.y, 4);
      g.drawImage(e.flash > 0 ? hitSpr(fr) : fr.c, Math.round((e.x - fr.w / 2 + sh) * 2) / 2, Math.round((e.y - fr.h + 1) * 2) / 2, fr.w, fr.h);
      return;
    }
    if (e.d.fly && lookOf(e) === 'elf') { // elfovia v moci roja: roj červených svetlušiek
      drawElfSwarm(Object.assign(e._sw || (e._sw = { slot: e.ph || 0 }), { x: e.x, y: e.y, hp: Math.max(0.1, e.hp), max: e.max, flash: e.flash, swing: e.lunge, tgt: e.foe }), time, RED_SWARM_COL);
      return;
    }
    if (e.d.fly && foeSpr(e.d.spr, e) === 'nheli') { drawHeli(e, set8 || SPR.nheli8, time, e.ph || 0); return; } // nakazený vrtuľník trpaslíkov
    if (e.d.fly && foeSpr(e.d.spr, e) === 'ughost' && SPR.ughost8) { // nemŕtvi: duch namiesto netopiera (ako duch z kolumbária hráča)
      drawBat8(e, falconFrame(e, time, SPR.ughost8, e.lunge > 0 ? 1 : e.attacking && e.atk < 0.3 ? 0 : null), time, e.ph);
      return;
    }
    if (e.d.fly && foeSpr(e.d.spr, e) === 'falcon') { // za orkov: ľudský sokol, pred zásahom strmhlav, pri zásahu pazúry
      drawBat8(e, falconFrame(e, time, SPR.falcon8, e.lunge > 0 ? 1 : e.attacking && e.atk < 0.3 ? 0 : null), time, e.ph);
      return;
    }
    if (e.d.fly && SPR.bat8) { // netopier v jemnej kresbe: mávanie, pred zásahom napriahnutie, pri zásahu výpad s hryznutím
      drawBat8(e, falconFrame(e, time, SPR.bat8, e.lunge > 0 ? 1 : e.attacking && e.atk < 0.3 ? 0 : null), time, e.ph);
      return;
    }
    if (e.d.fly) { // netopier mávajúci krídlami, tieň na zemi
      const fr = frames[Math.floor(time * 8 + e.ph) % 2];
      shadow(e.x, e.y + 2, 3);
      g.drawImage(e.flash > 0 ? hitSpr(fr) : fr.c, Math.round(e.x - fr.w / 2), Math.round(e.y - 14 + Math.sin(time * 6 + e.ph) * 1.5));
      return;
    }
    const walking = !e.attacking && !e.foe;
    const fi = walking ? Math.floor(e.anim) % 2 : 0;
    const healing = e.healTgt && !e.healTgt.dead && SPR.monkCast && foeSpr(e.d.spr, e) === 'monk'; // ľudský mních lieči so zdvihnutou palicou
    const fr = healing ? SPR.monkCast[0] : frames[fi];
    const x = Math.round(e.x - fr.w / 2);
    const y = Math.round(e.y - fr.h + (e.lunge > 0 ? 2 : 0) + (walking && fi ? 1 : 0));
    shadow(e.x, e.y, Math.ceil(fr.w * 0.35));
    if (e.d.boss) drawBossAura(e, time, fr.w, fr.h, false);
    g.drawImage(e.flash > 0 ? hitSpr(fr) : fr.c, x, y);
    if (e.d.boss) drawBossAura(e, time, fr.w, fr.h, true);
    if (e.stunT > 0 && !(e.lullT > 0)) drawEnemyStun(e, y, time);
  }
  // aura bossa v jemnej mriežke (namiesto jednoduchej červenej elipsy): pod nohami pulzuje žiara, okolo nej sa točia dva runové kruhy
  // (vonkajší čiarkovaný, vnútorný opačne s jasnými značkami), po okraji šľahajú plamienky; pred postavou stúpajú žeravé iskry
  // front = false: všetko na zemi (kreslí sa pred postavou), true: iskry pred ňou
  function drawBossAura(e, time, w, h, front) {
    const big = e.d.giant || e.d.guardian || e.d.colossus, ph = e.ph || 0, cx = e.x, cy = e.y - 0.5;
    const rx = Math.max(8, w * (big ? 0.5 : 0.62)), ry = rx * 0.42, pulse = 0.5 + 0.5 * Math.sin(time * 3 + ph);
    if (!front) { // bežné miešanie farieb (nie prisvetlenie): na svetlom piesku by červená zbledla do oranžovej
      g.globalAlpha = 0.2 + 0.08 * pulse; g.fillStyle = '#a81010'; g.beginPath(); g.ellipse(cx, cy, rx * 1.05, ry * 1.05, 0, 0, 6.29); g.fill(); // žiara na zemi
      g.globalAlpha = 0.18 + 0.1 * pulse; g.fillStyle = '#e02818'; g.beginPath(); g.ellipse(cx, cy, rx * 0.55, ry * 0.55, 0, 0, 6.29); g.fill();
      const n = Math.max(40, Math.round(rx * 8));
      for (let j = 0; j < n; j++) { // vonkajší kruh: čiarky sa pomaly točia
        const ang = j / n * 6.283 + time * 0.5, k = j % 8;
        if (k > 4) continue;
        const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
        g.globalAlpha = 0.7; fpx(x, y + 0.5, '#5a0808'); // tmavý lem – kruh je zreteľný aj na svetlej zemi
        g.globalAlpha = 0.65 + 0.35 * pulse; fpx(x, y, k === 0 ? '#ffc0a0' : '#ff3020');
      }
      const m = Math.max(28, Math.round(rx * 5.5));
      for (let j = 0; j < m; j++) { // vnútorný kruh točí opačne, každý siedmy bod je jasná runa (krížik)
        const ang = j / m * 6.283 - time * 0.8, x = cx + Math.cos(ang) * rx * 0.72, y = cy + Math.sin(ang) * ry * 0.72;
        g.globalAlpha = 0.75; fpx(x, y, '#b81818');
        if (j % 7 === 0) { g.globalAlpha = 0.6 + 0.4 * pulse; fpx(x - 0.5, y, '#ffb090'); fpx(x + 0.5, y, '#ffb090'); fpx(x, y - 0.5, '#fff0e0'); }
      }
      for (let k = 0; k < 16; k++) { // plamienky po okraji (vzadu aj vpredu – ležia na zemi okolo nôh)
        const ang = k / 16 * 6.283 + ph, fl = Math.sin(time * 7 + k * 1.9 + ph), hh = (big ? 4 : 3) + 2 * fl;
        if (hh <= 0.5) continue;
        const x = cx + Math.cos(ang) * rx * 0.95, y = cy + Math.sin(ang) * ry * 0.95;
        for (let t = 0; t < hh; t += 0.5) { const q = t / hh; g.globalAlpha = (1 - q) * 0.85; fpx(x + Math.sin(time * 5 + k + t) * 0.3 * q, y - t, q < 0.35 ? '#ffd0a0' : q < 0.7 ? '#ff5028' : '#b81010'); }
      }
    } else {
      const N = big ? 14 : 10, top = h + 6;
      for (let k = 0; k < N; k++) { // žeravé iskry stúpajú okolo postavy, kývu sa a hasnú
        const u = (time * (0.35 + (k % 3) * 0.08) + k * 0.137 + ph) % 1, a0 = k * 2.399 + ph;
        const x = cx + Math.cos(a0) * rx * (0.85 - u * 0.35) + Math.sin(time * 2 + k) * 0.8, y = cy + Math.sin(a0) * ry * 0.8 - u * top;
        g.globalAlpha = (1 - u) * (k % 3 ? 0.8 : 1); fpx(x, y, u < 0.3 ? '#fff0d0' : k % 2 ? '#ff8040' : '#ff3020');
        if (k % 3 === 0 && u < 0.6) { g.globalAlpha = (1 - u) * 0.4; fpx(x, y + 0.5, '#c81818'); } // krátky chvost
      }
    }
    g.globalAlpha = 1;
  }
  // omráčený: okolo hlavy krúžia hviezdičky (top = vrch postavy)
  function drawEnemyStun(e, top, time) {
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * 2.094, sx = Math.round(e.x + Math.cos(a) * (e.w * 0.35 + 2)), sy = Math.round(top - 3 + Math.sin(a) * 2);
      g.fillStyle = PAL.K; g.fillRect(sx - 2, sy - 1, 5, 3); g.fillRect(sx - 1, sy - 2, 3, 5);
      g.fillStyle = '#f8d048'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3);
      g.fillStyle = '#ffffff'; g.fillRect(sx, sy, 1, 1);
    }
  }

  // kráľ v 8 smeroch: natočí sa k nepriateľovi, inak smerom chôdze, doma pozerá na hordu; chôdza zo 4 snímok, úder z 3
  const dir8 = (dx, dy) => (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
  const diag8 = (dx, dy) => dy >= 0 ? (dx >= 0 ? 1 : 3) : (dx >= 0 ? 7 : 5); // najbližší šikmý smer (šaman má kúzlo len šikmo)
  // liečivé kruhy šamanov (hráča aj hordy) na zemi, pod všetkými jednotkami
  function drawGroundAuras() {
    for (const u of st.soldiers) if (!u.dead && totemOn(u)) drawTotemAura(u);
    for (const e of st.enemies) if (!e.dead && e.totemT > 0) drawTotemAura(e);
  }
  // aura totemu na zemi okolo šamana: dva zelené pulzujúce ovály a slabá žiara vnútri
  function drawTotemAura(o) {
    const t = performance.now() / 1000, r = TOTEM.r, p = (Math.sin(t * 4) + 1) / 2;
    g.save();
    g.fillStyle = 'rgba(90,255,138,' + (0.07 + 0.05 * p) + ')';
    g.beginPath(); g.ellipse(o.x, o.y, r, r / 1.4, 0, 0, 6.29); g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(90,255,138,' + (0.45 + 0.3 * p) + ')';
    g.beginPath(); g.ellipse(o.x, o.y, r, r / 1.4, 0, 0, 6.29); g.stroke();
    const k = (t * 0.8) % 1; // vlna, ktorá sa šíri od totemu von
    g.strokeStyle = 'rgba(184,255,204,' + (0.6 * (1 - k)) + ')';
    g.beginPath(); g.ellipse(o.x, o.y, r * k, r * k / 1.4, 0, 0, 6.29); g.stroke();
    g.restore();
  }
  // proti preblikovaniu: nový smer sa prijme, až keď vydrží niekoľko snímok (drobné odtlačenia v šíku či zákruta
  // cez stred políčka postavu neotočia sem a tam), smer chôdze sa berie z vyhladeného pohybu
  function turn8(u, nd, hold) {
    if (u.face8 == null) { u.face8 = nd; return; }
    if (nd === u.face8) { u._fn = null; return; }
    if (u._fn === nd) { if (++u._fc >= hold) { u.face8 = nd; u._fn = null; } }
    else { u._fn = nd; u._fc = 1; }
  }
  function smoothDir(u, mvx, mvy) { u._svx = (u._svx || 0) * 0.75 + mvx * 0.25; u._svy = (u._svy || 0) * 0.75 + mvy * 0.25; return dir8(u._svx, u._svy); }
  // chôdza s dobehom: krátke zastavenie na snímku-dve nezmení chôdzu na státie
  const stillFor = (u, moving) => (u._still = moving ? 0 : (u._still || 0) + 1);
  const CAST_T = 0.26; // dĺžka kúzla čarodejky z PixelLabu (2 snímky po 0,13 s)
  const hero8 = spr => SPR[spr + '8']; // hrdinovia prerobení do 8 smerov (kráľ, paladin, čarodejka)
  function king8Frame(u, set) {
    const mvx = u.x - (u._lx == null ? u.x : u._lx), mvy = u.y - (u._ly == null ? u.y : u._ly);
    u._lx = u.x; u._ly = u.y;
    const aim = u.aim && !u.aim.dead ? u.aim : null; // čarodejka mieri na diaľku
    const moving = stillFor(u, Math.hypot(mvx, mvy) > 0.02) < 4, t = aim || (u.tgt && !u.tgt.dead ? u.tgt : null);
    if (Math.hypot(mvx, mvy) > 0.02 && Math.hypot(mvx, mvy) < 8) u._wd = (u._wd || 0) + Math.hypot(mvx, mvy); // krok podľa prejdenej cesty (aj pri návrate domov), nohy nekĺžu
    const near = t && (aim || Math.hypot(t.x - u.x, t.y - u.y) < 26);
    const sd = smoothDir(u, mvx, mvy);
    if (near) turn8(u, dir8(t.x - u.x, t.y - u.y), 3);
    else if (moving) turn8(u, sd, 5);
    else if (!(u.swing > 0) && Math.hypot(heroPos(u).x - u.x, heroPos(u).y - u.y) < 3) turn8(u, 6, 5); // úder dokončí tým smerom, kam ho začal
    if (u.face8 == null) u.face8 = 6;
    const v = set[u.face8];
    if (u.swing > 0 && set.seq) return v.atk[set.seq[Math.max(0, Math.min(set.seq.length - 1, Math.floor((1 - u.swing / set.seqT) * set.seq.length)))]]; // kresba z PixelLabu: úder či kúzlo prehrá snímky za sebou
    if (u.swing > 0) return v.slash; // meč nahradí svetelný oblúk švihu (kladivo ostane dopadnuté)
    if (near && !moving && u.cd < 0.25) return v.atk[set.wind ? set.wind[u.cd > 0.12 ? 0 : 1] : 0]; // napriahnutie pred úderom (paladin: dve snímky); kým ide za cieľom, kráča – napriahnutý by sa šmýkal
    if (moving) return v.walk[Math.floor((u._wd || 0) / (set.stride || 3.2)) % v.walk.length];
    return v.idle;
  }
  // svetelný oblúk švihu meča: rýchlo sa vykreslí v smere úderu a zhasne (biely okraj, modrastý chvost)
  function drawSlash(cx, cy, face, p) {
    const sweep = 2.4, a0 = face - sweep / 2, head = Math.min(1, p * 2.6), fade = 1 - Math.max(0, p - 0.4) / 0.6;
    if (fade <= 0) return;
    const n = 28;
    for (let i = 0; i <= n * head; i++) {
      const tt = i / n, a = a0 + sweep * tt, trail = head - tt; // 0 = čelo oblúka
      const thick = Math.max(1, Math.round(4 * (1 - trail * 1.3)));
      for (let k = 0; k < thick; k++) {
        const r = 13 - k;
        g.globalAlpha = Math.max(0, fade * (1 - trail * 0.9));
        g.fillStyle = k === 0 ? '#ffffff' : k === 1 ? '#eef6ff' : k === 2 ? '#b8d0f0' : '#7890c0';
        g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.75), 1, 1);
      }
    }
    g.globalAlpha = 1;
  }
  // pokrik: okolo hrdinu svieti fialová neónová žiara, okolo vlastných jednotiek neónovo modrá;
  // behind = mäkká žiara a lem na zemi pod postavou, inak tenký pulzujúci obrys a iskry nad ňou; pomocníkov (opravári, mnísi) sa netýka
  function cryAura(u, hero, behind) {
    if (!(st.cryT > 0) || u.helper) return;
    const tm = performance.now() / 1000, f = Math.min(1, st.cryT / 0.5) * (0.8 + 0.2 * Math.sin(tm * 9 + u.x));
    const rgb = hero ? '200,90,255' : '70,200,255', r = hero ? 15 : 10, cy = u.y - (hero ? 8 : 6);
    if (behind) {
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(u.x, cy, 1, u.x, cy, r);
      gr.addColorStop(0, 'rgba(' + rgb + ',' + (0.9 * f) + ')'); gr.addColorStop(0.55, 'rgba(' + rgb + ',' + (0.45 * f) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(u.x, cy, r * 0.85, r, 0, 0, 6.29); g.fill();
      const rx = hero ? 9 : 6.5, ry = hero ? 3.5 : 2.6;
      for (const [k, al] of [[1, 1], [1.45, 0.45]]) { // neónový lem na zemi a slabší vonkajší kruh
        g.strokeStyle = 'rgba(' + rgb + ',' + (al * f) + ')'; g.lineWidth = 0.5;
        g.beginPath(); g.ellipse(u.x, u.y, rx * k, ry * k, 0, 0, 6.29); g.stroke();
      }
      g.lineWidth = 1;
      g.globalCompositeOperation = 'source-over';
    } else if (Math.random() < (hero ? 0.35 : 0.12)) part(u.x + (Math.random() - 0.5) * 10, u.y - 4 - Math.random() * 10, 0, -14, 0.45, hero ? (Math.random() < 0.5 ? '#e0a0ff' : '#ffffff') : (Math.random() < 0.5 ? '#80e0ff' : '#ffffff'), 0);
  }
  // úder paladinovho kladiva: pred ním sa po zemi rozbehne zlatý kruh, vyletí prach a iskry
  function drawSmash(u) {
    if (!(u.swing > 0)) { u.smashed = false; return; }
    const tip = hero8('paladin')[u.face8].tip, ix = u.x + tip.x, iy = u.y + tip.y, p = 1 - u.swing / 0.3; // náraz tam, kde dopadla hlava kladiva
    if (!u.smashed) {
      u.smashed = true;
      for (let k = 0; k < 10; k++) part(ix + (Math.random() - 0.5) * 6, iy, (Math.random() - 0.5) * 50, -12 - Math.random() * 26, 0.45, k < 5 ? '#a08c6c' : '#fff070', 90);
    }
    const r = 2 + p * 10, al = Math.max(0, 1 - p);
    if (p < 0.35) { // záblesk v mieste dopadu hlavy kladiva
      g.globalCompositeOperation = 'lighter';
      const f = 1 - p / 0.35, gr = g.createRadialGradient(ix, iy, 0, ix, iy, 7);
      gr.addColorStop(0, 'rgba(255,250,200,' + (0.9 * f) + ')'); gr.addColorStop(1, 'rgba(248,208,72,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(ix, iy, 7, 4, 0, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = al;
    for (const [rr, w] of [[r, 1], [r * 0.6, 0.6]]) for (let i = 0; i < 28; i++) { // dva kruhy tlakovej vlny po zemi od hlavy kladiva
      const t = i / 28 * Math.PI * 2;
      g.fillStyle = i % 3 ? '#f8d048' : '#ffffff';
      g.globalAlpha = al * w;
      g.fillRect(Math.round(ix + Math.cos(t) * rr), Math.round(iy + Math.sin(t) * rr * 0.45), 1, 1);
    }
    g.globalAlpha = 1;
  }
  // čarodejka: ohnivá guľa na palici stále jemne žiari a iskrí, pri výstrele sa rozžiari naplno
  function drawCastFlare(u, v, proj) { // spirit = šaman (zelená duchovná guľa), soul = pán duchov (tyrkysová), inak oheň čarodejky
    const x = u.x + v.tip.x, y = u.y + v.tip.y, green = proj === 'spirit', soul = proj === 'soul';
    if (u.swing > 0) {
      const p = u.swing / 0.15;
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = (soul ? 'rgba(53,221,218,' : green ? 'rgba(120,230,80,' : 'rgba(255,170,60,') + (0.55 * p) + ')'; g.beginPath(); g.arc(x, y, 3 + 3 * p, 0, 6.29); g.fill();
      g.fillStyle = (soul ? 'rgba(200,255,250,' : green ? 'rgba(220,255,180,' : 'rgba(255,240,140,') + (0.8 * p) + ')'; g.beginPath(); g.arc(x, y, 2, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
    } else if (Math.random() < 0.2) part(x + (Math.random() - 0.5) * 3, y - 1, (Math.random() - 0.5) * 4, -8 - Math.random() * 6, 0.35, soul ? (Math.random() < 0.5 ? '#c8fffa' : '#35ddda') : green ? (Math.random() < 0.5 ? '#d8ffa0' : '#62c030') : (Math.random() < 0.5 ? '#fff070' : '#f87830'), 0);
  }
  // zasiahnutá budova či hrad sa namiesto zafarbenia jemne otrasie o pixel do strán (úlomky pridá hitBuilding / hitCamp)
  // len počas boja – zásah strely doletenej po konci vlny by inak stavbou triasol až do ďalšej vlny (záblesk sa mimo boja neodpočítava)
  const hitJit = f => f > 0 && st.phase === 'battle' ? (Math.floor(performance.now() / 45) % 2 ? 1 : -1) : 0;
  // jednotka v 8 smeroch (rytier): natočí sa k nepriateľovi, inak smerom chôdze, v pokoji pozerá na hordu;
  // snímka chôdze sa ráta z prejdenej vzdialenosti, aby nohy nekĺzali (krok = 4 snímky na ~13 bodov)
  // útok z kresby PixelLabu so 4 snímkami: 0 napriahnutie, 1 vrchol, 2 zásah, 3 dokončenie (napriahnutie sa delí na 0 a 1, švih na 2 a 3);
  // staršie sady s 3 snímkami (napriahnutie, švih, dokončenie) ostávajú po starom
  const windFr = (v, early) => v.atk[v.atk.length >= 4 && !early ? 1 : 0];
  const swingFr = (v, sw, dur = 0.15) => v.atk.length >= 4 ? v.atk[sw > dur / 2 ? 2 : 3] : v.atk[sw > dur / 2 ? 1 : 2];
  // luk: snímky prípravy (zdvihnutie, napínanie), mierenie, výstrel a návrat po výstrele (set.bowF podľa kresby; staré sady: mierenie 0, výstrel 1)
  const bowOf = set => set.bowF || { prep: [], aim: 0, shot: 1 };
  function bowFr(set, v, shot, p) { // shot: 0–1 od výstrelu (0 = práve vystrelil), null = nestrieľal; p: 0–1 príprava pred mierením (1 = mieri)
    const b = bowOf(set);
    if (shot != null) return v.atk[b.rec != null && shot > 0.5 ? b.rec : b.shot];
    if (p < 1 && b.prep.length) return v.atk[b.prep[Math.min(b.prep.length - 1, Math.floor(p * b.prep.length))]];
    return v.atk[b.aim];
  }
  const plantFr = (atk, p) => atk[Math.min(atk.length - 1, Math.floor(p / 0.36 * (atk.length - 1)))]; // šaman zapichuje palicu: snímky za sebou, posledná drží
  function unit8Frame(u, set) {
    const mvx = u.x - (u._lx == null ? u.x : u._lx), mvy = u.y - (u._ly == null ? u.y : u._ly);
    u._lx = u.x; u._ly = u.y;
    const t = u.archer ? (u.aimT && !u.aimT.dead ? u.aimT : null) : u.tgt && !u.tgt.dead && !(u.dep && st.phase !== 'battle') ? u.tgt : null; // vojsko útoku pred bojom stojí k hradu
    const near = t && (u.archer || Math.hypot(t.x - u.x, t.y - u.y) < (u.gun ? GUN.reach + 6 : u.ktype === 'spear' && !isBrute(u) && !isBerserk(u) ? SPEAR_REACH + 5 : 14)); // kopijník bodá z diaľky, surovec zblízka
    // chôdza = jednotka sama kráča (moveTo); drobné odtlačenie susedom chôdza nie je (kôň by inak prepínal snímky klusu),
    // väčšie odtlačenie (viac ako štvrť bodu za snímku) už áno – inak by sa jednotka v rade šmýkala bez krokov
    const d = Math.hypot(mvx, mvy), walked = performance.now() - (u._walkT || 0) < 100 || d > 0.25;
    const moving = stillFor(u, walked) < 6; // dobeh: zastavenie na pár snímok (naháňanie, dorovnanie pri stavbe) neprepne na státie – obraz by preskakoval
    if (walked) u._wd = (u._wd || 0) + d;
    const sd = smoothDir(u, mvx, mvy);
    // nikto necúva: keď ide naozaj dozadu (o 3 a viac osmín od smeru pohľadu), otočí sa smerom chôdze – aj pri cieli či pri
    // dorovnaní na miesto v šíku; len lukostrelec, ktorý mieri, ostane natočený k cieľu (ustupuje inak, cez u.retreat)
    const od = u.face8 == null ? 0 : Math.min((sd - u.face8 + 8) % 8, (u.face8 - sd + 8) % 8);
    if (moving && od >= 3 && Math.hypot(u._svx, u._svy) > 0.12 && !(u.archer && near && !u.retreat)) turn8(u, sd, 2);
    else if (near) turn8(u, dir8(t.x - u.x, t.y - u.y), u.archer ? 8 : 3); // lukostrelec sa otáča pomalšie (cieľ prechádza medzi smermi)
    else if (moving && (u.retreat || !(st.phase === 'battle' && u.fslot && Math.hypot(u.fslot.x - u.x, u.fslot.y - u.y) < 5))) turn8(u, sd, u.retreat ? 2 : 5); // drobné dorovnanie na miesto v šíku (po odtlačení) ho neotočí; ústup lukostrelca áno (inak cúva)
    else if (!t && !(u.swing > 0)) turn8(u, u.helper && !(u.helper === 'chapel' && (st.phase === 'battle' || u.dep)) ? 2 : 6, 5); // bez cieľa: vojaci aj liečiteľ v boji (v šíku) k horde, mních útočného vojska aj pred útokom k hradu; remeselník a liečiteľ mimo boja k hráčovi (na juh)
    if (u.face8 == null) u.face8 = u.helper ? 2 : 6;
    const v = set[u.face8];
    if (u.archer) { // lukostrelec: po výstrele chvíľu povolená tetiva (návrat), potom zdvihne luk, napne a mieri; s cieľom mieri aj pri presune v rade (striedanie s chôdzou blikalo)
      if (u.swing > 0 || (near && u.cd > archCd() * 0.6)) return bowFr(set, v, u.swing > 0 ? 0 : (archCd() - u.cd) / (archCd() * 0.4), 1);
      if (near) return bowFr(set, v, null, 1 - Math.max(0, u.cd - archCd() * 0.3) / (archCd() * 0.3));
    }
    else if (u.gun) { if (u.swing > 0) return swingFr(v, u.swing, GUN.swing); if (near && !moving) return v.atk[0]; } // puškár: záblesk a dym po výstrele, inak mieri
    else if (u.swing > 0) return swingFr(v, u.swing, STRIKE.swing); // zásah a dokončenie úderu
    else if (near && !moving && u.cd < 0.25) return windFr(v, u.cd > 0.12);  // napriahnutie (4 snímky: napriahnutie, vrchol)
    if (moving) return v.walk[Math.floor((u._wd || 0) / set.stride) % v.walk.length];
    return v.idle;
  }
  // obliehací stroj v 8 smeroch: natočí sa smerom jazdy, pri streľbe k cieľu; snímka jazdy podľa prejdenej cesty
  // (pootočenie kolies), akcia = úder baranidla, výstrel katapultu či veže, šľahnutie plameňa
  function muzzleFlash(m, t) { // výstrel poľného dela: krátky plameň z ústia a kúdol dymu, ktorý sa rozplynie (t = čas od výstrelu)
    for (let k = 0; k < 4; k++) { // dym
      const p = Math.min(1, t / 0.75), r = 1.5 + p * 2.5 + (k % 2) * 0.5, px = h2(m.x + (k - 1.5) * (1 + p * 2.5)), py = h2(m.y + m.d * (1 + k % 3 + p * 4) - p * 4);
      g.globalAlpha = 0.75 * (1 - p); fDisc(px, py, r, r, '#8a8e98'); fDisc(px - 0.5, py - 0.5, r * 0.6, r * 0.6, '#d8dee6');
    }
    g.globalAlpha = 1;
    if (t < 0.13) { const L = t < 0.05 ? 5 : 3.5; for (const [k, w, c] of [[1, 2.5, '#f89838'], [0.75, 1.5, '#f8d048'], [0.5, 1, '#fff7c8']]) fDisc(m.x, h2(m.y + m.d * L * k * 0.7), w, L * k, c); }
  }
  function ramSteam(u, fr) { // para z komína parného baranidla trpaslíkov
    if (typeof NORDIC_RAM_ART === 'undefined') return;
    const q = NRAM_CHIM[u.face8]; if (u._stm == null) u._stm = Math.random() * 9;
    puffs(u.x - fr.ax + q[0], u.y - fr.ay + q[1], performance.now() / 1000 * 1.4 + u._stm, 9, '#f0f4f8', '#b4bcc8', 0.6);
  }
  function drawSiege8(u, set) {
    const mvx = u.x - (u._lx == null ? u.x : u._lx), mvy = u.y - (u._ly == null ? u.y : u._ly);
    u._lx = u.x; u._ly = u.y;
    const d = Math.hypot(mvx, mvy); // obraz sa kreslí častejšie ako krok hry (60/s): snímka bez posunu ešte nie je státie (inak bliká chôdza/státie a stroj seká)
    if (d > 0.03 && d < 8) u._mvT = performance.now();
    const moving = performance.now() - (u._walkT || 0) < 150 && performance.now() - (u._mvT || 0) < 120; // ide sám (nie odtlačenie)
    const busy = set.art && (u.siege === 'cat' ? u.fired > 0.3 : u.siege === 'ram' && u.swing > 0); // pri výstrele či údere sa neotáča, ani keď ho susedia odtlačia
    if (moving && d > 0.03) { u._svx = (u._svx || 0) * 0.92 + mvx * 0.08; u._svy = (u._svy || 0) * 0.92 + mvy * 0.08; } // ťažký voz mení smer pomaly
    const sd = dir8(u._svx || 0, u._svy || 0);
    if (moving && !busy) u._wd = (u._wd || 0) + d; // smer jazdy nastaví pohyb (siegeMove: najprv sa otočí na mieste) – odtlačenie susedom ho neotočí
    else if ((busy || !moving) && u.aimP && (u.fired > 0 || u.cd > 0)) { // katapult z PixelLabu strieľa len na sever alebo na juh
      const ad = set.art && u.siege === 'cat' ? (u.aimP.y <= u.y ? 6 : 2) : dir8(u.aimP.x - u.x, u.aimP.y - u.y);
      if (busy) u.face8 = ad; else turn8(u, ad, 10); // pri výstrele hneď, inak s oneskorením
    }
    if (u.face8 == null) u.face8 = 6;
    const v = set[u.face8], k = u.siege;
    const act = k === 'ram' ? u.swing > 0 && (set.art || u.swing < 0.25) : u.fired > (set.art ? 0.3 : 0.4);
    const fr = act ? (k === 'ram' ? siegeAtkFrame(v, u.swing, RAM_SWING) : k === 'cat' && set.art ? siegeFireFrame(v, u.fired) : v.act) : moving ? v.walk[Math.floor(u._wd / set.stride) % v.walk.length] : v.idle;
    shadow(u.x, u.y, 9);
    g.drawImage(u.flash > 0 ? fr.f : fr.c, Math.round((u.x - fr.ax) * BR) / BR, Math.round((u.y - fr.ay) * BR) / BR, fr.w, fr.h); // jemná kresba má plátno 2× väčšie – posun po polbodoch (pomalý stroj sa inak posúva trhane)
    if (set === SPR.nSiegeRam8) ramSteam(u, fr);
    if (set === SPR.nSiegeCat8 && u.muz && u.fired > 0.2) muzzleFlash(u.muz, 1 - u.fired);
  }
  // krvavá zúrivosť (orkovia z budovy úrovne 5): malá pulzujúca červená aura na zemi pod jednotkou, po polbodoch (jemná kresba)
  function drawRage5(x, y, time, seed, rx) {
    rx = rx || 6;
    const ry = rx / 2, p = 0.5 + 0.5 * Math.sin(time * 4 + (seed || 0) * 1.7);
    g.save(); // bežné prekrytie (sčítanie farieb by na zelenej tráve dalo žltú) – červená ostane červenou
    for (const [k, col, a] of [[1, '200,24,16', 0.28 + 0.12 * p], [0.6, '240,56,32', 0.3 + 0.15 * p]]) {
      g.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
      const R = rx * k, Ry = ry * k;
      for (let dy = -Ry; dy <= Ry; dy += 0.5) { const w = R * Math.sqrt(Math.max(0, 1 - (dy / Ry) * (dy / Ry))); g.fillRect(Math.round((x - w) * 2) / 2, Math.round((y + dy) * 2) / 2, Math.round(w * 4) / 2, 0.5); }
    }
    g.restore();
  }
  function drawSweep(u) { // strieborný oblúk seku glejou, po polbodoch: tenký, čelo jasné, chvost sa stráca
    const p = u.sweepAt ? (performance.now() - u.sweepAt) / 1000 / GLAIVE.t : 1;
    if (p >= 1) return;
    const span = 2.5, n = 72, head = Math.min(1, p * 2.4), fade = 1 - Math.max(0, p - 0.4) / 0.6, R = 15;
    for (let i = 0; i <= n * head; i++) {
      const q = i / n, a = u.sweepA - span / 2 + span * q, tail = 1 - (head - q) * 1.15;
      if (tail <= 0) continue;
      for (let k = 0; k < Math.max(1, Math.round(5 * tail * Math.sin(Math.PI * Math.min(0.92, q + 0.08)))); k++) {
        const r = R - k * 0.5;
        g.globalAlpha = fade * tail * (k ? 0.75 : 0.95); g.fillStyle = k === 0 ? '#ffffff' : k < 3 ? '#d0d4d8' : '#9aa0a8';
        g.fillRect(Math.round((u.x + Math.cos(a) * r) * 2) / 2, Math.round((u.y - 6 + Math.sin(a) * r * 0.7) * 2) / 2, 0.5, 0.5);
      }
    }
    g.globalAlpha = 1;
  }
  function drawFighter(u, sprName) {
    const base = /^[en]_/.test(sprName) ? sprName.slice(2) : sprName; // elfovia a trpaslíci: zelená / fialová kópia ľudskej sady (e_…, n_…)
    if (u.rage5 && !u.dead) drawRage5(u.x, u.y, performance.now() / 1000, u.slot);
    if (u.siege) return drawSiege8(u, SPR[sprName + '8']);
    if (sprName === 'monkCast') sprName = 'monk'; // liečiteľ v 8 smeroch má kúzlo medzi snímkami útoku
    if (!u.isKing && SPR[sprName + '8']) {
      const set = (u.gold && SPR[sprName + 'G8']) || SPR[sprName + '8']; // zlaté brnenie z budovy najvyššej úrovne
      const repair = u.helper === 'workshop'; // goblin-opravár (za orkov) nosí kladivo, pri oprave stojí chrbtom a klepe do budovy
      const heal = u.helper === 'chapel' && u.working && u.tgt && !u.tgt.dead; // liečiteľ: kúzlo má len smerom hore a dole – natočí sa podľa cieľa
      const hammer = repair; // každý opravár má kladivo aj údery ním vo vlastnej kresbe (snímky útoku); hra mu žiadne nedokresľuje
      if (repair && u.working) { if (hammer && u.tgt) { const bc = bCenter(u.tgt); u.face8 = dir8(bc.x - u.x, bc.y - u.y); u._lx = u.x; u._ly = u.y; } else u.face8 = 6; } // natočí sa k opravovanej budove
      const totem = totemOn(u) || u.sowT > 0; // druidka pri sadení kvetu rovnako; šaman so zapichnutým totemom: napriahne sa, zapichne palicu a stojí (len šikmé smery kúzla)
      if (totem) { u.face8 = u.totemFace; u._lx = u.x; u._ly = u.y; } // aura totemu sa kreslí na zem pod všetky jednotky (drawGroundAuras)
      else if (heal && (set === SPR.unec8 || set === SPR.dpriest8 || set === SPR.ncook8)) { u.face8 = dir8(u.tgt.x - u.x, u.tgt.y - u.y); u._lx = u.x; u._ly = u.y; } // nekromant a kňaz slnka liečia vo všetkých 8 smeroch
      else if (heal) { u.face8 = u.tgt.y < u.y - 2 ? 6 : 2; u._lx = u.x; u._ly = u.y; }
      const cast = !totem && (heal || (hammer && u.working)) && set[u.face8].atk; // kúzlo liečiteľa / búchanie kladivom: snímky útoku dokola
      const fr = totem ? plantFr(set[u.face8].atk, u.plantT) : heal && cast && set === SPR.ncook8 ? ladleFr(cast, u.ladle || 0) : cast ? cast[u.castT > 0 ? Math.min(cast.length - 1, Math.floor((1 - u.castT / NECRO.cast) * cast.length)) : Math.floor(performance.now() / 120) % cast.length] : repair && u.working ? set[6].idle : unit8Frame(u, set), y = Math.round(u.y - fr.h) + U8_PB;
      if (fr.hd) { // aj púštny pavúk: tieň priamo pod telom na zemi (nie posunutý ako pod letcom) // tieň pod kopytami / nohami: výška zeme zo státia v tomto smere (v kluse neposkakuje), šírka podľa snímky
        const fw = u.helper === 'chapel' ? 2 : 0, ft = footOf(fr, fw), gr = footOf(set[u.face8 == null ? 6 : u.face8].idle, fw), left = Math.round(u.x - fr.w / 2);
        shadow(left + (ft.x0 + ft.x1) / 2, y + gr.y - (sprName === 'dspider' ? 2.5 : 0), Math.max(3, Math.round((ft.x1 - ft.x0) / 2))); // pavúk: pod bruchom, nie pod koncami predných nôh
      }
      else shadow(u.x, u.y, 4);
      cryAura(u, false, true);
      g.drawImage(u.flash > 0 ? fr.f : fr.c, Math.round(u.x - fr.w / 2), y, fr.w, fr.h); // w, h v bodoch hry (jemný sprite má plátno 2× väčšie)
      if (u.sweepAt) drawSweep(u);
      cryAura(u, false);
      if (u.stunT > 0) { // hviezdičky nad omráčeným
        const t = performance.now() / 1000;
        for (let k = 0; k < 2; k++) { const a = t * 6 + k * 3.14; g.fillStyle = k ? '#fff070' : '#f8d048'; g.fillRect(Math.round(u.x + Math.cos(a) * 4), Math.round(u.y - 15 + Math.sin(a) * 1.5), 1, 1); }
      }
      return;
    }
    if (u.isKing && hero8(sprName)) {
      const set = hero8(sprName), fr = king8Frame(u, set);
      if (fr.hd) { // jemná kresba z PixelLabu: tieň pod pätou (výška zo státia v tomto smere – v kroku neposkakuje), šírka podľa nôh – medveď šikmo nevisí nad tieňom
        const ft = footOf(fr), gr = footOf(set[u.face8 == null ? 6 : u.face8].idle), left = Math.round(u.x - fr.w / 2);
        shadow(left + (ft.x0 + ft.x1) / 2, Math.round(u.y - fr.h) + K8_PB + gr.y, Math.max(4, Math.min(10, Math.round((ft.x1 - ft.x0) / 2))));
      } else shadow(u.x, u.y, 5);
      cryAura(u, true, true);
      if (u.revived) { g.globalAlpha = 0.72 + 0.12 * Math.sin(performance.now() / 160); if (Math.random() < 0.3) part(u.x + (Math.random() - 0.5) * 10, u.y - Math.random() * 18, 0, -12, 0.5, Math.random() < 0.5 ? '#35ddda' : '#aaffff', -6); } // po návrate z hrobu je priesvitný a dymí z neho tyrkysová duša
      g.drawImage(u.flash > 0 ? fr.f : fr.c, Math.round(u.x - fr.w / 2), Math.round(u.y - fr.h) + K8_PB, fr.w, fr.h);
      g.globalAlpha = 1; // pod chodidlami je miesto na zbraň (jemná kresba paladina: w×h v bodoch hry)
      if (base === 'paladin') drawSmash(u);
      else if (heroDef().range) { if (!hero8(sprName).cast) drawCastFlare(u, hero8(sprName)[u.face8], heroDef().proj); } // čarodejka: oheň je v kresbe, bez oblúka meča
      else if (u.swing > 0 && !hero8(sprName).seq) drawSlash(u.x, u.y - (base === 'bearlord' ? 13 : 9), u.face8 * Math.PI / 4, 1 - u.swing / 0.3); // jazdec na medveďovi udiera zhora
      cryAura(u, true);
      return;
    }
    const frames = SPR[sprName];
    const fr = frames[Math.floor(u.anim) % 2];
    const x = Math.round(u.x - fr.w / 2), y = Math.round(u.y - fr.h - (u.swing > 0 ? 1 : 0));
    shadow(u.x, u.y, 4);
    cryAura(u, !!u.isKing, true);
    g.drawImage(u.flash > 0 ? fr.f : fr.c, x, y);
    if (base === 'sorc' && Math.random() < 0.25) part(x + 12, y + 1, (Math.random() - 0.5) * 4, -8 - Math.random() * 6, 0.35, Math.random() < 0.5 ? '#fff070' : '#f87830', 0); // plamienok na palici
    cryAura(u, !!u.isKing); // pokrik
    if (u.stunT > 0) { // hviezdičky nad omráčeným
      const t = performance.now() / 1000;
      for (let k = 0; k < 2; k++) { const a = t * 6 + k * 3.14; g.fillStyle = k ? '#fff070' : '#f8d048'; g.fillRect(Math.round(u.x + Math.cos(a) * 4), Math.round(y - 3 + Math.sin(a) * 1.5), 1, 1); }
    }
    if (u.swing > 0) { // záblesk meča
      g.fillStyle = '#ffffff';
      g.fillRect(x + fr.w - 1, y - 2, 1, 3); g.fillRect(x + fr.w, y - 3, 1, 2);
    }
  }

  // padnutý kráľ: klesne na kolená (nohy zmiznú pod ním), plášť sa zavlní, nad korunou krúžia hviezdičky;
  // leží tak aj počas stavby, kým ho hráč neoživí (fadeT = postupné vytratenie, ak sa niekedy nastaví)
  const KING_FADE = 0.6;
  const kingLying = k => k.fadeT == null || k.fadeT < KING_FADE;
  // pri páde kráľa sa boj na chvíľu spomalí na tretinu (v reálnom čase), aby si to hráč všimol
  const SLOWMO_DUR = 1.0;
  let slowmoT = 0;
  function drawDeadKing(k, time) {
    const set = hero8(heroDef().spr);
    if (set && set.kneel) return drawKneelingKing(k, time, set);
    const k8 = !!set, fr = k8 ? set[6].idle : SPR[heroDef().spr][0], t = k.deadT; // padne vždy otočený na sever (k horde)
    const fall = Math.min(1, t / 0.45), drop = Math.round(4 * fall * fall);
    const alpha = k.fadeT == null ? 1 : Math.max(0, 1 - k.fadeT / KING_FADE);
    const x0 = Math.round(k.x - fr.w / 2), y0 = Math.round(k.y - fr.h) + drop, gy = Math.round(k.y);
    const amp = t < 1.3 ? 1.6 * (1 - t / 1.3) : 0; // vlnenie plášťa doznieva
    g.globalAlpha = alpha;
    shadow(k.x, k.y, 5);
    if (fr.hd) { // jemná kresba (paladin z PixelLabu): po riadkoch plátna (pol bodu), chodidlá U8_PB nad spodkom
      const kk = fr.c.height / fr.h, W = fr.c.width, yh = y0 + U8_PB;
      if (fr._top == null) { fr._top = 0; const d = fr.px.data; outer: for (let r = 0; r < fr.c.height; r++) for (let x = 0; x < W; x++) if (d[(r * W + x) * 4 + 3]) { fr._top = r; break outer; } }
      for (let r = 0; r < fr.c.height; r++) {
        const y = yh + r / kk;
        if (y >= gy) break;
        const rr = r / kk, top = fr._top / kk, dx = rr - top >= 6 ? Math.round(Math.sin(t * 14 - rr * 0.9) * amp * (rr - top - 5) / 7 * 2) / 2 : 0;
        g.drawImage(fr.c, 0, r, W, 1, x0 + dx, y, fr.w, 1 / kk);
      }
      if (fall >= 1 && alpha > 0) drawDizzyStars(k.x, yh + fr._top / kk - 2, time);
      g.globalAlpha = 1;
      return;
    }
    for (let r = 0; r < fr.h; r++) {
      const y = y0 + r;
      if (y >= gy) break; // pod zemou (nohy) sa nekreslí
      const dx = r >= 6 ? Math.round(Math.sin(t * 14 - r * 0.9) * amp * (r - 5) / 7) : 0;
      g.drawImage(fr.c, 0, r, fr.w, 1, x0 + dx, y, fr.w, 1);
    }
    if (fall >= 1 && alpha > 0) { // hviezdičky okolo koruny
      drawDizzyStars(k.x, y0 - 2 + (k8 ? K8_BY : 0), time); // nad korunou (plátno kráľa má navrchu miesto na meč)
    }
    g.globalAlpha = 1;
  }
  function drawDizzyStars(cx, cy, time) {
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * 2.094, sx = Math.round(cx + Math.cos(a) * 7), sy = Math.round(cy + Math.sin(a) * 2);
      g.fillStyle = PAL.K; g.fillRect(sx - 2, sy - 1, 5, 3); g.fillRect(sx - 1, sy - 2, 3, 5);
      g.fillStyle = '#f8d048'; g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3);
      g.fillStyle = '#ffffff'; g.fillRect(sx, sy, 1, 1);
    }
  }
  // porazený kráľ: klesne na kolená, sklonená hlava, meč zapichnutý pred sebou v zemi; plášť sa ešte chvíľu zavlní
  function drawKneelingKing(k, time, set) {
    const fr = set.kneel, t = k.deadT, fall = Math.min(1, t / 0.35);
    const alpha = k.fadeT == null ? 1 : Math.max(0, 1 - k.fadeT / KING_FADE);
    const x0 = Math.round(k.x - fr.w / 2), y0 = Math.round(k.y - fr.h) + KNEEL_DY - Math.round(3 * (1 - fall) * (1 - fall));
    const amp = t < 1.3 ? 1.2 * (1 - t / 1.3) : 0;
    g.globalAlpha = alpha;
    shadow(k.x, k.y, 5);
    for (let r = 0; r < fr.h; r++) {
      const cape = K8_H - KNEEL_DY - 7; // plášť = 6 riadkov nad kolenami (nie zbraň v zemi)
      const dx = r > cape && r <= cape + 6 ? Math.round(Math.sin(t * 14 - r * 0.9) * amp * (r - cape) / 5) : 0;
      g.drawImage(fr.c, 0, r, fr.w, 1, x0 + dx, y0 + r, fr.w, 1);
    }
    if (fall >= 1 && t < 0.8) { // pri dopade čepele odletí trochu hliny
      g.fillStyle = '#6a4e34'; const s = Math.round((t - 0.35) * 8), gy = Math.round(k.y) + KNEEL_DY - 1 - (s > 1 ? 1 : 0);
      g.fillRect(Math.round(k.x) - 3 - s, gy, 1, 1); g.fillRect(Math.round(k.x) + 2 + s, gy, 1, 1);
    }
    if (fall >= 1 && alpha > 0) drawDizzyStars(k.x, y0 + K8_H - 12 - KNEEL_DY - 2, time); // nad sklonenou korunou
    g.globalAlpha = 1;
  }

  // balvan z katapultu (oblúk + tieň na zemi)
  function drawRock(r) {
    const gx = Math.round(r.x), gy = Math.round(r.gy);
    if (r.ball) { fDisc(r.x, r.gy, 2, 1, 'rgba(10,8,6,0.35)'); drawTiny(HBOMB_PX, r.x, r.y); return; } // guľa z veľkého dela trpaslíkov
    g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(gx - 2, gy, 5, 1); g.fillRect(gx - 1, gy - 1, 3, 3); // tieň na zemi
    const x = gx - 1, y = Math.round(r.y) - 1;
    g.fillStyle = PAL.K; g.fillRect(x - 1, y, 5, 3); g.fillRect(x, y - 1, 3, 5);
    g.fillStyle = '#4e4858'; g.fillRect(x, y, 3, 3);
    g.fillStyle = '#7a7286'; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1);
    g.fillStyle = '#22202a'; g.fillRect(x + 2, y + 2, 1, 1);
  }
  // zdravie radnice: tenký pruh pod radnicou, široký ako radnica (3 políčka); farba podľa zdravia.
  // Číslo „zdravie/max“ nie je pixelové – kreslí ho present() hladkým písmom v plnom rozlíšení obrazovky (hallLbl)
  let hallLbl = null, hallLag = null; // hallLag: podiel zdravia, ktorý ešte svieti po zásahu
  function drawHallBar() {
    // v štýle načítavacieho pásika z úvodu (jemná kresba, pol bodu = 1 px): tenký tmavomodrý rám so zaoblenými rohmi,
    // tmavý priesvitný žľab, výplň s prechodom svetlá → farba → tmavá; čerstvo stratené zdravie chvíľu svieti
    const hp = Math.max(0, Math.ceil(st.hallHp)), max = hallMax(), r = Math.min(1, hp / max), w = 3 * T - 4, x = Math.round(G.hallCx - w / 2), y = G.hallBot + 9 + hallDY(); // pod hradom (ten siaha 4 body pod svoje políčka)
    const q = 0.5, h = 2.5, fill = Math.round(w * r * 2) / 2;
    if (hallLag == null || hallLag < r) hallLag = r; else hallLag = Math.max(r, hallLag - 0.004);
    const col = r < 0.3 ? '#e84838' : r < 0.6 ? '#f8a838' : '#7cd04a', sh = barShades(col);
    const box = (bx, by, bw, bh, c) => { g.fillStyle = c; g.fillRect(bx + q, by, bw - 2 * q, bh); g.fillRect(bx, by + q, bw, bh - 2 * q); }; // obdĺžnik so zrezanými rohmi
    box(x - q, y - q, w + 2 * q, h + 2 * q, '#0c1232');                                // tenký tmavomodrý rám (1 px)
    g.fillStyle = 'rgba(8,12,34,0.85)'; g.fillRect(x, y, w, h);                        // žľab
    const lag = Math.round(w * hallLag * 2) / 2;
    if (lag > fill) { g.fillStyle = '#fff2d0'; g.fillRect(x + fill, y, lag - fill, h); }
    if (fill > 0) { // prechod ako na načítavacom pásiku: svetlá hore, farba v strede, tmavá dole
      g.fillStyle = sh[0]; g.fillRect(x, y, fill, q);
      g.fillStyle = col; g.fillRect(x, y + q, fill, 2 * q);
      g.fillStyle = mixHex(col, sh[1]); g.fillRect(x, y + 3 * q, fill, q);
      g.fillStyle = sh[1]; g.fillRect(x, y + 4 * q, fill, q);
    }
    hallLbl = { s: hp + '/' + max, x: G.hallCx, y: y + h / 2 };
  }
  const mixCache = {};
  function mixHex(a, b) { // farba presne medzi dvoma (#rrggbb)
    const k = a + b;
    if (mixCache[k]) return mixCache[k];
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    return (mixCache[k] = '#' + [16, 8, 0].map(sft => (((pa >> sft) & 255) + ((pb >> sft) & 255)) >> 1).map(v => v.toString(16).padStart(2, '0')).join(''));
  }
  function bar(cx, y, w, ratio, col) {
    // jemná kresba (pol bodu = 1 pixel vyrovnávacej pamäte, ako jednotky): tenký obrys, výplň 3 pixely – svetlý odlesk, farba, tieň
    const x = Math.round(cx - w / 2), h = 0.5, fw = Math.max(h, Math.round(w * ratio * 2) / 2), sh = barShades(col);
    g.fillStyle = PAL.K; g.fillRect(x - h, y - h, w + 2 * h, 1.5 + 2 * h);
    g.fillStyle = '#3a1410'; g.fillRect(x, y, w, 1.5);
    g.fillStyle = '#250c08'; g.fillRect(x, y, w, h);
    g.fillStyle = col; g.fillRect(x, y, fw, 1.5);
    g.fillStyle = sh[0]; g.fillRect(x, y, fw, h);
    g.fillStyle = sh[1]; g.fillRect(x, y + 1, fw, h);
  }
  const barShadeCache = {};
  function barShades(col) { // svetlejší a tmavší odtieň farby ukazovateľa
    if (barShadeCache[col]) return barShadeCache[col];
    const n = parseInt(col.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
    const hex = f => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(f(v)))).toString(16).padStart(2, '0')).join('');
    return (barShadeCache[col] = [hex(v => v + (255 - v) * 0.45), hex(v => v * 0.62)]);
  }

  // náhľad stavby na karte presne tak, ako bude vyzerať po akcii (materiál úrovne, brána, strelec, vlajka špecializácie)
  const previewCache = {};
  function bPreview(o) {
    const lv = Math.max(1, Math.min(5, o.lvl || 1)), u = o.unit;
    const key = [o.kind, lv, o.gate ? 1 : 0, u ? u.type + u.lvl : '', o.spec || '', o.mode || ''].join('|');
    if (previewCache[key]) return previewCache[key];
    if (o.kind === 'hall') return (previewCache[key] = spriteURL(bsprOf('hall', lv), 2));
    const c = document.createElement('canvas'), x = c.getContext('2d');
    if (o.kind === 'wall') {
      const ga = o.gate && gateArtOf(lv - 1), ws = ga || wallsOf()[lv - 1][10], thk = wallThick(lv - 1);
      const a8 = u && u.type === 'archer' && thk && archer8() ? archer8()[1].idle : null; // lukostrelec z PixelLabu (otočený k nám, nohy za cimburím)
      const uh = a8 ? a8.h - U8_PB - 8 : u ? (thk ? SPR[raceSpr(WUNIT[u.type].spr)][0].h - 3 : 9) : 0;
      const y0 = Math.max(o.gate && !ga ? 15 : u ? uh : 6, ws.h - 18), R = ws.hd ? 2 : 1; // nad hradbou len toľko miesta, koľko treba; jemná kresba v jej rozlíšení
      const cw = Math.max(T, ws.w); // vysoká brána (B1) je širšia ako políčko – náhľad sa rozšíri, brána na stred
      c.width = cw * R; c.height = (y0 + 18) * R; x.scale(R, R); x.imageSmoothingEnabled = false;
      wallImg(x, ws, (cw - ws.w) / 2, y0);
      if (o.gate && !ga) x.drawImage(gatesOf()[lv - 1].c, 0, y0 - 15);
      else if (a8) {
        x.drawImage(a8.c, Math.round(T / 2 - a8.w / 2), y0 + 8 - (WALL_FRONT_PX - wallFrontRel(lv - 1)) / 2 - a8.h + U8_PB, a8.w, a8.h);
        const yr = wallFrontPx(lv - 1); x.drawImage(ws.c, 0, yr, ws.c.width, ws.c.height - yr, 0, y0 + 18 - ws.h + yr / 2, ws.w, (ws.c.height - yr) / 2); // predné cimburie cez nohy ako v hre
        if (u.lvl > 1) pxText(x, String(u.lvl), 1, y0 - 8, '#88b4ff');
      } else if (u) {
        const us = SPR[raceSpr(WUNIT[u.type].spr)][0];
        if (thk) x.drawImage(us.c, 0, 0, us.c.width, us.c.height, Math.round(T / 2 - us.w / 2), y0 + 3 - (WALL_FRONT_PX - wallFrontRel(lv - 1)) / 2 - us.h, us.w, us.h);
        else x.drawImage(us.c, 0, 0, us.w, 11, 1, y0 - 9, us.w, 11);
        if (u.lvl > 1) pxText(x, String(u.lvl), 1, y0 - 8, '#88b4ff');
      }
      if (R === 2) return (previewCache[key] = spriteURL({ c, w: c.width, h: c.height }, 1));
    } else {
      const spr = isCannon(o) && NSPR.ballistaIcon || bsprOf(iceMage(o) ? 'mageIce' : o.kind, lv), w = Math.max(T, spr.w), tx = Math.floor((w - T) / 2), R = spr.hd ? 2 : 1; // jemná kresba: náhľad v jej rozlíšení
      c.width = w * R; c.height = (spr.h + 5) * R; x.scale(R, R); x.imageSmoothingEnabled = false;
      x.drawImage(spr.c, tx + T / 2 - Math.floor(spr.w / 2), 5, spr.w, spr.h);
      if (o.spec) { x.fillStyle = '#4a4e60'; x.fillRect(tx + 13, 1, 1, 6); x.fillStyle = SPECS[o.spec].col; x.fillRect(tx + 14, 1, 3, 2); }
      if (lv > 1) pxText(x, String(lv), tx + T - 3, 5 + spr.h - 7, '#f8d048');
      return (previewCache[key] = R === 2 ? spriteURL({ c, w: c.width, h: c.height }, 1) : spriteURL({ c, w: c.width, h: c.height }, 3)); // jemná kresba v jej pixeloch
    }
    return (previewCache[key] = spriteURL({ c, w: c.width, h: c.height }, 3));
  }
  // ikonka „hradba na vežu“: veža (rasy hráča) a okolo nej dve zelené zatočené šípky idúce za sebou (s tmavým obrysom)
  const convertCache = {};
  function convertIcon() {
    const key = PLAY_RACE;
    if (convertCache[key]) return convertCache[key];
    const spr = bsprOf('tower', 1), R = spr.hd ? 2 : 1, sw = spr.w * R, sh = spr.h * R;
    const N = Math.round(Math.max(sw, sh) * 1.08) + 6, c = document.createElement('canvas'); c.width = N; c.height = N;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(spr.c, Math.round((N - sw) / 2), Math.round((N - sh) / 2) + 1, sw, sh);
    const id = x.getImageData(0, 0, N, N), d = id.data, cx = (N - 1) / 2, cy = (N - 1) / 2, r = N * 0.4, th = Math.max(1.6, N / 26);
    const GREEN = [[16, 48, 10], [42, 122, 34], [90, 186, 58], [176, 236, 120]];
    const put = (px, py, col) => { const q = (py * N + px) * 4; d[q] = col[0]; d[q + 1] = col[1]; d[q + 2] = col[2]; d[q + 3] = 255; };
    // dva oblúky po 120° (v smere hodinových ručičiek), na konci každého hrot; obrys o 1 px širší
    const arcs = [[200, 320], [20, 140]], HEAD = 26;
    const inArrow = (px, py, grow) => {
      const dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy);
      let a = Math.atan2(dy, dx) * 180 / Math.PI; if (a < 0) a += 360;
      for (const [a0, a1] of arcs) {
        let t = a - a0; if (t < 0) t += 360;
        const len = a1 - a0;
        if (t <= len && Math.abs(dist - r) <= th + grow) return t / len;            // telo šípky (t = 0 chvost, 1 pri hrote)
        if (t > len && t <= len + HEAD && Math.abs(dist - r) <= th * 2.4 * (1 - (t - len) / HEAD) + grow) return 2; // hrot
      }
      return -1;
    };
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const v = inArrow(px + 0.5, py + 0.5, 0);
      if (v >= 0) { const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy), inner = dist < r; put(px, py, GREEN[v === 2 ? 2 : inner ? 3 - (v < 0.15 ? 1 : 0) : 1 + (v > 0.5 ? 1 : 0)]); }
      else if (inArrow(px + 0.5, py + 0.5, 1) >= 0) put(px, py, GREEN[0]);
    }
    x.putImageData(id, 0, 0);
    return (convertCache[key] = spriteURL({ c, w: N, h: N }, 1));
  }
  // náhľad stavby po zmene (jej vlastnosti s prepísanými hodnotami)
  const after = (b, ch) => bPreview(Object.assign({ kind: b.kind, lvl: b.lvl, gate: b.gate, unit: b.unit, spec: b.spec, mode: b.mode }, ch));

  // svätý štít: budova sa zlato leskne (pulzuje) a iskrí, kým je nezraniteľná
  const goldCache = new WeakMap();
  function goldOf(spr) {
    const src = spr.f || spr.c;
    let c = goldCache.get(src);
    if (!c) {
      c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const cx = c.getContext('2d'); cx.drawImage(src, 0, 0);
      cx.globalCompositeOperation = 'source-in'; cx.fillStyle = '#ffd860'; cx.fillRect(0, 0, c.width, c.height);
      goldCache.set(src, c);
    }
    return c;
  }
  function holyGlow(spr, x, y, t, time, sx, sy, sw, sh) {
    const fade = Math.min(1, t / 0.5), gc = goldOf(spr);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = fade * (0.32 + 0.18 * Math.sin(time * 7 + x * 0.3));
    if (sw) g.drawImage(gc, sx, sy, sw, sh, x, y, sw, sh); else g.drawImage(gc, x, y, spr.w, spr.h);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (Math.random() < 0.12 * fade) part(x + Math.random() * (sw || gc.width), y + Math.random() * (sh || gc.height) * 0.7, 0, -12, 0.5, Math.random() < 0.5 ? '#fff7c8' : '#f8d048', 0);
  }
  // živý plot: strihaný ker na políčku, so susednými plotmi sa spojí do súvislého pásu (maska: 1 hore, 2 vpravo, 4 dole, 8 vľavo)
  const hedgeAt = (c, r) => { const o = occAt(c, r); return !!o && o !== HALL && o.kind === 'hedge'; };
  const hedgeCache = {};
  function hedgeSpr(m) { // jemná kresba: plátno v dvojnásobnej mriežke (pol bodu = 1 px), hra ho kreslí v bodoch w × h
    if (hedgeCache[m]) return hedgeCache[m];
    const w = T * 2, h = (T + 4) * 2, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x2 = c.getContext('2d'), id = x2.createImageData(w, h);
    const up = m & 1, rt = m & 2, dn = m & 4, lf = m & 8;
    const vert = up || dn, TOPY = 18, FACE = 10; // nižší plot: vrch od 18. riadku, čelo 10 riadkov (pôvodne 12 a 16)
    const sx0 = vert ? 9 : 2, sx1 = vert ? w - 10 : w - 3; // zvislý pás je polovičný (v strede políčka); vodorovný plot ide k nemu, na rohu a v T spoji nič netrčí
    const x0 = lf ? 0 : sx0, x1 = rt ? w - 1 : sx1;
    for (let y = 0; y < h; y++) for (let x = x0; x <= x1; x++) {
      const inS = x >= sx0 && x <= sx1, u = up && inS, d = dn && inS; // pokračuje plot hore / dole práve v tomto stĺpci?
      const top = u ? 0 : TOPY, face = d ? h : h - FACE; // od „face“ nadol je tienisté čelo plota
      if (y < top) continue;
      // zaoblené rohy tam, kde plot nepokračuje
      const cx = !lf && x - x0 < 2 ? 2 - (x - x0) : !rt && x1 - x < 2 ? 2 - (x1 - x) : 0;
      const cy = !u && y - top < 2 ? 2 - (y - top) : !d && h - 1 - y < 2 ? 2 - (h - 1 - y) : 0;
      if (cx + cy > 2) continue;
      const n = hash2(x + m * 17, y, 41), clump = hash2(x >> 1, y >> 1, 42), leaf = hash2(x >> 2, (y + (x >> 2) % 2 * 2) >> 2, 43); // drobné lístky v trsoch
      const side = (up && y < TOPY || dn && y >= h - FACE) && (x === sx0 && lf || x === sx1 && rt); // bok zvislého pásu nad / pod vodorovným plotom
      const edge = (!u && y === top) || (!lf && x === x0) || (!rt && x === x1) || (!d && y === h - 1) || cx + cy === 2 || side;
      let ramp = RAMP.grass, v;
      if (y < face) v = 0.6 + (leaf - 0.5) * 0.3 + (clump - 0.5) * 0.18 + (n - 0.5) * 0.12 - (y - top) * 0.005 + (!u && y <= top + 2 ? 0.18 : 0); // vrch na slnku
      else { ramp = RAMP.bush; v = 0.68 + (leaf - 0.5) * 0.26 + (clump - 0.5) * 0.14 + (n - 0.5) * 0.1 - (y - face) * 0.025 - (y <= face + 1 ? 0.25 : 0); } // čelo v tieni
      if (edge) { ramp = RAMP.bush; v = 0.02; }
      const rgb = n > 0.992 && !edge ? hexRGB('#f4d0e0') : pickRamp(ramp, v, x, y), k = (y * w + x) * 4; // tu a tam kvietok
      id.data[k] = rgb[0]; id.data[k + 1] = rgb[1]; id.data[k + 2] = rgb[2]; id.data[k + 3] = 255;
    }
    x2.putImageData(id, 0, 0);
    return (hedgeCache[m] = { c, w: T, h: T + 4, hd: true });
  }
  BSPR.hedge = hedgeSpr(0); // samostatný plot: náhľad, ikonka, karta
  // bahno: plochá kaluž na zemi, so susedným bahnom sa zleje do jedného (maska ako pri plote); tmavé blato, mláky s odleskom
  const mudAt = (c, r) => { const o = occAt(c, r); return !!o && o !== HALL && o.kind === 'mud'; };
  const mudMask = (c, r, has) => (has(c, r - 1) ? 1 : 0) | (has(c + 1, r) ? 2 : 0) | (has(c, r + 1) ? 4 : 0) | (has(c - 1, r) ? 8 : 0);
  // jemná kresba (2 pixely na bod): blato s hrudkami a kamienkami, tmavší vlhký lem, mláky s tmavým okrajom, odleskom oblohy a vlnkou
  const MUD = ['#160e08', '#1e140c', '#2c1e12', '#3a2818', '#4a3420', '#5c4228', '#6e5034'].map(hexRGB), MUD_WET = ['#1a2028', '#24303a', '#3a4a56', '#56687a', '#8a9eac'].map(hexRGB);
  const mudCache = {};
  // wx, wy = poloha políčka v pixeloch jemnej kresby (2 × bod) – šum sa počíta z polohy, mláky a hrudky tak plynulo prechádzajú cez susedné políčka
  function mudSpr(m, wx, wy) {
    wx = wx || 0; wy = wy || 0;
    const ck = m + ':' + wx + ',' + wy;
    if (mudCache[ck]) return mudCache[ck];
    const S = 2 * T, c = document.createElement('canvas'); c.width = S; c.height = S;
    const x2 = c.getContext('2d'), id = x2.createImageData(S, S);
    const up = m & 1, rt = m & 2, dn = m & 4, lf = m & 8, h = (S - 1) / 2;
    const edgeD = (x, y) => { // vzdialenosť od okraja kaluže: strany so susedným bahnom nemajú okraj (kaluž pokračuje)
      const ex = Math.max(lf ? 0 : h - x, rt ? 0 : x - h, 0), ey = Math.max(up ? 0 : h - y, dn ? 0 : y - h, 0);
      return Math.hypot(ex, ey) + (vnoise((wx + x) * 0.22, (wy + y) * 0.22, 51) - 0.5) * 4;
    };
    const pudAt = (x, y) => vnoise((wx + x) * 0.11, (wy + y) * 0.11, 53) + (vnoise((wx + x) * 0.3, (wy + y) * 0.3, 56) - 0.5) * 0.06; // mláky: okrúhle, spojité cez políčka
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = edgeD(x, y);
      if (d > 12.6) continue; // mimo kaluže ostane tráva
      const n = hash2(wx + x, wy + y, 52), lump = vnoise((wx + x) * 0.5, (wy + y) * 0.5, 54), pud = pudAt(x, y);
      let rgb;
      if (d > 11.4) rgb = MUD[0];                                   // obrys
      else if (d > 9.6) rgb = pickRamp(MUD, 0.18 + n * 0.12, x, y); // tmavší vlhký lem
      else if (pud > 0.66 && d < 8.5) {                             // mláka (nie pri okraji kaluže)
        const rim = pudAt(x, y - 1) <= 0.66 || pudAt(x - 1, y) <= 0.66;
        if (rim) rgb = MUD[1];                                      // tmavý okraj mláky (hore a vľavo – zapustená)
        else if (pudAt(x - 2, y - 2) <= 0.66 && pudAt(x - 1, y - 1) > 0.66 && n > 0.35) rgb = MUD_WET[4]; // odlesk oblohy pri hornom okraji
        else rgb = pickRamp(MUD_WET, 0.25 + Math.min(0.5, (pud - 0.66) * 4), x, y);
      } else {                                                      // blato s hrudkami
        let v = 0.45 + (lump - 0.5) * 0.5 + (n - 0.5) * 0.12;
        if (d < 8.5 && (pudAt(x, y + 1) > 0.66 || pudAt(x + 1, y) > 0.66)) v += 0.18; // vyvýšený okraj pri mláke (svetlo)
        if (lump > 0.68 && vnoise((wx + x) * 0.5, (wy + y - 1) * 0.5, 54) <= 0.68) v += 0.2; // vrch hrudky na svetle
        rgb = pickRamp(MUD, Math.max(0.1, Math.min(1, v)), x, y);
        if (hash2((wx + x) >> 1, (wy + y) >> 1, 57) > 0.985) rgb = (x & 1) ? MUD[6] : MUD[1]; // kamienok s tieňom
      }
      const k = (y * S + x) * 4; id.data[k] = rgb[0]; id.data[k + 1] = rgb[1]; id.data[k + 2] = rgb[2]; id.data[k + 3] = 255;
    }
    x2.putImageData(id, 0, 0);
    return (mudCache[ck] = { c, w: T, h: T, hd: true });
  }
  BSPR.mud = mudSpr(0);
  const drawMud = b => g.drawImage(mudSpr(mudMask(b.c, b.r, mudAt), 2 * tileX(b.c), 2 * tileY(b.r)).c, tileX(b.c), tileY(b.r), T, T); // jemná kresba: plátno 2×
  // vrhnutý tieň budovy: kresby sú osvetlené zľava zhora, tieň padá po zemi doprava a trochu dole; vyrobí sa raz z obrysu kresby
  // (každý pixel vo výške v nad pätou sa posunie o v·SH_X doprava a v·SH_Y nadol) a kreslí sa polopriehľadne pod budovy aj jednotky
  const SH_X = 0.45, SH_Y = 0.28, SH_A = 0.3, shadowCache = new WeakMap();
  function shadowOf(spr) {
    let sh = shadowCache.get(spr);
    if (sh) return sh;
    const W = spr.c.width, H = spr.c.height, d0 = (spr.px || spr.c.getContext('2d').getImageData(0, 0, W, H)).data;
    const ns = spr.noShadow, d = ns ? new Uint8ClampedArray(d0) : d0; // vejúce zástavy so žrďami tieň nevrhajú (statický tieň by s nimi nesedel)
    if (ns) for (const k of ns) d[k * 4 + 3] = 0;
    // päta každého stĺpca = jeho najspodnejší pixel (pravá stena budovy v 3/4 pohľade stúpa dozadu, nemá pätu na spodku kresby);
    // tieň vychádza z päty stĺpca, takže sa budovy drží a nepôsobí, že stavba visí vo vzduchu
    const foot = new Int16Array(W).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) foot[x] = y;
    // pevné stĺpce stoja na zemi, visiace (zástava, zub cimburia, lampáš) náhle vyskočia nahor oproti susedovi bližšie k stredu (o viac ako 10 px);
    // ide sa od najnižšieho bodu doľava aj doprava, postupne ustupujúci roh budovy ostáva pevný
    let base = 0;
    for (let x = 0; x < W; x++) if (foot[x] > base) base = foot[x];
    const lows = []; for (let x = 0; x < W; x++) if (foot[x] === base) lows.push(x);
    const xc = lows[lows.length >> 1], solid = new Uint8Array(W);
    for (const dir of [1, -1]) {
      let pf = -1;
      for (let x = xc; x >= 0 && x < W; x += dir) { if (foot[x] < 0) continue; if (pf < 0 || foot[x] >= pf - 10) { solid[x] = 1; pf = foot[x]; } }
    }
    // zem pod stavbou = spodná konvexná obálka päty pevných stĺpcov (rovná čiara po spodku, bez zubov – tieň nemá pruhy);
    const hull = [];
    for (let x = 0; x < W; x++) {
      if (!solid[x]) continue;
      while (hull.length >= 2) { const o = hull[hull.length - 2], a = hull[hull.length - 1]; if ((a[0] - o[0]) * (foot[x] - o[1]) - (a[1] - o[1]) * (x - o[0]) >= 0) hull.pop(); else break; }
      hull.push([x, foot[x]]);
    }
    const hl = new Int16Array(W).fill(-1);
    for (let i = 1; i < hull.length; i++) { const [x0, y0] = hull[i - 1], [x1, y1] = hull[i]; for (let x = x0; x <= x1; x++) hl[x] = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0)); }
    hl[hull[0][0]] = hull[0][1];
    const [lx, ly] = hull[0], [rx, ry] = hull[hull.length - 1], ground = new Int16Array(W);
    for (let x = 0; x < W; x++) {
      if (foot[x] < 0) continue;
      const h = hl[x] >= 0 ? hl[x] : x < lx ? ly : ry; // visiace stĺpce na boku: zem na úrovni konca obálky (tieň zástavy nevyskočí za budovu)
      ground[x] = Math.max(foot[x], h); // aj medzi nohami veže či pod oblúkom brány je zem na obálke – tieň sa nerozdelí na pásy
    }
    const SW = W + Math.ceil(H * SH_X) + 2, SHh = H + Math.ceil(H * SH_Y) + 3, m = new Uint8Array(SW * SHh), put = (px, py) => { if (px >= 0 && py >= 0 && px < SW && py < SHh) m[py * SW + px] = 1; };
    // každý stĺpec kresby je pevný od zeme po svoj najvyšší pixel (budova je plná hmota): jeho tieň je súvislý šikmý pás od päty
    // po tieň vrchu – tieň je plný, bez dier (rebríky, okná, trámy), bez bublín (terč, vozík) a drží tvar budovy
    if (spr.shadowNoFront) { // rovné čelo (balistová veža): tieň od celého spodku čela sa zbieha do špice doprava dole (smer ako ostatné tiene)
      let tp = H, xl = W, xr = -1; for (let x = 0; x < W; x++) if (solid[x]) { xl = Math.min(xl, x); xr = Math.max(xr, x); let t = 0; while (t < foot[x] && !d[(t * W + x) * 4 + 3]) t++; tp = Math.min(tp, t); }
      const hm = base - tp, tx = xr + hm * SH_X, ty = base + hm * SH_Y;
      for (let x = xl; x <= xr; x++) {
        if (!solid[x]) continue;
        const fy = foot[x]; put(x, fy); put(x, fy - 1); // každý stĺpec od svojej päty (ustupujúca ľavá stena nevrhá tieň pred vežu)
        const ex = tx + (x - xr) * 0.2, n = Math.ceil(Math.hypot(ex - x, ty - fy)) * 2;
        for (let i = 0; i <= n; i++) { const px = Math.round(x + (ex - x) * i / n), py = Math.round(fy + (ty - fy) * i / n); put(px, py); put(px + 1, py); }
      }
    } else for (let xx = 0; xx < W; xx++) {
      if (foot[xx] < 0) continue;
      if (solid[xx]) { put(xx, foot[xx]); put(xx, foot[xx] - 1); } // kontaktný tieň pri päte (nie pod ňou – netrčí dopredu)
      let top = 0; while (top < foot[xx] && !d[(top * W + xx) * 4 + 3]) top++;
      const g0 = ground[xx], v = g0 - top;
      for (let t = 0; t <= v * 2; t++) { const px = Math.round(xx + t / 2 * SH_X), py = Math.round(g0 + t / 2 * SH_Y); put(px, py); put(px + 1, py); }
    }
    // výrezy pod stavbou (medzi piliermi, nohami veže, pod terčom či vozíkom) sa vyplnia až po zem (obálku), takže pod budovou nesvieti piesok
    for (let x = 0; x < W; x++) if (hl[x] >= 0 && solid[x] && hl[x] - foot[x] <= 6) for (let y = foot[x]; y <= hl[x]; y++) put(x, y); // len plytké výrezy pevných stĺpcov – medzi stojkami veže ani pod zástavou nič
    const c = document.createElement('canvas'); c.width = SW; c.height = SHh;
    const x = c.getContext('2d'), id = x.createImageData(SW, SHh), q = id.data;
    for (let i = 0; i < m.length; i++) if (m[i]) { q[i * 4] = 10; q[i * 4 + 1] = 18; q[i * 4 + 2] = 6; q[i * 4 + 3] = 255; }
    x.putImageData(id, 0, 0);
    sh = { c, k: W / spr.w }; shadowCache.set(spr, sh);
    return sh;
  }
  function drawShadow(ctx, spr, x, y) { // x, y = ľavý horný roh kresby v bodoch hry (ako pri drawImage budovy)
    const sh = shadowOf(spr);
    ctx.drawImage(sh.c, x, y, sh.c.width / sh.k, sh.c.height / sh.k);
  }
  // všetky tiene sa kreslia nepriehľadne do jednej vrstvy a tá sa na zem položí naraz polopriehľadne – kde sa tiene prekrývajú
  // (súvislé hradby, budovy vedľa seba), nestmavnú dvakrát; vrstva sa prekreslí len keď sa zmenia stavby (inak len jedno vykreslenie)
  const shLayer = document.createElement('canvas'), shCtx = shLayer.getContext('2d');
  let shKey = '';
  // zvislý úsek hradby: stena sa tiahne celým políčkom, takže jej tieň je rovnobežník – od pravej hrany steny doprava dole
  // (o výšku hradby × smer tieňa), po celej dĺžke políčka; výška a hrana sa zmerajú z kresby (raz)
  const wallInfo = new WeakMap();
  function wallMeasure(spr) {
    let w = wallInfo.get(spr);
    if (w) return w;
    const W = spr.c.width, H = spr.c.height, d = (spr.px || spr.c.getContext('2d').getImageData(0, 0, W, H)).data, k = W / spr.w;
    let xr = -1, top = H, bot = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { xr = Math.max(xr, x); top = Math.min(top, y); bot = Math.max(bot, y); }
    w = { xr: (xr + 1) / k, h: (bot - top + 1) / k }; wallInfo.set(spr, w);
    return w;
  }
  function wallVShadow(ctx, ws, flat, x0, y0, m) {
    const xr = x0 + wallMeasure(ws).xr, h = Math.max(4, wallMeasure(flat).h - 6); // výška steny nad zemou (bez hĺbky vrchu)
    const yTop = y0 + (m & 1 ? 0 : 2), yBot = y0 + T + 2;
    for (let t = 0; t <= h; t += 0.5) ctx.fillRect(Math.round((xr - 1 + t * SH_X) * 2) / 2, Math.round((yTop + t * SH_Y) * 2) / 2, 1, yBot - yTop);
  }
  function drawShadows() {
    let key = buf.width + 'x' + buf.height + '|' + st.hallLvl + '|' + PLAY_RACE + '|' + isAssault();
    for (const b of st.blds) if (!TRAPS[b.kind] && b.kind !== 'mud' && b.kind !== 'hedge') key += '|' + b.kind + b.c + ',' + b.r + ',' + b.lvl + (b.gate ? 'g' : '') + (iceMage(b) ? 'i' : '');
    if (st.camp) for (const o of st.camp.parts) if (o.hp > 0 && o.role !== 'trap') key += '|c' + o.kind + o.x + ',' + o.y + ',' + o.lvl + ',' + o.mask;
    if (key !== shKey) {
      shKey = key;
      if (shLayer.width !== buf.width || shLayer.height !== buf.height) { shLayer.width = buf.width; shLayer.height = buf.height; }
      shCtx.setTransform(1, 0, 0, 1, 0, 0); shCtx.clearRect(0, 0, shLayer.width, shLayer.height);
      shCtx.setTransform(BR, 0, 0, BR, 0, 0); shCtx.imageSmoothingEnabled = false; shCtx.fillStyle = '#0a1206';
      if (!isAssault()) { const spr = bsprOf('hall', st.hallLvl); drawShadow(shCtx, spr, spr.hd ? G.hallCx - spr.w / 2 : Math.round(G.hallCx - spr.w / 2), G.hallBot + 1 - spr.h + (spr.hd ? 4 : 0) + hallDY()); }
      for (const b of st.blds) {
        if (TRAPS[b.kind] || b.kind === 'mud' || b.kind === 'hedge') continue;
        if (b.kind === 'wall') { // hradba: ten istý kúsok ako v drawBuilding (napojenie podľa susedov), brána navyše
          const m = (joinsV(b.c, b.r - 1) ? 1 : 0) | (joins(b.c + 1, b.r) ? 2 : 0) | (joinsV(b.c, b.r + 1) ? 4 : 0) | (joins(b.c - 1, b.r) ? 8 : 0);
          const wl = Math.max(1, Math.min(5, b.lvl)) - 1, ws = wallsOf()[wl][m];
          if (m & 5) wallVShadow(shCtx, ws, wallsOf()[wl][10] || ws, tileX(b.c), tileY(b.r), m); // zvislý úsek: súvislý pás tieňa doprava od celej steny
          const ga = b.gate && gateArtOf(wl), hs = ga && !(m & 5) ? ga : ws; // vodorovná brána z PixelLabu: tieň brány namiesto úseku
          if (!(m & 5) || (m & 10)) drawShadow(shCtx, hs, tileX(b.c) + T / 2 - hs.w / 2, tileY(b.r) + 18 - hs.h);
          if (b.gate && !ga) drawShadow(shCtx, gatesOf()[wl], tileX(b.c), tileY(b.r) - 15);
          { const q = vGateOf(b); if (q) drawShadow(shCtx, q.ga, q.x, q.y); } // celá brána na zvislej hradbe
          continue;
        }
        const spr = isTreb(b) && b.fired > 0 ? trebSpr(b) : bsprOf(iceMage(b) ? 'mageIce' : b.kind, b.lvl);
        drawShadow(shCtx, spr, tileX(b.c) + bW(b) * T / 2 - Math.floor(spr.w / 2) + artDX(b.kind), tileY(b.r) + T + 1 - spr.h);
      }
      // stavby nepriateľského tábora vrhajú rovnaký tieň ako budovy hráča (predtým len škvrna pri päte – vysoké veže akoby leteli)
      if (st.camp) for (const o of st.camp.parts) {
        if (!(o.hp > 0) || o.role === 'trap') continue;
        const sp = o.skin.spr(o, 0);
        drawShadow(shCtx, sp, Math.round(o.x - sp.w / 2), o.y - sp.h + (o.skin.dy || 0));
      }
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = SH_A; g.drawImage(shLayer, 0, 0); g.restore();
  }
  // back = len úsek hradby za vysokou bránou a jeho napojenie na veže (kreslí sa ako bežná hradba – za vežami); brána potom zvlášť v popredí
  function drawBuilding(b, time, back) {
    const x0 = tileX(b.c), y0 = tileY(b.r);
    let spr;
    if (b.kind === 'hedge') {
      spr = hedgeSpr((hedgeAt(b.c, b.r - 1) ? 1 : 0) | (hedgeAt(b.c + 1, b.r) ? 2 : 0) | (hedgeAt(b.c, b.r + 1) ? 4 : 0) | (hedgeAt(b.c - 1, b.r) ? 8 : 0));
      g.drawImage(spr.c, x0, y0 + T + 1 - spr.h, spr.w, spr.h);
      return;
    }
    if (b.kind === 'wall') {
      const m = (joinsV(b.c, b.r - 1) ? 1 : 0) | (joins(b.c + 1, b.r) ? 2 : 0) | (joinsV(b.c, b.r + 1) ? 4 : 0) | (joins(b.c - 1, b.r) ? 8 : 0);
      const wl = Math.max(1, Math.min(5, b.lvl)) - 1;
      spr = wallsOf()[wl][m];
      const ga = b.gate && gateArtOf(wl), gv = ga && (m & 5); // brána z PixelLabu: na vodorovnej hradbe celý úsek, na zvislej stred brány na úseku
      // napojenie na susedné budovy (veže, radnica); k okrajom obrazovky sa hradby nenaťahujú
      const flat = wallsOf()[wl][spr.hd ? 10 : m | 2 | 8], fr = flat.c.width / flat.w; // jemná kresba: rovný úsek bez piliera, fr = 2
      const slice = (dx, w) => { for (let k = 0; k < w; k += 4) { const ww = Math.min(4, w - k); g.drawImage(flat.c, 6 * fr, 0, ww * fr, flat.c.height, dx + k, y0 + 18 - flat.h, ww, flat.h); } };
      const links = () => {
        if (joinsBuilding(b.c + 1, b.r)) slice(x0 + T, 4);
        if (joinsBuilding(b.c - 1, b.r)) slice(x0 - 4, 4);
        if (b.r === G.hr0 + HALL_ROWS - 1 && occAt(b.c + 1, b.r) === HALL) slice(x0 + T, 8); // pod okraj hradu (hrad sa kreslí neskôr a koniec prekryje)
        if (b.r === G.hr0 + HALL_ROWS - 1 && occAt(b.c - 1, b.r) === HALL) slice(x0 - 8, 8);
      };
      const tallGate = ga && !gv && ga.w > T; // vysoká brána je širšia ako políčko – napojenie na vežu vedľa sa kreslí za ňu, inak by mur zakryl jej spodok
      if (back) { if (tallGate) { wallImg(g, spr, x0, y0); links(); } return; } // za bránou úsek hradby, aby medzi hradbou a bránou nesvietila tráva
      if (ga && !gv) spr = ga;
      if (ga && !gv) g.drawImage(bldCanvas(ga, time, b.c * 0.7 + b.r * 0.3), x0 + T / 2 - ga.w / 2, y0 + 18 - ga.h, ga.w, ga.h); // zástavy vejú; vysoká brána (B1) je širšia ako políčko – na stred
      else wallImg(g, spr, x0, y0);
      if (m & 1) { const up = occAt(b.c, b.r - 1), q = up && up !== HALL && vGateOf(up); if (q && q.ga.over) drawVGate(up, time); } // nízka brvnová brána trpaslíkov nad týmto úsekom: predný kôl stojí pred ním (strelec na úseku ostane navrchu)
      // zvislá hradba: celá brána (nie orezaný pás) v rovnakej výške ako na vodorovnej – kreslí ju drawVGate, úsek hradby pod ňou prekryje vchod
      if (b.holyT > 0) holyGlow(spr, x0, y0 + 18 - spr.h, b.holyT, time);
      if (!tallGate) links();
      drawDmgFire(hpShare(b), x0 + T / 2, y0 + 17, spr, time, b.c * 31 + b.r * 7); // poškodená hradba horí
      if (b.gate) {
        if (!ga) { // stará kresba (orkovia): strážnica a vlajočky na pilieroch; brána z PixelLabu má zástavy v kresbe
          const gh = gatesOf()[wl];
          g.drawImage(gh.c, x0, y0 - 15);
          if (b.holyT > 0) holyGlow(gh, x0, y0 - 15, b.holyT, time); // brána prekrýva hradbu – leskne sa aj ona
          for (const fx of [x0 + 2, x0 + 12]) {
            const wv = Math.floor(time * 6 + fx * 0.7) % 2;
            const fl = flagCol();
            g.fillStyle = '#4a4e60'; g.fillRect(fx, y0 - 20, 1, 5);
            g.fillStyle = fl[0]; g.fillRect(fx + 1, y0 - 20 + wv, 4, 2);
            g.fillStyle = fl[1]; g.fillRect(fx + 1, y0 - 20 + wv, 2, 1);
            g.fillStyle = fl[2]; g.fillRect(fx + 4, y0 - 19 - wv, 1, 1);
          }
        }
      } else if (b.unit) {
        // za orkov goblin či ork zo sady v 8 smeroch, otočený chrbtom (pozerá hore na nepriateľa ako ľudský strelec)
        const k = raceSpr(WUNIT[b.unit.type].spr), us = isOrc() && SPR[k + '8'] ? trimmed(SPR[k + '8'][6].idle) : SPR[k][0];
        const s8 = wallArcher8(b, wl);
        if (s8) { // lukostrelec z PixelLabu v 8 smeroch: natočí sa k cieľu, mieri, po výstrele povolí tetivu
          const u = b.unit, f = wallFoot(b), t = u.aimT && !u.aimT.dead && Math.hypot(u.aimT.x - f.x, u.aimT.y - f.y) < uRange(u) + 12 ? u.aimT : null;
          if (!t) u.aimT = null;
          turn8(u, t ? dir8(t.x - f.x, t.y - f.y) : 6, t ? 4 : 10); // bez cieľa pozerá k horde (na sever)
          const v = s8[u.face8], fr = u.swing > 0 ? bowFr(s8, v, 1 - u.swing / 0.15, 1) : t ? bowFr(s8, v, null, 1) : v.idle;
          g.drawImage(u.flash > 0 && fr.f ? fr.f : fr.c, Math.round(f.x - fr.w / 2), Math.round(f.y - fr.h) + U8_PB, fr.w, fr.h);
          if (!f.vert) { const yr = wallFrontPx(wl); g.drawImage(spr.c, 0, yr, spr.c.width, spr.c.height - yr, x0, y0 + 18 - spr.h + yr / 2, spr.w, (spr.c.height - yr) / 2); } // predné cimburie a čelo cez nohy (ako na zvislej hradbe, strelec nie je obrovský)
        } else if (wallThick(wl)) { // hrubá hradba: strelec celý stojí na ochodzi (vodorovná za cimburím, zvislá v strede chodníka)
          const f = wallFoot(b);
          g.drawImage(us.c, 0, 0, us.c.width, us.c.height, Math.round(f.x - us.w / 2), f.y - us.h, us.w, us.h);
          if (!f.vert && isOrc()) { const yr = wallFrontPx(wl); g.drawImage(spr.c, 0, yr, spr.c.width, spr.c.height - yr, x0, y0 + 18 - spr.h + yr / 2, spr.w, (spr.c.height - yr) / 2); } // predné koly palisády cez nohy
        } else g.drawImage(us.c, 0, 0, us.w, 11, isOrc() ? Math.round(x0 + T / 2 - us.w / 2) : x0 + 1, y0 - 9, us.w, 11);
      }
    } else {
      spr = isTreb(b) && b.fired > 0 ? trebSpr(b) : bsprOf(iceMage(b) ? 'mageIce' : b.kind, b.lvl); // trebuchet po výstrele s ramenom hore; ohnivá veža na ľad má modrý plameň
      hallLink(b, x0, y0); // veža hneď vedľa hradu: kúsok hradby od jej stredu pod okraj hradu (ako pri hradbe vedľa hradu)
      const bx = x0 + bW(b) * T / 2 - Math.floor(spr.w / 2) + artDX(b.kind); // stred stavby (aj širšej na viacerých políčkach)
      g.drawImage(bldCanvas(spr, time, b.c * 0.7 + b.r * 0.3), bx + hitJit(b.flash), y0 + T + 1 - spr.h, spr.w, spr.h); // w, h v bodoch hry (jemná kresba má plátno 2×); zástavy vejú
      const litP = b.litAt ? (performance.now() - b.litAt) / 1000 : 9;
      const litS = isSpirit(b) ? USPR.pitchLit : isBell(b) ? USPR.mageLit : isRoot(b) ? ESPR.pitchLit : isFirefly(b) ? ESPR.mageLit : isSpring(b) ? ESPR.ballistaLit : isFoundry(b) ? NSPR.pitchLit : isRune(b) ? NSPR.mageLit : null;
      if (litP < 0.8 && litS) { // duchová veža: okná a kryštál sa rozžiaria len pri vysatí, žiara dozneje
        const op = g.globalCompositeOperation;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = litP < 0.15 ? 1 : 1 - (litP - 0.15) / 0.65;
        g.drawImage(litS[Math.max(1, Math.min(5, b.lvl)) - 1].c, bx + hitJit(b.flash), y0 + T + 1 - spr.h, spr.w, spr.h);
        g.globalAlpha = 1; g.globalCompositeOperation = op;
      }
      if (b.holyT > 0) holyGlow(spr, bx, y0 + T + 1 - spr.h, b.holyT, time);
      drawDmgFire(hpShare(b), bx + spr.w / 2, y0 + T + 1, spr, time, b.c * 31 + b.r * 7); // poškodená stavba horí
      if (b.kind === 'ballista' && hasTurret(b)) { // otočná balista na plošine (v pokoji mieri na sever k horde)
        const f = b.face == null ? 6 : b.face, tu = turretSprs(b)[f], p = turretAt(b), a = f * Math.PI / 4, rec = isCannon(b) ? (b.fired > 0.27 ? 1.5 : b.fired > 0.18 ? 1 : b.fired > 0.08 ? 0.5 : 0) : b.fired > 0.13 ? 1 : 0;
        g.drawImage(tu.c, Math.round((p.x - tu.w / 2 - Math.cos(a) * rec) * 2) / 2 + hitJit(b.flash), Math.round((p.y + 2 - tu.h - Math.sin(a) * rec * 0.6) * 2) / 2, tu.w, tu.h);
      }
      if (b.fired > 0.27 && isCannon(b)) { // záblesk pri ústí hlavne
        const f = b.face == null ? 6 : b.face, p = turretAt(b), m = CANNON_MUZ[f], x = p.x + m[0] + Math.cos(f * Math.PI / 4) * 2, y = p.y + 2 + m[1] + Math.sin(f * Math.PI / 4) * 2;
        fDisc(x, y, 3, 3, '#f89838'); fDisc(x, y, 2, 2, '#f8d048'); fDisc(x, y, 1, 1, '#fff7c8');
      }
      if (b.spec) { // vlajočka špecializácie na veži
        const fx = x0 + 13, fy = y0 + T + 1 - spr.h - 4, wv = Math.floor(time * 6 + b.c) % 2;
        g.fillStyle = '#4a4e60'; g.fillRect(fx, fy, 1, 6);
        g.fillStyle = SPECS[b.spec].col; g.fillRect(fx + 1, fy + wv, 3, 2);
      }
      if (b.kind === 'icetower') {
        const venom = BUILD_RACE === 'orc'; // jedový kotol: zelený svit a bublinky stúpajúce z kotla
        const art = venom && spr.hd; // kotol z PixelLabu: jed svieti v kresbe – bez kruhu žiary, bublinky z hrdla kotla
        if (!art) {
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = (venom ? 'rgba(120,230,70,' : 'rgba(120,200,255,') + (0.22 + Math.sin(time * 3 + b.c) * 0.1) + ')';
          g.beginPath(); g.arc(x0 + 9, y0 + T + 1 - spr.h + 4, 4, 0, 6.29); g.fill();
          g.globalCompositeOperation = 'source-over';
        }
        const kx = art ? x0 + 7.5 : x0 + 9, ky = y0 + T + 1 - spr.h + (art ? 9 : 3);
        if (venom) { if (Math.random() < 0.08) part(kx + (Math.random() - 0.5) * 5, ky, (Math.random() - 0.5) * 3, -8 - Math.random() * 6, 0.7, Math.random() < 0.5 ? '#9cf060' : '#d8ffa0', 0); }
        else if (Math.random() < 0.03) part(x0 + 9 + (Math.random() - 0.5) * 6, y0 + T + 1 - spr.h + 4, 0, 6, 0.6, '#e8f8ff', 10); // padajú ľadové iskričky
      }
      if (isNordic()) bldPuffs(b.kind, bx + spr.w / 2, y0 + T + 1 - spr.h, time + b.c);
      if (iceMage(b) && Math.random() < 0.04) part(bx + spr.w / 2 + (Math.random() - 0.5) * 6, y0 + T + 1 - spr.h + 6, 0, 6, 0.6, '#e8f8ff', 10); // z ľadového plameňa padajú iskričky
    }
  }
  // hradba na políčku (x, y): spodok 2 body pod políčkom, jemná kresba je vyššia ako stará (24 bodov)
  // strana od hradu pre zvislý úsek hradby: 1 = vľavo (úsek pri ľavom okraji políčka), 2 = vpravo (pri pravom), 0 = nad/pod hradom (v strede)
  const wallMix = new Map(); // nemŕtvi a púštni: údaje hradieb (hrúbka, riadok čela) po úrovniach – vlastné z ich *-wall-art.js, chýbajúce úrovne ľudské
  const mixWallArt = A => wallMix.get(A) || (wallMix.set(A, { pad: [0, 1, 2, 3, 4].map(l => A.lv[l] ? A.pad || 0 : 0), lv: [0, 1, 2, 3, 4].map(l => A.lv[l] || WALL_ART.lv[l]), thick: [0, 1, 2, 3, 4].map(l => A.lv[l] ? A.thick[l] : WALL_ART.thick && WALL_ART.thick[l]), front: [0, 1, 2, 3, 4].map(l => A.lv[l] ? A.front[l] : WALL_ART.front && WALL_ART.front[l]) }), wallMix.get(A));
  const wallArtOf = () => PLAY_RACE === 'undead' && typeof UNDEAD_WALL_ART !== 'undefined' && typeof WALL_ART !== 'undefined' ? mixWallArt(UNDEAD_WALL_ART) : PLAY_RACE === 'desert' && typeof DESERT_WALL_ART !== 'undefined' && typeof WALL_ART !== 'undefined' ? mixWallArt(DESERT_WALL_ART) : PLAY_RACE === 'elf' && typeof ELF_WALL_ART !== 'undefined' && typeof WALL_ART !== 'undefined' ? mixWallArt(ELF_WALL_ART) : PLAY_RACE === 'nordic' && typeof NORDIC_WALL_ART !== 'undefined' && typeof WALL_ART !== 'undefined' ? mixWallArt(NORDIC_WALL_ART) : BUILD_RACE === 'orc' ? (typeof ORC_WALL_ART !== 'undefined' ? ORC_WALL_ART : null) : (typeof WALL_ART !== 'undefined' ? WALL_ART : null);
  const wallArtLv = wl => BUILD_RACE === 'orc' ? orcWallArtIdx(wl) : wl; // za orkov 3 podoby hradieb na 5 úrovní
  const wallThick = wl => { const a = wallArtOf(); return a && a.thick && a.thick[wallArtLv(wl)]; }; // hradba s ochodzou (strelec na nej stojí celý)
  const wallPad = wl => { const a = wallArtOf(), p = a && a.pad; return Array.isArray(p) ? p[wallArtLv(wl)] || 0 : p || 0; }; // riadky navyše nad rámom 64 px (vysoká vežička UWT4)
  const wallFrontRel = wl => wallFrontPx(wl) - wallPad(wl); // riadok čela v ráme 64 px (poloha strelca)
  const wallFrontPx = wl => { const a = wallArtOf(); return (a && a.front && a.front[wallArtLv(wl)]) || WALL_FRONT_PX; }; // orkská palisáda je vyššia – chodník vyššie
  const wallImg = (ctx, spr, x, y) => ctx.drawImage(spr.c, x, y + 18 - spr.h, spr.w, spr.h);
  // posun kresby stavby v bodoch: lukostrelecká veža ľudí z PixelLabu má teleso o kus vpravo od stredu kresby (rebrík vpravo) – posunie sa na stred políčka
  // brána na zvislej hradbe: celá kresba brány na stred políčka (tam je aj zvislý úsek), päta ako na vodorovnej hradbe
  function vGateOf(b) {
    if (b.kind !== 'wall' || !b.gate) return null;
    const m = (joinsV(b.c, b.r - 1) ? 1 : 0) | (joins(b.c + 1, b.r) ? 2 : 0) | (joinsV(b.c, b.r + 1) ? 4 : 0) | (joins(b.c - 1, b.r) ? 8 : 0);
    const gf = (m & 5) && gateArtOf(Math.max(1, Math.min(5, b.lvl)) - 1), ga = gf && (gf.v || gf); // brána zboku (GnB.png), inak predná
    return ga ? { ga, m, x: tileX(b.c) + T / 2 - ga.w / 2, y: tileY(b.r) + 18 - ga.h } : null;
  }
  function drawVGate(b, time) {
    const q = vGateOf(b);
    if (q) g.drawImage(bldCanvas(q.ga, time, b.c * 0.7 + b.r * 0.3), q.x, q.y, q.ga.w, q.ga.h); // zástavy vejú
  }
  const artDX = kind => kind === 'tower' && BUILD_RACE !== 'orc' && PLAY_RACE !== 'elf' && PLAY_RACE !== 'nordic' ? -0.5 : 0; // teleso potom stojí ako pri ostatných vežiach
  const JOINERS = { wall: 1, tower: 1, mage: 1, pitch: 1, icetower: 1, ballista: 1 }; // hradby sa napájajú len na hradby a veže (strážna, mága) – na ostatné budovy nie
  const joins = (c, r) => { const o = occAt(c, r); return !!o && (o === HALL ? r === G.hr0 + HALL_ROWS - 1 : !!JOINERS[o.kind]); }; // na hrad len zo spodného radu (tam má bočné múry)
  const joinsV = (c, r) => occAt(c, r) !== HALL && joins(c, r); // na radnicu sa hradby napájajú len z bokov, nie zhora
  // veža (strážna, mága, smolná …) na spodnom rade hradu tesne vedľa neho: úsek hradby od stredu veže pod okraj hradu
  // (hrad sa kreslí neskôr a koniec prekryje); hradba v podobe podľa úrovne hradu
  function hallLink(b, x0, y0) {
    if (!JOINERS[b.kind] || b.kind === 'wall' || b.r !== G.hr0 + HALL_ROWS - 1) return;
    const R = occAt(b.c + 1, b.r) === HALL, L = occAt(b.c - 1, b.r) === HALL;
    if (!R && !L) return;
    const flat = wallsOf()[Math.max(1, Math.min(5, st.hallLvl)) - 1][10], fr = flat.c.width / flat.w;
    const seg = (dx, w) => { for (let k = 0; k < w; k += 4) { const ww = Math.min(4, w - k); g.drawImage(flat.c, 6 * fr, 0, ww * fr, flat.c.height, dx + k, y0 + 18 - flat.h, ww, flat.h); } };
    if (R) seg(x0 + T / 2, T / 2 + 8);
    if (L) seg(x0 - 8, T / 2 + 8);
  }
  const joinsBuilding = (c, r) => { const o = occAt(c, r); return !!o && o !== HALL && o.kind !== 'wall' && !!JOINERS[o.kind]; };


  // farby vlajok hráča: [súkno, svetlý okraj, cíp] – ľudia modré, orkovia oranžové
  const FLAG_COL = { human: ['#3c64c8', '#88b4ff', '#f8d048'], orc: ['#e87818', '#f8b048', '#fff070'], desert: ['#e0b028', '#fff0a8', '#fff8ec'], elf: ['#3a8a3a', '#90d070', '#f8d048'], nordic: ['#ccddee', '#ffffff', '#cc8855'] }; // púštni žlté (stavajú ako ľudia, zástavy však majú svoje)
  const flagCol = () => FLAG_COL[isDesert() ? 'desert' : isElf() ? 'elf' : isNordic() ? 'nordic' : BUILD_RACE];
  const hallDY = () => isNordic() ? (st.hallLvl === 1 ? 3 : 2) : 0; // sieň trpaslíkov nižšie, aby päta jej bočných múrov sedela na pätu hradieb vedľa
  function drawHall(time) {
    const spr = bsprOf('hall', st.hallLvl);
    // hrad z PixelLabu: presne na stred (buffer má polovičné body) a o 4 body nižšie, aby bočné múry sedeli na hradby v prednom rade
    const x = spr.hd ? G.hallCx - spr.w / 2 : Math.round(G.hallCx - spr.w / 2), y = G.hallBot + 1 - spr.h + (spr.hd ? 4 : 0) + hallDY();
    g.drawImage(bldCanvas(spr, time), x, y, spr.w, spr.h); // radnica sa pri zásahu netrasie; zástavy vejú
    if (st.hallHolyT > 0) holyGlow(spr, x, y, st.hallHolyT, time);
    drawDmgFire(st.hallHp / hallMax(), x + spr.w / 2, y + spr.h - 6, spr, time, 5, true); // poškodený hrad horí
    if (spr.hd) return drawHallFire(x, y); // kresba z PixelLabu má vlastnú zástavu
    // vlajky: radnica ľudí modré na stožiaroch veží, pevnosť orkov oranžové na kôloch pri krajoch hradieb
    const fl = flagCol(), orc = BUILD_RACE === 'orc';
    const stake = y + spr.h - 50 + (st.hallLvl === 1 ? 24 : 16); // vrch kolov bočných hradieb pevnosti (vyššie úrovne sú vyššie)
    for (const fx of orc ? [x + 9, x + 45] : [x + 7, x + 42]) {
      const wv = Math.floor(time * 6 + fx) % 2, fy = orc ? stake - 8 : y;
      if (orc) { g.fillStyle = '#3e2614'; g.fillRect(fx, fy, 1, 8); }
      g.fillStyle = fl[0]; g.fillRect(fx + 1, fy + wv, 5, 2);
      g.fillStyle = fl[1]; g.fillRect(fx + 1, fy + wv, 2, 1);
      g.fillStyle = fl[2]; g.fillRect(fx + 5, fy + 1 - wv, 1, 1);
    }
    drawHallFire(x, y);
  }
  // oheň pri poškodení radnice
  function drawHallFire(x, y) {
    const r = st.hallHp / hallMax();
    if (r < 0.5 && st.phase === 'battle' && Math.random() < (0.6 - r)) {
      part(x + 8 + Math.random() * 36, y + 20 + Math.random() * 20, (Math.random() - 0.5) * 8, -20 - Math.random() * 15, 0.7, Math.random() < 0.5 ? (isUndead() ? '#35ddda' : '#f89838') : '#525262', -5); // nemŕtvym letia tyrkysové iskry
    }
  }

  // pasca na políčku: stará kresba 16×16 v ľavom hornom rohu, jemná kresba (w, h v bodoch) v strede políčka
  const trapImg = (ctx, spr, x, y, cv) => spr.hd ? ctx.drawImage(cv || spr.c, x + Math.round((T - spr.w) / 2), y + Math.round((T - spr.h) / 2), spr.w, spr.h) : ctx.drawImage(cv || spr.c, x, y); // cv: snímka plápolajúceho ohňa
  let firepitN = 0; // počet ohnivých jám: pri mnohých jamách menej iskier na jamu (spolu ako pri ôsmich), aby slabší tablet nesekal
  function drawPit(b, time) {
    const spr = BSPR[b.kind], x = tileX(b.c), y = tileY(b.r);
    g.globalAlpha = b.kind === 'beartrap' && b.armT > 0 ? 0.45 : 1; // nabíjajúca sa pasca
    trapImg(g, spr, x, y, bldCanvas(spr, time, b.c * 0.7 + b.r * 0.3));
    g.globalAlpha = 1;
    if (b.kind === 'firepit' && st.phase === 'battle' && Math.random() < 0.25 * Math.min(1, 8 / Math.max(1, firepitN))) part(x + 4 + Math.random() * 8, y + 6, 0, -10 - Math.random() * 8, 0.5, Math.random() < 0.5 ? '#f89838' : '#fff070', -8);
  }

  function corners(x0, y0, x1, y1, col) {
    g.fillStyle = col;
    const L = 3;
    g.fillRect(x0, y0, L, 1); g.fillRect(x0, y0, 1, L);
    g.fillRect(x1 - L + 1, y0, L, 1); g.fillRect(x1, y0, 1, L);
    g.fillRect(x0, y1, L, 1); g.fillRect(x0, y1 - L + 1, 1, L);
    g.fillRect(x1 - L + 1, y1, L, 1); g.fillRect(x1, y1 - L + 1, 1, L);
  }

  // ohnivá stena: na zemi mäkká žiara a žeravé uhlíky (bez tvrdých okrajov), nad tým jazyky plameňov,
  // ktoré sú v strede najvyššie a ku krajom plynule klesajú; kreslia sa podľa hĺbky medzi nepriateľmi
  const fireEnv = (fw, x) => { const u = x / fw.w; return u <= 0 || u >= 1 ? 0 : Math.pow(Math.sin(Math.PI * u), 0.7); };
  const fireFade = fw => Math.max(0, Math.min(1, fw.t / 0.6, ((fw.t0 || SPELLS.firewall.dur) - fw.t) / 0.25 + 0.15)); // rozhorí sa za 0,25 s od zapálenia (aj pri dlhšej, vylepšenej stene), na konci dohasína
  function drawFireGround(fw, time) {
    const a = fireFade(fw), x0 = fw.x - fw.w / 2, y0 = fw.y;
    g.globalAlpha = 0.16 * a; g.fillStyle = '#f89838';
    g.beginPath(); g.ellipse(fw.x, y0, fw.w / 2 + 6, 7, 0, 0, 6.29); g.fill();
    g.globalAlpha = 0.22 * a; g.fillStyle = '#f8d048';
    g.beginPath(); g.ellipse(fw.x, y0, fw.w / 2 - 2, 3.5, 0, 0, 6.29); g.fill();
    g.globalAlpha = a;
    for (let i = 0; i < fw.w; i += 2) { // uhlíky na zemi, mihotavé
      const e = fireEnv(fw, i); if (e < 0.2) continue;
      const fl = Math.sin(time * 7 + i * 1.9) > 0.2;
      g.fillStyle = fl ? '#f89838' : '#c03818';
      g.fillRect(h2(x0 + i + hash2(i, 3, 7) * 2), h2(y0 - 1 + hash2(i, 5, 9) * 3), 0.5, 0.5);
    }
    g.globalAlpha = 1;
  }
  function drawFireFlames(fw, time, front) {
    const a = fireFade(fw) * (front ? 0.8 : 0.88), x0 = Math.round(fw.x - fw.w / 2), base = Math.round(fw.y) + (front ? 3 : 1);
    g.globalAlpha = a;
    for (let i = front ? 1 : 0.5; i < fw.w; i += 1.5) { // jazyk plameňa každý bod a pol, kreslený po pol bode (jemná mriežka)
      const e = fireEnv(fw, Math.floor(i)); if (e < 0.12) continue;
      const tx = x0 + i + h2(hash2(i * 2, front ? 6 : 1, 4) - 0.5);
      const n = 0.55 + 0.45 * Math.sin(time * (8 + hash2(i * 2, 2, 5) * 5) + i * 2.3 + (front ? 1.7 : 0));
      const h = Math.max(1.5, h2(e * (5 + 6 * n) * (front ? 0.45 : 1)));
      const sway = h2(Math.sin(time * 5 + i) * 0.6);
      for (let dx = -0.5; dx <= 0.5; dx += 0.5) {
        const hh = h2(h * (dx ? 0.6 : 1));
        if (hh < 0.5) continue;
        const x = tx + dx;
        fpx(x, base - hh, '#c83018', 0.5, hh);
        const ho = h2(hh * 0.7); fpx(x, base - ho, '#f87830', 0.5, ho);
        if (!dx) { const hy = h2(hh * 0.4); fpx(x, base - hy, '#f8d048', 0.5, hy); }
      }
      fpx(tx + sway, base - h - 0.5, '#d83818'); // špička sa kníše
      if (h > 7) fpx(tx, base - 1.5, '#fff7c8');
    }
    g.globalAlpha = 1;
  }
  // dosah: jemne vyplnený kruh a výrazný prerušovaný okraj (tmavý obrys + zlatá), aby bol vidieť na každom teréne; čiarky pomaly obiehajú
  function drawRange(cx, cy, rr, time) {
    g.globalAlpha = 0.13; g.fillStyle = '#fff070';
    g.beginPath(); g.arc(cx, cy, rr, 0, 6.29); g.fill();
    g.globalAlpha = 1;
    const n = Math.round(rr * 6.283), off = Math.floor(time * 10), pts = [];
    for (let k = 0; k < n; k++) {
      if (((k + off) >> 2) % 2) continue; // čiarky dlhé 4 body
      const a = k / n * 6.283; pts.push([Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr)]);
    }
    g.fillStyle = 'rgba(28,20,14,0.85)'; for (const [x, y] of pts) g.fillRect(x, y + 1, 1, 1); // tenký tieň pod čiarkou
    g.fillStyle = '#fff070'; for (const [x, y] of pts) g.fillRect(x, y, 1, 1);
  }
  // náhľad ťahanej novej stavby – kreslí sa nad stavbami, aby bolo červené políčko vidieť aj cez budovu
  function drawPlaceGhost(time) {
    if (!pdrag || !pdrag.t) return;
    const blink = Math.floor(time * 4) % 2;
    const { c, r } = pdrag.t, hx = tileX(c), hy = tileY(r), kind = pdrag.kind;
    const ok = (isPave(kind) ? inZone(c, r) : canPlace(c, r, kind)) && st.gold >= costOf(kind); // zelená = dá sa postaviť, červená = posuň prst ďalej
    const pw = (BUILD[kind].w || 1) * T; // šírka stavby (viac políčok)
    g.fillStyle = ok ? 'rgba(156,212,90,0.35)' : 'rgba(232,72,56,0.5)'; g.fillRect(hx, hy, pw, T);
    g.globalAlpha = ok ? 0.75 : 0.45;
    if (isPave(kind)) drawPave(g, hx, hy, PAVE[kind]);
    else ghostBld({ kind, c, r, lvl: resMin(kind) }, time); // v podobe, v akej sa postaví (smolná veža na 2. úrovni, ohnivá na 3.)
    g.globalAlpha = 1;
    corners(hx, hy, hx + pw - 1, hy + T - 1, ok ? '#9cd45a' : (blink ? '#e84838' : '#ff9a80'));
    if (BUILD[kind].range) drawRange(hx + T / 2, hy + T / 2, bRange({ kind, lvl: resMin(kind) }), time); // dosah už pri ukladaní (na úrovni, na ktorej sa postaví)
  }

  // liečivé kúzlo mnícha: na zdvihnutej palici bledomodré svetlo, liečeného obklopí bledomodrá svetelná aura
  const healAuraH = t => (t.isKing ? 26 : 18) + 2;
  function drawStaffGlow(u, time) { // hlavica zdvihnutej palice
    const pulse = 0.5 + 0.5 * Math.sin(time * 6 + u.x), sx = Math.round(u.x + 5), sy = Math.round(u.y - 16);
    g.globalAlpha = 0.35 + 0.3 * pulse; g.fillStyle = '#a8d4ff'; g.fillRect(sx - 2, sy - 2, 5, 5);
    g.globalAlpha = 0.8; g.fillStyle = '#e0f2ff'; g.fillRect(sx - 1, sy - 1, 3, 3);
    g.globalAlpha = 1; g.fillStyle = '#ffffff'; g.fillRect(sx, sy, 1, 1);
  }
  // aura liečeného: kreslí sa podľa hĺbky za ním, takže jednotky stojace za liečeným ju prekryjú
  function drawHealAura(u, t, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6 + u.x);
    const ax = Math.round(t.x), ay = Math.round(t.y), hh = healAuraH(t);
    for (let y = 0; y < hh; y += 0.5) {                                                           // svetelný stĺp, hore sa stráca (riadky po pol bode)
      const k = 1 - y / hh, w = 5 + h2(2 * Math.sin(time * 4 + y * 0.5));
      g.globalAlpha = (0.16 + 0.12 * pulse) * k; g.fillStyle = '#bfe3ff'; g.fillRect(ax - w, ay - y, w * 2 + 1, 0.5);
    }
    g.globalAlpha = 0.45 + 0.35 * pulse; g.strokeStyle = '#cfe9ff'; g.lineWidth = 0.5;             // žiariaci kruh pri nohách
    g.beginPath(); g.ellipse(ax + 0.5, ay + 0.5, 7 + pulse, 2.5 + pulse * 0.5, 0, 0, 6.29); g.stroke(); g.lineWidth = 1;
    g.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {                                                                 // iskričky stúpajú okolo
      const f = (time * 0.9 + k / 4) % 1, px = ax + Math.sin(time * 3 + k * 1.7) * 6, py = ay - f * hh;
      g.globalAlpha = 1 - f; fpx(px, py, k % 2 ? '#ffffff' : '#bfe3ff');
    }
    g.globalAlpha = 1;
  }
  // výber miesta pre obliehací stroj: voľné políčka, kam sa dá postaviť, sa jemne rozsvietia; políčko zdvihnutého stroja bliká
  function drawSiegePick(time) {
    const o = st.siegePick.order || st.siegePick.unit;
    g.fillStyle = 'rgba(255,255,255,0.1)'; // voľné miesta ako pri stavaní (mriežku kreslí drawBuildOverlay)
    for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) if (siegeSpotOk(c, r, o)) g.fillRect(tileX(c) + 1, tileY(r) + 1, T - 2, T - 2);
    if (!o) return;
    const { c, r } = siegeCell(o.x, o.y);
    if (Math.floor(time * 4) % 2) corners(tileX(c), tileY(r), tileX(c) + T - 1, tileY(r) + T - 1, '#fff070');
  }
  // červený výkričník nad vojenskou budovou, z ktorej sa vojaci nedostanú von (kreslí sa nad všetkými stavbami)
  function drawBlockedMarks(time) {
    const blink = Math.floor(time * 4) % 2;
    for (const b of blockedBarracks()) {
      const x = bCenter(b).x - 2, y = tileY(b.r) + T - bsprOf(b.kind, b.lvl).h - 11 + (blink ? -1 : 0);
      g.fillStyle = PAL.K; g.fillRect(x - 1, y - 1, 5, 11);
      g.fillStyle = '#e84838'; g.fillRect(x, y, 3, 6); g.fillRect(x, y + 7, 3, 2);
      g.fillStyle = '#ff9a80'; g.fillRect(x, y, 1, 5);
    }
  }
  // polopriehľadná stavba pri ukladaní a presúvaní: kreslí sa tak isto ako postavená (drawBuilding) – úroveň, ľadový režim,
  // trebuchet, vejúce zástavy a plameň, otočná balista, brána v hradbe
  function ghostBld(b, time) {
    const x0 = tileX(b.c), y0 = tileY(b.r), wl = Math.max(1, Math.min(5, b.lvl || 1)) - 1, seed = b.c * 0.7 + b.r * 0.3;
    if (b.kind === 'wall') {
      const ga = b.gate && gateArtOf(wl);
      if (ga) { g.drawImage(bldCanvas(ga, time, seed), x0 + T / 2 - ga.w / 2, y0 + 18 - ga.h, ga.w, ga.h); return; }
      const m = (joinsV(b.c, b.r - 1) ? 1 : 0) | (joins(b.c + 1, b.r) ? 2 : 0) | (joinsV(b.c, b.r + 1) ? 4 : 0) | (joins(b.c - 1, b.r) ? 8 : 0); // napojí sa na susedov na novom mieste
      wallImg(g, wallsOf()[wl][m], x0, y0);
      if (b.gate) g.drawImage(gatesOf()[wl].c, x0, y0 - 15);
      return;
    }
    if (TRAPS[b.kind]) { trapImg(g, BSPR[b.kind], x0, y0); return; }
    const spr = isTreb(b) && b.fired > 0 ? trebSpr(b) : bsprOf(iceMage(b) ? 'mageIce' : b.kind, b.lvl);
    g.drawImage(bldCanvas(spr, time, seed), x0 + bW(b) * T / 2 - Math.floor(spr.w / 2) + artDX(b.kind), y0 + T + 1 - spr.h, spr.w, spr.h);
    if (b.kind === 'ballista' && hasTurret(b)) {
      const tu = turretSprs(b)[b.face == null ? 6 : b.face], p = turretAt(b);
      g.drawImage(tu.c, Math.round((p.x - tu.w / 2) * 2) / 2, Math.round((p.y + 2 - tu.h) * 2) / 2, tu.w, tu.h);
    }
  }
  function drawBuildOverlay(time) {
    const zt = zoneTopRow();
    const blink = Math.floor(time * 4) % 2;
    // hranica zóny
    g.fillStyle = 'rgba(255,240,112,0.55)';
    const yb = tileY(zt), xl = tileX(zoneCol0()), xr = tileX(zoneCol1()) - 1, yz = tileY(G.rows);
    for (let x = xl; x < xr + 1; x += 4) g.fillRect(x, yb, 2, 1);       // horná hranica a boky zóny (zóna nie je cez celú šírku)
    for (let y = yb; y < yz; y += 4) { g.fillRect(xl, y, 1, 2); g.fillRect(xr, y, 1, 2); }
    // mriežka: tenké čiary po okrajoch políčok, výraznejšie keď je zvolená stavba alebo sa vkladá stroj
    // (stroj stojí pred zónou – mriežka vtedy siaha aj na jeho dva rady, voľné políčka sa podfarbia)
    const active = st.tool || st.siegePick;
    const lineCol = active ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.13)';
    const inHall = (c, r) => !isAssault() && hallTile(c, r); // pri útoku na hrad radnica nie je – mriežka aj na jej mieste
    const freeT = st.siegePick || (st.tool && st.tool !== 'mine' && !ZONE_KINDS[st.tool]); // budova či stroj mimo zóny: mriežka do 10. radu odspodu
    const r0 = freeT ? freeRow0() : zt;
    for (let r = r0; r <= G.rows - 1; r++) for (let c = 0; c < G.cols; c++) {
      if (inHall(c, r)) continue;
      if (!freeT && r >= zt && (c < zoneCol0() || c >= zoneCol1())) continue; // mimo zóny po stranách mriežka nie je (pre voľné budovy a stroj áno)
      const x = tileX(c), y = tileY(r), o = occAt(c, r);
      if (!o && st.tool === 'mine') { /* baňa: len na zlatej rude za zónou (nižšie) */ }
      else if (!o && (st.tool || st.siegePick)) { g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 1, y + 1, T - 2, T - 2); }
      g.fillStyle = lineCol;
      g.fillRect(x + 1, y, T - 1, 1); g.fillRect(x, y + 1, 1, T - 1);       // horná a ľavá hrana
      if (c === G.cols - 1 || inHall(c + 1, r) || (!freeT && r >= zt && c === zoneCol1() - 1)) g.fillRect(x + T - 1, y + 1, 1, T - 1);
      if (r === G.rows - 1 || inHall(c, r + 1)) g.fillRect(x + 1, y + T - 1, T - 1, 1);
      g.fillStyle = active ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.3)'; // rohy
      g.fillRect(x, y, 1, 1);
    }
    const col = blink ? '#f8d048' : '#fff070';
    // baňa (stavanie či presúvanie): blikajúce voľné políčka so zlatou rudou
    const mvMine = (bdrag && bdrag.moved ? bdrag.b : st.moving);
    if ((st.tool === 'mine' || (mvMine && mvMine.kind === 'mine')) && st.ore) for (const k of st.ore) {
      const [c, r] = k.split(',').map(Number); if (occAt(c, r)) continue;
      g.fillStyle = blink ? 'rgba(248,208,72,0.4)' : 'rgba(248,208,72,0.25)'; g.fillRect(tileX(c) + 1, tileY(r) + 1, T - 2, T - 2);
      corners(tileX(c), tileY(r), tileX(c) + T - 1, tileY(r) + T - 1, col);
    }
    // presúvanie: zvýrazni cieľ a ukáž polopriehľadnú stavbu
    const mv = bdrag && bdrag.moved ? bdrag.b : st.moving;
    if (mv) {
      if (st.moving) for (let r = freeRow0(); r <= G.rows - 1; r++) for (let c = 0; c < G.cols; c++) {
        if (!inHall(c, r) && !occAt(c, r) && mv.kind !== 'mine' && placeOk(mv.kind, c, r)) { g.fillStyle = 'rgba(156,212,90,0.13)'; g.fillRect(tileX(c) + 1, tileY(r) + 1, T - 2, T - 2); }
      }
      const ox = tileX(mv.c), oy = tileY(mv.r), mw = bW(mv) * T;
      g.fillStyle = 'rgba(28,20,14,0.45)'; g.fillRect(ox, oy, mw, T); // pôvodné miesto
      if (bdrag && bdrag.moved) {
        const h = bdrag.hover, ok = canMoveTo(mv, h.c, h.r), hx = tileX(h.c), hy = tileY(h.r);
        g.fillStyle = ok ? 'rgba(156,212,90,0.35)' : 'rgba(232,72,56,0.4)'; g.fillRect(hx, hy, mw, T);
        corners(hx, hy, hx + mw - 1, hy + T - 1, ok ? '#9cd45a' : '#e84838');
        g.globalAlpha = 0.7;
        ghostBld(Object.assign({}, mv, { c: h.c, r: h.r }), time); // presne tá podoba, akú má stavba na mieste (úroveň, režim, plameň, zástavy, brána)
        g.globalAlpha = 1;
      } else corners(ox, oy, ox + mw - 1, oy + T - 1, blink ? '#9cd45a' : '#ffffff');
    }
    if (drag && isPave(drag.kind)) { // náhľad dlažby pred pustením prsta
      const ok = dragAfford();
      g.globalAlpha = 0.75;
      drag.path.forEach((q, i) => {
        const x = tileX(q.c), y = tileY(q.r);
        drawPave(g, x, y, PAVE[drag.kind]);
        if (i >= ok) { g.fillStyle = 'rgba(232,72,56,0.55)'; g.fillRect(x, y, T, T); }
      });
      g.globalAlpha = 1;
      if (drag.path.length) {
        const q = drag.path[drag.path.length - 1], n = Math.min(drag.path.length, ok);
        const s = String(n * costOf(drag.kind)), tx = Math.max(2, Math.min(W - s.length * 4 - 2, tileX(q.c) + T / 2 - s.length * 2)), ty = tileY(q.r) - 8;
        pxText(g, s, tx, ty, n < drag.path.length ? '#e84838' : '#f8d048');
      }
    } else if (drag) { // náhľad radu hradieb pred pustením prsta
      const key = (c, r) => c + ',' + r, inPath = new Set(drag.path.map(q => key(q.c, q.r))), ok = dragAfford(), stake = drag.kind === 'stake';
      const j = (c, r) => inPath.has(key(c, r)) || joins(c, r), jv = (c, r) => inPath.has(key(c, r)) || joinsV(c, r);
      g.globalAlpha = 0.65;
      drag.path.forEach((q, i) => {
        const x = tileX(q.c), y = tileY(q.r);
        const m = (jv(q.c, q.r - 1) ? 1 : 0) | (j(q.c + 1, q.r) ? 2 : 0) | (jv(q.c, q.r + 1) ? 4 : 0) | (j(q.c - 1, q.r) ? 8 : 0);
        if (drag.kind === 'mud') { const ms = mudSpr(mudMask(q.c, q.r, (c, r) => inPath.has(key(c, r)) || mudAt(c, r)), 2 * x, 2 * y); g.drawImage(ms.c, x, y, T, T); }
        else if (drag.kind === 'hedge') { const hs = hedgeSpr((inPath.has(key(q.c, q.r - 1)) || hedgeAt(q.c, q.r - 1) ? 1 : 0) | (inPath.has(key(q.c + 1, q.r)) || hedgeAt(q.c + 1, q.r) ? 2 : 0) | (inPath.has(key(q.c, q.r + 1)) || hedgeAt(q.c, q.r + 1) ? 4 : 0) | (inPath.has(key(q.c - 1, q.r)) || hedgeAt(q.c - 1, q.r) ? 8 : 0)); g.drawImage(hs.c, x, y + T + 1 - hs.h, hs.w, hs.h); }
        else if (stake) g.drawImage(BSPR.stake.c, x, y + T + 1 - BSPR.stake.h, BSPR.stake.w, BSPR.stake.h); // jemná kresba: plátno 2×, kreslí sa v bodoch hry
        else wallImg(g, wallsOf()[0][m], x, y);
        if (i >= ok) { g.fillStyle = 'rgba(232,72,56,0.55)'; g.fillRect(x, y - 6, T, T + 6); }
      });
      g.globalAlpha = 1;
      const q = drag.path[drag.path.length - 1], n = Math.min(drag.path.length, ok);
      const s = String(n * costOf(drag.kind)), tx = Math.max(2, Math.min(W - s.length * 4 - 2, tileX(q.c) + T / 2 - s.length * 2)), ty = tileY(q.r) - 14;
      pxText(g, s, tx, ty, n < drag.path.length ? '#e84838' : '#f8d048');
    }
    if (st.sel === HALL) { const h = hallRect(); corners(h.x0, h.y0 - 8, h.x1 - 1, h.y1 - 1, col); }
    else if (selGroup()) for (const w of st.selGroup) corners(tileX(w.c), tileY(w.r), tileX(w.c) + T - 1, tileY(w.r) + T - 1, col);
    else if (st.sel) {
      const b = st.sel, x = tileX(b.c), y = tileY(b.r);
      corners(x, y, x + bW(b) * T - 1, y + T - 1, col);
      const rr0 = BUILD[b.kind].range ? bRange(b) : b.unit ? uRange(b.unit) : 0;
      if (rr0) { const c = bCenter(b); drawRange(c.x, c.y, rr0, time); }
    }
  }

  // bod jemnej mriežky: pol bodu hry (1 px bufferu) – efekty kúziel a strely sa kreslia jemnejšie ako terén
  const h2 = v => Math.round(v * 2) / 2;
  const fpx = (x, y, col, w, h) => { g.fillStyle = col; g.fillRect(h2(x), h2(y), w || 0.5, h || 0.5); };
  // plamene z PixelLabu (fire-art.js): veľký oheň s dymom a malý plamienok, slučka 7 snímok
  let fireSprs = null;
  const fireFrames = () => fireSprs || (typeof FIRE_BIG_ART === 'undefined' ? null : (fireSprs = {
    big: FIRE_BIG_ART.lv.map((_, i) => artBuilding(FIRE_BIG_ART, i, false)), small: FIRE_SMALL_ART.lv.map((_, i) => artBuilding(FIRE_SMALL_ART, i, false)) }));
  // horiaca stavba: veľký oheň v hornej časti stavby a dva malé pri jej spodku, každý v inej fáze; na začiatku sa rozhorí, na konci dohasne
  function drawBurning(o, sp, time) {
    const F = o.burnTeal ? tealFrames() : fireFrames(); if (!F) return; // lebka z lebkometu zapáli stavbu tyrkysovo
    if (!o.fireSpots) { const w = sp.w; o.fireSpots = [{ dx: (Math.random() - 0.5) * w * 0.25, dy: -sp.h * 0.45, big: true, ph: Math.random() * 7 },
      { dx: -w * 0.3, dy: -2, ph: Math.random() * 7 }, { dx: w * 0.28, dy: -1, ph: Math.random() * 7 }]; o.burnT0 = o.burnT; }
    g.globalAlpha = Math.min(1, o.burnT / 0.6, ((o.burnT0 || 4) - o.burnT) / 0.25 + 0.2);
    for (const s of o.fireSpots) {
      const fr = (s.big ? F.big : F.small), f = fr[Math.floor(time * 10 + s.ph) % fr.length];
      g.drawImage(f.c, h2(o.x + s.dx - f.w / 2), h2(o.y + s.dy - f.h), f.w, f.h);
    }
    g.globalAlpha = 1;
  }
  // ohne na poškodenej stavbe hráča (rovnaké plamene ako horiaca stavba po sude smoly): pod 60 % zdravia horí malý plameň na streche,
  // pod 35 % aj veľký oheň s dymom a dva malé pri spodku; nemŕtvym horí tyrkysový oheň (plamene prefarbené, dym ostane sivý)
  const DMG_FIRE1 = 0.6, DMG_FIRE2 = 0.35, TEAL_FIRE = ['#0e5a5a', '#1e9a98', '#35ddda', '#8af4ee', '#e8fffc'];
  let tealSprs = null;
  function tealFire(spr) {
    const c = document.createElement('canvas'); c.width = spr.c.width; c.height = spr.c.height;
    const x = c.getContext('2d'); x.drawImage(spr.c, 0, 0);
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data, ramp = TEAL_FIRE.map(hexRGB);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      if (r - b < 40) continue; // dym a tmavý obrys ostanú
      const L = (r * 0.3 + gg * 0.59 + b * 0.11) / 255, k = Math.max(0, Math.min(4, Math.round(L * 5 - 0.6))), q = ramp[k];
      d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2];
    }
    x.putImageData(im, 0, 0);
    return Object.assign({}, spr, { c });
  }
  const tealFrames = () => tealSprs || (fireFrames() && (tealSprs = { big: fireFrames().big.map(tealFire), small: fireFrames().small.map(tealFire) }));
  const dmgFireOf = und => und ? tealFrames() : fireFrames();
  const hpShare = b => BUILD[b.kind] && BUILD[b.kind].hp ? b.hp / bMaxHp(b) : 1;
  function drawDmgFire(r, cx, bot, sp, time, seed, wide, und = isUndead()) { // und: tyrkysový oheň nemŕtvych (stavby hráča aj nepriateľa)
    if (r >= DMG_FIRE1) return;
    const F = dmgFireOf(und); if (!F) return;
    const h = (k, m) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1 * m; // stále miesta ohňov pre stavbu
    const w = sp.w, spots = r < DMG_FIRE2
      ? [{ dx: (h(1, 1) - 0.5) * w * 0.25, dy: -sp.h * 0.45, big: true }, { dx: -w * 0.3, dy: -2 }, { dx: w * 0.28, dy: -1 }]
      : [{ dx: (h(2, 1) - 0.5) * w * 0.4, dy: -sp.h * (wide ? 0.4 : 0.55) }];
    if (wide && r < DMG_FIRE2) spots.push({ dx: -w * 0.22, dy: -sp.h * 0.55 }, { dx: w * 0.2, dy: -sp.h * 0.6, big: true }); // hrad je veľký – horí na viacerých miestach
    spots.forEach((s, i) => {
      const fr = s.big ? F.big : F.small, f = fr[Math.floor(time * 10 + h(i + 3, 7)) % fr.length];
      g.drawImage(f.c, h2(cx + s.dx - f.w / 2), h2(bot + s.dy - f.h), f.w, f.h);
    });
  }
  let barrelSpr = null; // sud horiacej smoly orkského vrhača (pripraví sa pri prvom výstrele)
  function drawProj(p) {
    const r = Math.round;
    if (p.k === 'lance') { // ťažký šíp: drevená žŕdka s kovovým hrotom a červenými pierkami
      const x = p.x, y = p.y;
      for (let k = 0; k < 8; k++) { g.fillStyle = k < 2 ? '#e8ecf4' : k > 5 ? '#e84838' : '#a86c38'; g.fillRect(r(x - p.vx * k), r(y - p.vy * k), 1, 1); }
      g.fillStyle = PAL.K; g.fillRect(r(x + p.vx), r(y + p.vy), 1, 1);
      return;
    }
    if (p.k === 'cobra') { // jed kobry v jemnej mriežke: tmavozelený obrys, svetlé jadro
      const x = h2(p.x), y = h2(p.y);
      fpx(x - 1, y - 1, '#1e4a14', 2.5, 2.5); fpx(x - 0.5, y - 0.5, '#62a03a', 1.5, 1.5); fpx(x - 0.5, y - 0.5, '#e8f8a0');
      return;
    }
    if (p.molten) { // chuchvalec roztaveného kovu: žeravé jadro, oranžový okraj, svit; tieň na zemi
      const x = h2(p.x), y = h2(p.y - (p.lift || 0));
      g.fillStyle = 'rgba(10,8,6,0.3)'; g.fillRect(x - 1.5, h2(p.y) + 1, 3.5, 0.5);
      const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.2; fDisc(x, y, 4.5, 4.5, MOLTEN[2]); g.globalAlpha = 1; g.globalCompositeOperation = op;
      fDisc(x, y, 2.5, 2.5, MOLTEN[0]); fDisc(x, y, 2, 2, MOLTEN[2]); fDisc(x - 0.5, y - 0.5, 1, 1, MOLTEN[3]); fpx(x - 1, y - 1, MOLTEN[4], 1, 1);
      return;
    }
    if (p.heavy) { // ťažká strela z kušovej veže (jemná kresba): kovový hrot, drevené telo, fialové krídelká
      const ol = Math.abs(p.vx) > Math.abs(p.vy) ? [0, 0.5] : [0.5, 0], cols = ['#ffffff', '#f0f4f8', '#9da3af', '#9da3af', '#86603e', '#86603e', '#5a3e2a', '#86603e', '#5a3e2a', '#ddeeff', '#ddeeff', '#ccddee'];
      for (let k = -1; k < 13; k++) for (const sg of [-1, 0, 1, 2]) fpx(p.x - p.vx * k / 2 + ol[0] * sg, p.y - p.vy * k / 2 + ol[1] * sg, 'rgba(20,16,24,0.9)');
      for (let k = 0; k < 12; k++) for (const sg of k ? [0, 1] : [0]) fpx(p.x - p.vx * k / 2 + ol[0] * sg, p.y - p.vy * k / 2 + ol[1] * sg, cols[k]);
      return;
    }
    if (p.k === 'pitch') { // chuchvalec smoly v jemnej mriežke: čierny obrys, tmavohnedé telo, slabý lesk; tieň na zemi
      const x = h2(p.x), y = h2(p.y - (p.lift || 0));
      g.fillStyle = 'rgba(10,8,6,0.3)'; g.fillRect(x - 1, h2(p.y) + 2, 2.5, 0.5);
      fpx(x - 1.5, y - 1, '#0c0806', 3.5, 2.5); fpx(x - 1, y - 1.5, '#0c0806', 2.5, 3.5);
      fpx(x - 1, y - 1, '#2a1c12', 2.5, 2.5); fpx(x - 0.5, y - 0.5, '#4a3220', 1.5, 1);
      fpx(x - 0.5, y - 1, '#8a6a48', 1, 0.5); fpx(x - 0.5, y - 1, '#d0b090');
      return;
    }
    if (p.k === 'venom') { // chuchvalec jedu v jemnej mriežke: tmavý obrys, zelené telo v troch odtieňoch, lesk, odkvapkávajúci chvost; tieň na zemi
      const x = h2(p.x), y = h2(p.y - (p.lift || 0)), wob = Math.floor(performance.now() / 90 + p.sx) % 2 * 0.5; // kvapka sa vlní
      g.fillStyle = 'rgba(10,8,6,0.3)'; g.fillRect(x - 1, h2(p.y) + 2, 2.5, 0.5);
      fpx(x - 0.5, y + 1.5, '#10200a', 1, 1 + wob); fpx(x, y + 1.5, '#3a8a2a', 0.5, 0.5 + wob);            // odkvapkávajúci chvost
      fpx(x - 1.5, y - 1, '#10200a', 3.5, 2.5); fpx(x - 1, y - 1.5, '#10200a', 2.5, 3.5);                  // obrys
      fpx(x - 1, y - 1, '#3a8a2a', 2.5, 2.5); fpx(x - 0.5, y - 0.5, '#7ad040', 1.5, 1.5);                  // telo
      fpx(x - 1, y - 1, '#c8f070', 1, 0.5); fpx(x - 1, y - 1, '#f0ffd0');                                  // lesk
      return;
    }
    if (p.k === 'ice') { // ľadový úlomok so svetlým stredom
      const x = r(p.x), y = r(p.y);
      g.fillStyle = PAL.K; g.fillRect(x - 1, y - 2, 3, 5); g.fillRect(x - 2, y - 1, 5, 3);
      g.fillStyle = '#88d0f0'; g.fillRect(x - 1, y - 1, 3, 3); g.fillRect(x, y - 2, 1, 5);
      g.fillStyle = '#ffffff'; g.fillRect(x, y - 1, 1, 1);
      if (Math.random() < 0.5) part(p.x, p.y, 0, 0, 0.25, '#c8ecff', 0);
      return;
    }
    if (p.cannon) { // železná guľa z veľkého dela (jemná kresba): tmavá guľa s leskom, za ňou dymová stopa, tieň na zemi
      const x = h2(p.x), y = h2(p.y);
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(x - 1.5, h2(p.gy) + 2, 3.5, 0.5); g.fillRect(x - 1, h2(p.gy) + 1.5, 2.5, 1.5);
      if (p.t > 0.03) part(p.x, p.y, (Math.random() - 0.5) * 3, -2, 0.35, Math.random() < 0.5 ? '#8a8e98' : '#c4cad4', -4);
      fpx(x - 1.5, y - 1, '#101016', 3.5, 2.5); fpx(x - 1, y - 1.5, '#101016', 2.5, 3.5); fpx(x - 1, y - 1, '#323540', 2.5, 2.5); fpx(x - 1, y - 1, '#4a4e5b', 1.5, 1.5); fpx(x - 0.5, y - 0.5, '#9298a6'); fpx(x - 1, y - 0.5, '#e8eef6'); // 7×7 jemných bodov, akurát do ústia
      return;
    }
    if (p.k === 'rock' && p.big) { // balvan z trebuchetu: väčší, s tieňom na zemi
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 2, r(p.gy), 5, 1);
      const x = r(p.x), y = r(p.y);
      g.fillStyle = PAL.K; g.fillRect(x - 3, y - 2, 7, 5); g.fillRect(x - 2, y - 3, 5, 7);
      g.fillStyle = '#625a6c'; g.fillRect(x - 2, y - 2, 5, 5);
      g.fillStyle = '#848490'; g.fillRect(x - 2, y - 2, 3, 3);
      g.fillStyle = '#c0c0c8'; g.fillRect(x - 1, y - 1, 1, 1);
      g.fillStyle = '#3c3846'; g.fillRect(x + 1, y + 1, 2, 1); g.fillRect(x + 2, y, 1, 2);
      return;
    }
    if (p.k === 'rock' && p.skull) { // horiaca lebka z lebkometu (jemná kresba po pol bode): kosť, tyrkysové oči, nad ňou tyrkysový plameň, tieň na zemi
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 1, r(p.gy), 3, 1);
      const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2, fl = Math.floor(performance.now() / 80) % 2 * 0.5;
      fpx(x - 2, y - 2, PAL.K, 4, 3); fpx(x - 1.5, y + 1, PAL.K, 3, 1);
      fpx(x - 1.5, y - 1.5, '#d8ccb0', 3, 2); fpx(x - 1, y + 0.5, '#b8a888', 2, 0.5); fpx(x - 1.5, y - 1.5, '#e8e0cc', 1, 0.5);
      fpx(x - 1, y - 0.5, '#35ddda', 0.5, 0.5); fpx(x + 0.5, y - 0.5, '#35ddda', 0.5, 0.5);
      fpx(x - 1.5, y - 3 - fl, '#1e9a98', 3, 1); fpx(x - 1, y - 3.5 - fl, '#35ddda', 2, 1); fpx(x - 0.5, y - 4 - fl, '#8af4ee', 1, 0.5); fpx(x - 0.5, y - 4.5 - fl, '#e8fffc', 0.5, 0.5);
      if (Math.random() < 0.5) part(p.x, p.y - 3, (Math.random() - 0.5) * 8, -6, 0.35, Math.random() < 0.5 ? '#35ddda' : '#3e3e4c', -2);
      return;
    }
    if (p.k === 'rock' && p.sun) { // slnečný balvan z púštneho vrhača (jemná kresba po pol bode): guľatý pieskovec, na ňom zlatý slnečný kotúč, za ním zlaté iskry, tieň na zemi
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 1, r(p.gy), 3, 1);
      const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2, gl = Math.floor(performance.now() / 90) % 2;
      fpx(x - 1.5, y - 2.5, PAL.K, 3, 5); fpx(x - 2.5, y - 1.5, PAL.K, 5, 3); fpx(x - 2, y - 2, PAL.K, 4, 4);
      fpx(x - 1, y - 2, '#b8945c', 2, 4); fpx(x - 2, y - 1, '#b8945c', 4, 2); fpx(x - 1.5, y - 1.5, '#b8945c', 3, 3);
      fpx(x - 1.5, y - 1.5, '#d8b880', 1.5, 1); fpx(x - 1.5, y - 1.5, '#ecd8a8', 0.5, 0.5); fpx(x + 0.5, y + 0.5, '#8a6a40', 1, 1); fpx(x - 0.5, y + 1, '#8a6a40', 1.5, 0.5);
      fpx(x - 0.5, y - 0.5, gl ? '#fff070' : '#f8d048', 1, 1); fpx(x - 0.5, y - 1, '#e8b830', 1, 0.5); fpx(x - 0.5, y + 0.5, '#e8b830', 1, 0.5); fpx(x - 1, y - 0.5, '#e8b830', 0.5, 1); fpx(x + 0.5, y - 0.5, '#e8b830', 0.5, 1);
      if (Math.random() < 0.6) part(p.x + (Math.random() - 0.5) * 2, p.y, (Math.random() - 0.5) * 6, -3, 0.3, Math.random() < 0.6 ? '#f8e070' : '#d8b880', -2);
      return;
    }
    if (p.k === 'rock' && p.seed) { // semeno zo semenometu (jemná kresba po pol bode): zlaté semeno v zelenej čiapočke, za ním lístky, tieň na zemi
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 1, r(p.gy), 3, 1);
      const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
      fpx(x - 1.5, y - 2.5, PAL.K, 3, 5.5); fpx(x - 2.5, y - 1.5, PAL.K, 5, 3); fpx(x - 2, y - 2, PAL.K, 4, 4);
      fpx(x - 1.5, y - 1, '#c89a2a', 3, 2.5); fpx(x - 2, y - 1, '#c89a2a', 4, 1.5); fpx(x - 1, y + 1.5, '#c89a2a', 2, 0.5); fpx(x - 0.5, y + 2, '#8a6a1a', 1, 0.5);
      fpx(x - 1.5, y - 0.5, '#f0c848', 2, 1.5); fpx(x - 1, y - 0.5, '#fff2b0', 1, 0.5); fpx(x + 1, y + 0.5, '#8a6a1a', 0.5, 0.5);
      fpx(x - 1, y - 2, '#4a8a3e', 2, 0.5); fpx(x - 2, y - 1.5, '#4a8a3e', 4, 0.5); fpx(x - 1.5, y - 1, '#2e5a30', 0.5, 0.5); fpx(x + 1, y - 1, '#2e5a30', 0.5, 0.5); fpx(x - 1, y - 2, '#78b850', 1, 0.5); fpx(x - 0.5, y - 3, '#4a3626', 1, 1);
      if (Math.random() < 0.5) part(p.x + (Math.random() - 0.5) * 2, p.y - 2, (Math.random() - 0.5) * 8, -3, 0.35, Math.random() < 0.5 ? '#78b850' : '#f0c848', 8);
      return;
    }
    if (p.k === 'rock' && p.fire) { // sud horiacej smoly: tmavý sud s obručou, na ňom plameň po pol bode, tieň na zemi
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 1, r(p.gy), 3, 1);
      const x = r(p.x), y = r(p.y), fl = Math.floor(performance.now() / 80) % 2 * 0.5;
      const bs = typeof ORC_BARREL_ART !== 'undefined' && (barrelSpr || (barrelSpr = artBuilding(ORC_BARREL_ART, 0, false))); // sud z PixelLabu (Projektil.png)
      if (bs) g.drawImage(bs.c, h2(p.x - bs.w / 2), h2(p.y - bs.h + 2.5), bs.w, bs.h);
      else {
        g.fillStyle = PAL.K; g.fillRect(x - 2, y - 2, 5, 5);
        g.fillStyle = '#3e2614'; g.fillRect(x - 1, y - 1, 3, 3);
        g.fillStyle = '#44444f'; g.fillRect(x - 1, y, 3, 0.5);
        fpx(x - 1, y - 2.5 - fl, '#d83818', 3, 1); fpx(x - 0.5, y - 3.5 - fl, '#f89838', 2, 1); fpx(x, y - 4 - fl, '#fff070', 1, 0.5);
      }
      if (Math.random() < 0.5) part(p.x, p.y - 3, (Math.random() - 0.5) * 8, -6, 0.35, Math.random() < 0.5 ? '#f89838' : '#3e3e4c', -2);
      return;
    }
    if (p.k === 'rock') {
      g.fillStyle = 'rgba(10,8,6,0.35)'; g.fillRect(r(p.x) - 1, r(p.gy), 3, 1);
      const x = r(p.x), y = r(p.y);
      g.fillStyle = PAL.K; g.fillRect(x - 2, y - 1, 5, 3); g.fillRect(x - 1, y - 2, 3, 5);
      g.fillStyle = '#848490'; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = '#c0c0c8'; g.fillRect(x - 1, y - 1, 1, 1);
      g.fillStyle = '#525262'; g.fillRect(x + 1, y + 1, 1, 1);
      return;
    }
    if (p.k === 'leaf') { drawLeafArrow(p.x, p.y, p.vx, p.vy, p.glow); return; }
    if (p.k === 'bullet') { // guľka z pušky (jemná mriežka): svetlé jadro a krátka žltkastá stopa za ním
      const sp = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp;
      for (let k = 6; k >= 1; k--) fpx(p.x - ux * k / 2, p.y - uy * k / 2, k > 3 ? 'rgba(255,224,140,' + (0.15 + 0.1 * (6 - k)) + ')' : '#f8d048');
      fpx(p.x, p.y, '#1c140e', 1, 1); fpx(p.x, p.y, '#fff4c0');
      return;
    }
    if (p.k === 'arrow' || p.k === 'farrow') {
      const cols = p.k === 'farrow' ? ['#fff070', '#f89838', '#d83818', '#6e4422', '#f89838', '#d83818'] : ['#f4f4f8', '#c8ccd8', '#8a5428', '#6e4422', '#ffffff', '#e84838'];
      const ol = Math.abs(p.vx) > Math.abs(p.vy) ? [0, 0.5] : [0.5, 0]; // tmavý lem pod šípom (bokom pri zvislom letu), aby bol vidieť aj na svetlom piesku
      for (let k = 0; k < 12; k++) for (const sg of [1, -1]) fpx(p.x - p.vx * k / 2 + ol[0] * sg, p.y - p.vy * k / 2 + ol[1] * sg, 'rgba(28,18,10,0.85)'); // lem z oboch strán
      for (let k = 0; k < 12; k++) fpx(p.x - p.vx * k / 2, p.y - p.vy * k / 2, cols[k >> 1]); // jemná čiara šípu
    } else if (p.k === 'bolt') {
      const cols = ['#ffffff', '#bcc0cc', '#4a4e60', '#4a4e60', '#4a4e60'];
      for (let k = 0; k < 5; k++) { g.fillStyle = cols[k]; g.fillRect(r(p.x - p.vx * k), r(p.y - p.vy * k), 1, 1); }
      g.fillStyle = 'rgba(255,255,255,0.25)';
      for (let k = 5; k < 9; k++) g.fillRect(r(p.x - p.vx * k), r(p.y - p.vy * k), 1, 1);
    } else if (p.k === 'soul') { // strela duše pána duchov (jemná mriežka): tyrkysová guľa s tmavým okrajom a jasným jadrom
      const x = h2(p.x), y = h2(p.y), pu = 0.5 + 0.5 * Math.sin(performance.now() / 70);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(53,221,218,' + (0.2 + 0.12 * pu) + ')'; g.beginPath(); g.arc(x, y, 5.5 + pu, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(170,255,255,0.25)'; g.beginPath(); g.arc(x, y, 3.5, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
      fDisc(x, y, 2.5, 2.5, '#0a3a3a'); fDisc(x, y, 2, 2, '#1e8a88'); fDisc(x - 0.25, y - 0.25, 1.5, 1.5, '#35ddda');
      fDisc(x - 0.5, y - 0.5, 0.75, 0.75, '#7aeee8'); fpx(x - 1, y - 1, '#c8fffa', 1, 0.5); fpx(x - 1, y - 1, '#ffffff');
    } else if (p.k === 'spirit') { // žiarivá zelená guľa temného šamana (jemná mriežka): pulzujúca žiara, tmavý okraj, svetlé jadro, lesk
      const x = h2(p.x), y = h2(p.y), pu = 0.5 + 0.5 * Math.sin(performance.now() / 70);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(122,208,64,' + (0.2 + 0.12 * pu) + ')'; g.beginPath(); g.arc(x, y, 5.5 + pu, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(200,240,112,0.25)'; g.beginPath(); g.arc(x, y, 3.5, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
      fDisc(x, y, 2.5, 2.5, '#1e4a14'); fDisc(x, y, 2, 2, '#3a8a2a'); fDisc(x - 0.25, y - 0.25, 1.5, 1.5, '#7ad040');
      fDisc(x - 0.5, y - 0.5, 0.75, 0.75, '#c8f070'); fpx(x - 1, y - 1, '#f0ffd0', 1, 0.5); fpx(x - 1, y - 1, '#ffffff');
    } else {
      const x = r(p.x), y = r(p.y);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(248,120,40,0.35)'; g.beginPath(); g.arc(x + 0.5, y + 0.5, 5, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
      for (const [rr, col] of [[2.6, '#8c2018'], [2.1, '#d83818'], [1.5, '#f89838'], [0.9, '#fff070'], [0.4, '#ffffff']]) { g.fillStyle = col; g.beginPath(); g.arc(p.x, p.y, rr, 0, 6.29); g.fill(); }
    }
  }

  function drawDrop(dr) {
    if (dr.delay > 0) return;
    const x = Math.round(dr.x), y = Math.round(dr.y);
    const cols = ['#e84838', '#e84838', '#ffffff', '#ffffff', '#a86c38', '#a86c38', '#a86c38', '#a86c38', '#a86c38', '#6e4422', '#f4f4f8', '#80869a'];
    for (let k = 0; k < 12; k++) fpx(x, y - 5 + k / 2, cols[k]); // pierka, drievko, hrot
  }

  // blesk: lomená čiara z neba cez zasiahnutých nepriateľov (biele jadro, žltý okraj)
  // lúč zrkadlovej veže v jemnej mriežke: zlatý okraj a biele jadro; s rastúcou silou hrubne a jasnie, na cieli iskrí
  function drawMirrorBeam(b, time) {
    const m = mirrorAt(b), e = b.beamT, tx = e.x, ty = e.y - e.h * 0.55, k = (mirrorMul(b) - 1) / (MIRROR_DEF.max - 1); // 0 → 1
    const steps = Math.max(1, Math.round(Math.hypot(tx - m.x, ty - m.y) * 2)), fl = 0.85 + 0.15 * Math.sin(time * 40);
    const ow = 1 + k * 2, cw = 0.5 + k * 1; // šírka okraja a jadra (v bodoch)
    g.globalAlpha = (0.35 + 0.35 * k) * fl;
    for (let s = 0; s <= steps; s++) { const x = m.x + (tx - m.x) * s / steps, y = m.y + (ty - m.y) * s / steps; fpx(x - ow / 2, y - ow / 2, '#f0c848', ow + 0.5, ow + 0.5); }
    g.globalAlpha = (0.75 + 0.25 * k) * fl;
    for (let s = 0; s <= steps; s++) { const x = m.x + (tx - m.x) * s / steps, y = m.y + (ty - m.y) * s / steps; fpx(x - cw / 2, y - cw / 2, k > 0.5 ? '#ffffff' : '#fff2b0', cw, cw); }
    g.globalAlpha = 1;
    const r = 1 + k * 1.5; // žiara na zrkadle a horiaci bod na cieli
    fpx(m.x - r, m.y - 0.5, '#fff8ec', r * 2, 1); fpx(m.x - 0.5, m.y - r, '#fff8ec', 1, r * 2);
    fpx(tx - r, ty - r, '#f0c848', r * 2, r * 2); fpx(tx - r / 2, ty - r / 2, '#ffffff', r, r);
    if (Math.random() < 0.3 + 0.5 * k) part(tx, ty, (Math.random() - 0.5) * 30, -Math.random() * 24, 0.3, Math.random() < 0.5 ? '#f0c848' : '#fff2b0', 60);
  }
  function drawBolt(b) {
    g.globalAlpha = Math.min(1, b.life / b.max * 1.6);
    for (let i = 1; i < b.pts.length; i++) {
      const a = b.pts[i - 1], c = b.pts[i], n = Math.max(2, Math.round(Math.hypot(c.x - a.x, c.y - a.y) / 3));
      let px = a.x, py = a.y;
      for (let k = 1; k <= n; k++) {
        const t = k / n, j = k < n ? (Math.random() - 0.5) * 6 : 0;
        const nx = a.x + (c.x - a.x) * t + j, ny = a.y + (c.y - a.y) * t;
        const steps = Math.max(1, Math.round(Math.hypot(nx - px, ny - py) * 2)); // po pol bode
        for (let s = 0; s <= steps; s++) {
          const x = px + (nx - px) * s / steps, y = py + (ny - py) * s / steps;
          fpx(x - 1, y, '#f8e048', 2.5, 0.5); fpx(x - 0.5, y, '#fff7a0', 1.5, 0.5);
          fpx(x, y, '#ffffff');
        }
        px = nx; py = ny;
      }
    }
    g.globalAlpha = 1;
  }
  // ohnivá guľa: na zemi sa sťahuje cieľový kruh, z neba šikmo padá žeravá guľa so žiarou
  function drawFallingFireball(f) {
    const p = Math.max(0, f.t / f.max), fx = f.x + 30 * p, fy = f.y - 90 * p, R = SPELLS.fireball.R;
    g.strokeStyle = 'rgba(248,120,48,' + (0.85 * (1 - p)) + ')'; g.lineWidth = 0.5;
    g.beginPath(); g.ellipse(f.x, f.y, R * (0.35 + 0.65 * p) + 1, (R * (0.35 + 0.65 * p) + 1) * 0.7, 0, 0, 6.29); g.stroke();
    g.fillStyle = 'rgba(20,10,4,' + (0.35 * (1 - p)) + ')'; g.beginPath(); g.ellipse(f.x, f.y, 6 * (1 - p) + 1, 3 * (1 - p) + 0.5, 0, 0, 6.29); g.fill(); // tieň gule
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(fx, fy, 1, fx, fy, 11);
    gr.addColorStop(0, 'rgba(255,200,90,0.8)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 11, 0, 6.29); g.fill();
    g.globalCompositeOperation = 'source-over';
    const X = Math.round(fx), Y = Math.round(fy);
    for (const [r, col] of [[4.5, PAL.K], [3.6, '#a02810'], [2.8, '#f86818'], [1.8, '#f8d048'], [0.8, '#fff7c8']]) { g.fillStyle = col; g.beginPath(); g.arc(X, Y, r, 0, 6.29); g.fill(); }
  }
  // uzdravenie: na vyliečeného zostúpi zelený stĺp svetla, pod ním sa rozžiari kruh a hore stúpajú zelené krížiky
  function drawHealFx(h) {
    const u = h.u, p = h.t / h.max, a = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8, x = Math.round(u.x), y = Math.round(u.y);
    const w = h.big ? 7 : 4, top = y - (h.big ? 70 : 40) * Math.min(1, p * 4);
    g.globalCompositeOperation = 'lighter';
    const col = g.createLinearGradient(0, top, 0, y);
    col.addColorStop(0, 'rgba(120,230,90,0)'); col.addColorStop(0.7, 'rgba(110,220,80,' + (0.28 * a) + ')'); col.addColorStop(1, 'rgba(160,240,120,' + (0.4 * a) + ')');
    g.fillStyle = col; g.fillRect(x - w, top, w * 2, y - top);
    g.fillStyle = 'rgba(200,255,180,' + (0.3 * a) + ')'; g.fillRect(x, top, 1, y - top - 14); // tenké jasné jadro stĺpa nad postavou
    const gr = g.createRadialGradient(x, y, 1, x, y, w * 2);
    gr.addColorStop(0, 'rgba(140,240,100,' + (0.6 * a) + ')'); gr.addColorStop(1, 'rgba(120,230,90,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w * 2, w * 0.8, 0, 0, 6.29); g.fill();
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < (h.big ? 4 : 2); i++) { // zelené krížiky stúpajú a blednú
      const q = (p * 1.4 + i / (h.big ? 4 : 2)) % 1, cx = x + Math.round(Math.sin(i * 2.3 + p * 3) * (w + 2)), cy = Math.round(y - 6 - q * (h.big ? 26 : 18));
      g.globalAlpha = a * (1 - q);
      fpx(cx - 1.5, cy - 0.5, PAL.K, 3.5, 1.5); fpx(cx - 0.5, cy - 1.5, PAL.K, 1.5, 3.5);
      fpx(cx - 1, cy, '#62c040', 2.5, 0.5); fpx(cx, cy - 1, '#62c040', 0.5, 2.5);
      fpx(cx, cy, '#e8ffd0');
    }
    g.globalAlpha = 1;
  }
  // výbuch ohnivej gule: oslnivý záblesk, ohnivá guľa rozpínajúca sa do strán a rázová vlna po zemi
  // kúzlo temného šamana pri kameni palice: rozplývajúca sa zelená para – nepravidelné chumáče sa nafúknu, stúpajú
  // a unáša ich to nabok, rednú a blednú (každé kúzlo iné podľa cf.seed); na začiatku krátky záblesk kameňa
  function drawCastSwirl(cf) {
    const p = cf.t / cf.max, sd = cf.seed, rnd = i => { const v = Math.sin(sd * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); };
    if (p < 0.22) { const f = 1 - p / 0.22; g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(200,240,112,' + (0.5 * f) + ')'; g.beginPath(); g.arc(cf.x, cf.y, 2 + p * 10, 0, 6.29); g.fill(); g.restore(); fDisc(cf.x, cf.y, 1.5 * f + 0.5, 1.5 * f + 0.5, '#f0ffd0'); }
    for (let i = 0; i < 9; i++) { // chumáče pary
      const st0 = rnd(i) * 0.25, q = (p - st0) / (1 - st0); if (q <= 0 || q >= 1) continue;
      const ang = rnd(i + 20) * 6.283, dist = (1.5 + rnd(i + 40) * 4) * Math.sqrt(q); // para sa rozvalí okolo kameňa pri hlave, nestúpa
      const drift = (rnd(i + 60) - 0.5) * 3 * q + Math.sin(q * 6 + i) * 1; // jemné vlnenie
      const x = cf.x + Math.cos(ang) * dist + drift, y = cf.y + 2 + Math.sin(ang) * dist * 0.6 + Math.cos(q * 5 + i) * 0.6;
      const r = (1 + rnd(i + 100) * 1.6) * (0.6 + q * 1.1), a = (1 - q) * (q < 0.15 ? q / 0.15 : 1);
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.45; g.fillStyle = '#7ad040'; g.beginPath(); g.ellipse(x, y, r + 1.2, (r + 1.2) * 0.8, 0, 0, 6.29); g.fill(); g.restore(); // mäkký okraj
      g.globalAlpha = a * 0.85;
      fDisc(x, y, r, r * 0.8, q < 0.45 ? '#7ad040' : '#3a8a2a');
      if (r > 1.2) fDisc(x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.4, q < 0.5 ? '#c8f070' : '#7ad040'); // svetlejší vrch chumáča
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 7; i++) { // drobné iskierky stúpajú s parou
      const q = p - rnd(i + 200) * 0.3; if (q <= 0 || q >= 0.9) continue;
      const x = cf.x + (rnd(i + 220) - 0.5) * 10 + Math.sin(q * 9 + i) * 1.5, y = cf.y + 2 + (rnd(i + 240) - 0.5) * 8 + Math.sin(q * 7 + i) * 1.5; // iskierky blikajú v pare, nestúpajú
      if ((i + Math.floor(p * 24)) % 3) fpx(x, y, q < 0.5 ? '#f0ffd0' : '#c8f070');
    }
  }
  function drawBlast(bl) {
    const p = bl.t / bl.max, e = 1 - Math.pow(1 - p, 3), R = bl.R;
    g.globalCompositeOperation = 'lighter';
    const fr = R * (0.5 + 0.7 * e), gr = g.createRadialGradient(bl.x, bl.y - 4, 1, bl.x, bl.y - 4, fr);
    gr.addColorStop(0, 'rgba(255,250,210,' + (1 - p) + ')'); gr.addColorStop(0.4, 'rgba(255,170,60,' + (0.85 * (1 - p)) + ')'); gr.addColorStop(1, 'rgba(220,60,20,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(bl.x, bl.y - 4, fr, fr * 0.8, 0, 0, 6.29); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(255,200,110,' + (0.9 * (1 - p)) + ')'; g.lineWidth = 1; // rázová vlna
    g.beginPath(); g.ellipse(bl.x, bl.y, R * 1.35 * e + 2, (R * 1.35 * e + 2) * 0.7, 0, 0, 6.29); g.stroke();
    g.lineWidth = 1;
  }
  function drawMark(m) {
    const t = 1 - m.life / m.max;
    if (m.scorch) { // spálenisko po ohnivej guli: tmavá škvrna s uhlíkmi, pomaly bledne
      const a = Math.min(1, (1 - t) * 1.5);
      g.fillStyle = 'rgba(24,16,10,' + (0.45 * a) + ')'; g.beginPath(); g.ellipse(m.x, m.y, m.R * 0.6, m.R * 0.42, 0, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(24,16,10,' + (0.35 * a) + ')'; g.beginPath(); g.ellipse(m.x, m.y, m.R * 0.35, m.R * 0.25, 0, 0, 6.29); g.fill();
      for (let k = 0; k < 7; k++) { // žeravé uhlíky, ktoré postupne zhasnú
        const ang = m.seed + k * 0.9, rr = m.R * (0.15 + (k * 37 % 10) / 22);
        g.fillStyle = t < 0.4 && k % 2 ? 'rgba(248,120,48,' + (1 - t / 0.4) + ')' : 'rgba(40,30,24,' + a + ')';
        g.fillRect(Math.round(m.x + Math.cos(ang) * rr), Math.round(m.y + Math.sin(ang) * rr * 0.7), 1, 1);
      }
      return;
    }
    if (m.wave) {
      const ease = 1 - Math.pow(1 - t, 2);
      const inner = m.holy ? '248,208,72' : m.heal ? '120,230,90' : m.rage ? '232,72,56' : m.grave ? '53,221,218' : m.roar ? '200,180,140' : m.hide ? '168,108,56' : '168,104,232'; // svätý štít zlatý, uzdravenie zelené, zúrivosť červená, rev prašný, teleport fialový
      const sa = m.soft ? 0.55 : 1; // jemnejšia vlna (obelisk života pulzuje často)
      for (const [rr, col, w] of [[m.wave * ease, (m.soft ? 'rgba(255,242,176,' : 'rgba(255,255,255,') + sa * (1 - t) + ')', m.soft ? 1 : 2], [m.wave * ease * 0.7, 'rgba(' + inner + ',' + (0.9 * sa * (1 - t)) + ')', m.soft ? 1 : 2]]) {
        g.strokeStyle = col; g.lineWidth = w;
        g.beginPath(); g.ellipse(m.x, m.y, Math.max(1, rr), Math.max(1, rr * 0.7), 0, 0, 6.29); g.stroke();
      }
      g.globalAlpha = 0.25 * (m.soft ? 0.5 : 1) * (1 - t); g.fillStyle = m.holy ? '#fff0a0' : m.heal ? '#b0f090' : m.rage ? '#ff8070' : m.grave ? '#aaffff' : m.roar ? '#d8c8a0' : m.hide ? '#e0b880' : '#c8a0ff';
      g.beginPath(); g.ellipse(m.x, m.y, Math.max(1, m.wave * ease), Math.max(1, m.wave * ease * 0.7), 0, 0, 6.29); g.fill();
      g.globalAlpha = 1; g.lineWidth = 1;
      return;
    }
    if (m.bolt) { // záblesk blesku na zemi: oslnivé biele jadro so žltou žiarou rýchlo zhasne, iskry po zemi a pomaly blednúca spálenina
      const x = Math.round(m.x), y = Math.round(m.y);
      g.fillStyle = 'rgba(28,20,14,' + (0.4 * (1 - t)) + ')';
      g.beginPath(); g.ellipse(x, y, 5, 2.5, 0, 0, 6.29); g.fill();
      const f = Math.max(0, 1 - t / 0.45); // žiara zhasne za necelú polovicu života
      if (f > 0) {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = 'rgba(255,230,120,' + (0.45 * f) + ')'; g.beginPath(); g.ellipse(x, y, 11 - 4 * t, 5 - 2 * t, 0, 0, 6.29); g.fill();
        g.fillStyle = 'rgba(255,255,235,' + (0.9 * f) + ')'; g.beginPath(); g.ellipse(x, y, 5 * f + 1, 2.5 * f + 0.5, 0, 0, 6.29); g.fill();
        g.globalCompositeOperation = 'source-over';
      }
      g.fillStyle = 'rgba(255,240,112,' + (1 - t) + ')'; // lomené iskry od miesta úderu
      for (let k = 0; k < 6; k++) {
        const a = m.seed + k * 1.05, len = 4 + (k * 7 % 5) + t * 6;
        for (let q = 2; q < len; q += 1.5) g.fillRect(Math.round(x + Math.cos(a + Math.sin(q) * 0.3) * q), Math.round(y + Math.sin(a + Math.sin(q) * 0.3) * q * 0.5), 1, 1);
      }
      return;
    }
    const r = m.no ? 4 : m.ice ? 8 + t * 18 : 6 + t * 10;
    g.fillStyle = m.no ? 'rgba(232,72,56,0.8)' : m.ice ? 'rgba(200,232,255,' + (0.9 * (1 - t)) + ')' : 'rgba(255,240,112,' + (0.9 * (1 - t)) + ')';
    const n = Math.max(8, Math.round(r * 4));
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.283;
      g.fillRect(Math.round(m.x + Math.cos(a) * r), Math.round(m.y + Math.sin(a) * r * 0.7), 1, 1);
    }
  }

  // hlavné mestá rás: územie a číslo misie na ňom (ľudia a orkovia: posledná misia vlastného územia); ostatné uzly sú osady
  const CAPITALS = { human: ['home', 10], orc: ['isles', 8], desert: ['dune', 3], elf: ['long', 2], undead: ['ash', 9], nordic: ['north', 4], swarm: ['swarm', 3] };
  // rasa, ktorej osada na uzle stojí (pôvodní obyvatelia; dobytú osadu drawMapNode kreslí v rase hráča)
  const nodeRace = i => {
    if (curLand().home) return 'human';
    const G0 = island.geom, p = G0 && island.order && G0.provs[island.order[i]];
    const r = p ? p.race : 'human';
    return r === 'polar' ? 'nordic' : r;
  };
  const isCapital = (i, race) => {
    const c = CAPITALS[race], l = curLand();
    if (!c || c[0] !== l.id) return false;
    return i + 1 === c[1];
  };
  // zástava hráča nad dobytou osadou v jemnej kresbe (pol bodu na pixel): stožiar so svetlou hranou a zlatou hlavicou,
  // látka s obrysom, ktorá sa plynulo vlní (svetlejšia, kde stúpa), vykrojený koniec; ľudia modrá, orkovia oranžová
  const MAP_FLAG_COL = { human: ['#162050', '#2e4a9a', '#3c64c8', '#6a8ee0', '#a8c4f8'], orc: ['#5a2408', '#a84a10', '#e87818', '#f8b048', '#ffd890'],
    undead: ['#0a3a3a', '#1e8a88', '#35ddda', '#7aeee8', '#c8fffa'], // nemŕtvi: tyrkysová zástava
    desert: ['#5a3a08', '#a87a14', '#e0b028', '#f4d060', '#fff0a8'], // púštni: zlatá zástava
    elf: ['#123a18', '#25692a', '#3a8a3a', '#6cb85a', '#b0e090'], // elfovia: zelená zástava
    nordic: ['#223344', '#8899bb', '#ccddee', '#eef6ff', '#ffffff'], // trpaslíci: ľadovo biela zástava
    swarm: ['#360e10', '#621c1e', '#8e2c2c', '#b84a46', '#de8a84'] }; // červená zástava osád v moci roja
  function drawMapFlag(x, top, time, ph, cols) {
    const u = 0.5, X = x * 2, Y = (top - 7) * 2; // ľavý horný roh stožiara v jemných pixeloch
    const dot = (fx, fy, col) => { g.fillStyle = col; g.fillRect(fx * u, fy * u, u, u); };
    const C = cols || MAP_FLAG_COL[landRace()], CW = 11, CH = 6;
    for (let k = 2; k < 16; k++) { dot(X - 1, Y + k, PAL.K); dot(X, Y + k, '#9a9eac'); dot(X + 1, Y + k, '#4a4e60'); dot(X + 2, Y + k, PAL.K); } // stožiar
    dot(X, Y, '#fff070'); dot(X + 1, Y, '#f8d048'); dot(X, Y + 1, '#f8d048'); dot(X + 1, Y + 1, '#b88420'); // hlavica
    const off = c => Math.round(Math.sin(time * 6 + ph - c * 0.55) * 1.3 * Math.min(1, c / 4)); // pri stožiari sa látka nehýbe
    for (let c = 0; c < CW; c++) {
      const o = off(c), slope = off(c + 1) - o, y0 = Y + 2 + o;
      for (let r = -1; r <= CH; r++) {
        const fx = X + 3 + c, fy = y0 + r;
        if (c === CW - 1 && (r === 2 || r === 3)) continue; // vykrojený koniec (lastovičí chvost)
        if ((c === CW - 2 && (r === 2 || r === 3)) || (c === CW - 1 && (r === 1 || r === 4))) { dot(fx, fy, PAL.K); continue; } // obrys výrezu
        if (r === -1 || r === CH) { dot(fx, fy, PAL.K); continue; } // obrys hore a dole
        let v = r === 0 ? 3 : r === CH - 1 ? 1 : 2; v += slope < 0 ? 1 : slope > 0 ? -1 : 0; // vlna: svetlo kde látka stúpa
        dot(fx, fy, C[Math.max(0, Math.min(4, v))]);
      }
    }
    for (const r of [0, 1, 4, 5]) dot(X + 3 + CW, Y + 2 + off(CW - 1) + r, PAL.K); // obrys na konci (okrem výrezu)
  }
  // miesto pre žrď zástavy na osade (body hry od ľavého horného rohu kresby): najvyšší nepriehľadný bod v strednej polovici,
  // bližší stred má prednosť; žrď je o bod zapustená do strechy
  function flagSpot(v) {
    if (v._flag) return v._flag;
    const W = v.c.width, H = v.c.height, k = W / v.w, d = (v.px || v.c.getContext('2d').getImageData(0, 0, W, H)).data;
    let best = null;
    for (let x = Math.round(W * 0.25); x < W * 0.75; x++) {
      let y = 0; while (y < H && !d[(y * W + x) * 4 + 3]) y++;
      if (y >= H) continue;
      const score = y + Math.abs(x - W / 2) * 0.35;
      if (!best || score < best.s) best = { s: score, x, y };
    }
    return (v._flag = best ? { x: Math.round(best.x / k), y: Math.floor(best.y / k) + 1 } : { x: Math.floor(v.w / 2), y: 0 });
  }
  function drawMapNode(i, n, time) {
    const num = missionAt(i), done = num < st.unlocked, open = num === st.unlocked;
    const anim = st.mapAnim && st.mapAnim.seg === num - 2; // hrad práve odomykaný
    const status = anim ? 'locked' : done ? 'done' : open ? 'open' : 'locked';
    const free = done || provState(i) === 'ours'; // osada misie 1 na vlastnom území patrí hráčovi od začiatku
    const race = nodeRace(i), cap = isCapital(i, race), v = mapVillage(free ? myRace() : race, cap); // osada alebo hlavné mesto rasy; dobyté patrí hráčovi (jeho rasa)
    let top;
    if (free) { g.drawImage(v.c, n.x - Math.floor(v.w / 2), n.y - v.h + 2, v.w, v.h); top = n.y - v.h + 2; }
    else { // ešte neoslobodená osada je v moci roja: farba rasy fialová a nad ňou fialová zástava roja
      const iv = v.src ? infectBldSpr(v, race) : { c: infectCanvas(v.c, race) };
      top = n.y - v.h + 2;
      g.drawImage(iv.c, n.x - Math.floor(v.w / 2), top, v.w, v.h);
    }
    const fp = flagSpot(v); // žrď stojí na najvyššej streche pri strede osady (nie nad prázdnym miestom kresby)
    drawMapFlag(n.x - Math.floor(v.w / 2) + fp.x, top + fp.y, time, i, free ? null : MAP_FLAG_COL.swarm); // zástava hráča = dobyté, fialová zástava = v moci roja
    top += fp.y;
    if (status === 'open') { // skákajúca šípka nad zástavou
      const ay = top - 17 + Math.round(Math.abs(Math.sin(time * 4)) * -3);
      for (let k = 0; k < 4; k++) { g.fillStyle = PAL.K; g.fillRect(n.x - k - 1, ay + k - 1, k * 2 + 3, 1); }
      for (let k = 0; k < 3; k++) { g.fillStyle = k === 0 ? '#fff070' : '#f8d048'; g.fillRect(n.x - (2 - k), ay + k, (2 - k) * 2 + 1, 1); }
    }
    // číslo misie: drobné číslice s obrysom, s medzerou pod hradom (zlaté = dobyté, biele = na rade, sivé = zamknuté)
    const sn = String(dispNum(num)), tw = sn.length * 4 - 1, tx = n.x - Math.floor(tw / 2), ty = n.y + 5;
    pxText(g, sn, tx, ty, status === 'done' ? '#f8d048' : status === 'open' ? '#ffffff' : '#848490');
    let bt = 2; while (bt > 0 && !starsOf(num, bt)) bt--;
    const ns = starsOf(num, bt);
    if (ns) for (let k = 0; k < 3; k++) drawStar(n.x - 7 + k * 5, ty + 7, k < ns, bt);
  }

  // malá pixelová hviezdička 5x5
  function drawStar(x, y, on, tier) {
    const tc = TIERS[tier || 0];
    const rows = ['..1..', '.111.', '11111', '.111.', '.1.1.'];
    g.fillStyle = PAL.K;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (rows[r][c] === '1') g.fillRect(x + c - 1, y + r, 3, 1);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (rows[r][c] === '1') { g.fillStyle = on ? (r < 2 ? tc.hi : tc.col) : '#3e3e4c'; g.fillRect(x + c, y + r, 1, 1); }
  }

  // ---- provincie: juh (1–5) ľudia, sever (6–10) horda; neobránené južné sú napadnuté ----
  // vlastné územie rasy: na začiatku hráčovi patrí len provincia misie 1 (bráni ju), ostatné sú v moci roja
  const provState = i => { const num = missionAt(i); return num < st.unlocked || (num === 1 && curLand() === LANDS[0]) ? 'ours' : 'horde'; };
  // živá mapa: územie sa neprefarbuje celé – pozdĺž hraníc provincie je pás vo farbe rasy, ktorá ju drží
  // (blue = ľudia, red = orkovia; pri hranici sýty, o 3 body dnu sa stratí), pobrežie bez pásu
  const PROV_COL = { blue: [48, 104, 228], red: [255, 140, 42], purple: [214, 52, 46], undead: [53, 221, 218], desert: [255, 214, 80], elf: [70, 190, 80], nordic: [226, 240, 252] } /* purple = provincie v moci roja, od 2026-12-12 červené */, BAND_A = [0.9, 0.5, 0.2]; // ľudia tmavšou modrou
  const SWARM_BAND = 0.45; // pás roja na hraniciach je tlmený (menej výrazný ako farba hráča)
  const PROV_KEYS = ['blue', 'red', 'purple', 'undead', 'desert', 'elf', 'nordic'], ownKey = () => ({ orc: 'red', undead: 'undead', desert: 'desert', elf: 'elf', nordic: 'nordic' })[landRace()] || 'blue'; // pás pri hraniciach vo farbe rasy hráča (vlajky): ľudia modrá, orkovia oranžová, nemŕtvi tyrkysová, púštni zlatá
  // jemná mapa (island.provR): pásy po polovičných bodoch, plynulejší nábeh farby, každý pás orezaný na svoju provinciu
  const BAND_F = [0.92, 0.8, 0.62, 0.46, 0.32, 0.2, 0.1];
  function provLayersFine() {
    const R = island.bgR, FWd = MW * R, FHd = MH * R, P = island.provR, n = island.nodes.length, N = FWd * FHd;
    const dist = new Uint8Array(N).fill(255), q = [];
    for (let k = 0; k < N; k++) {
      const v = P[k]; if (v === 255) continue;
      const x = k % FWd, y = (k / FWd) | 0;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= FWd || ny >= FHd) return false; const o = P[ny * FWd + nx]; return o !== 255 && o !== v; })) { dist[k] = 0; q.push(k); }
    }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % FWd, y = (k / FWd) | 0, dv = dist[k] + 1;
      if (dv >= BAND_F.length) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, ni = ny * FWd + nx;
        if (nx < 0 || ny < 0 || nx >= FWd || ny >= FHd || P[ni] !== P[k] || dist[ni] <= dv) continue;
        dist[ni] = dv; q.push(ni);
      }
    }
    const L = Object.fromEntries(PROV_KEYS.map(k => [k, []]));
    for (let i = 0; i < n; i++) {
      let x0 = FWd, y0 = FHd, x1 = -1, y1 = -1;
      for (let k = 0; k < N; k++) if (P[k] === i && dist[k] < BAND_F.length) { const x = k % FWd, y = (k / FWd) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
      x0 -= x0 % R; y0 -= y0 % R; // začiatok na celom bode
      const w = x1 - x0 + 1 + R, h = y1 - y0 + 1 + R;
      for (const key of PROV_KEYS) {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'), id = x.createImageData(w, h), [r, gg, b] = PROV_COL[key];
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
          if (x0 + xx >= FWd || y0 + yy >= FHd) continue;
          const k = (y0 + yy) * FWd + x0 + xx; if (P[k] !== i || dist[k] >= BAND_F.length) continue;
          const o = (yy * w + xx) * 4; id.data[o] = r; id.data[o + 1] = gg; id.data[o + 2] = b; id.data[o + 3] = BAND_F[dist[k]] * 255 * (key === 'purple' ? SWARM_BAND : 1);
        }
        x.putImageData(id, 0, 0);
        L[key][i] = { c, x: x0 / R, y: y0 / R, w: w / R, h: h / R };
      }
    }
    return L;
  }
  function provLayers() { // pásy pri hraniciach jednotlivých provincií (počíta sa raz pre ostrov)
    if (island.layers) return island.layers;
    if (island.provR && island.bgR > 1) return (island.layers = provLayersFine());
    const mk = () => { const c = document.createElement('canvas'); c.width = MW; c.height = MH; return c; };
    const P = island.prov, n = island.nodes.length, N = MW * MH;
    // vzdialenosť od hranice s inou provinciou (len po súši, najviac 3 body)
    const dist = new Uint8Array(N).fill(255), q = [];
    for (let k = 0; k < N; k++) {
      const v = P[k]; if (v === 255) continue;
      const x = k % MW, y = (k / MW) | 0;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) return false; const o = P[ny * MW + nx]; return o !== 255 && o !== v; })) { dist[k] = 0; q.push(k); }
    }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % MW, y = (k / MW) | 0, dv = dist[k] + 1;
      if (dv >= BAND_A.length) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, ni = ny * MW + nx;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || P[ni] !== P[k] || dist[ni] <= dv) continue;
        dist[ni] = dv; q.push(ni);
      }
    }
    const L = Object.fromEntries(PROV_KEYS.map(k => [k, []]));
    for (let i = 0; i < n; i++) for (const key of PROV_KEYS) {
      const c = mk(), x = c.getContext('2d'), id = x.createImageData(MW, MH), [r, gg, b] = PROV_COL[key];
      for (let k = 0; k < N; k++) if (P[k] === i && dist[k] < BAND_A.length) { id.data[k * 4] = r; id.data[k * 4 + 1] = gg; id.data[k * 4 + 2] = b; id.data[k * 4 + 3] = BAND_A[dist[k]] * 255 * (key === 'purple' ? SWARM_BAND : 1); }
      x.putImageData(id, 0, 0); L[key][i] = c;
    }
    island.layers = L;
    return L;
  }
  // kto drží provinciu: ľudia (juh a dobyté) alebo horda; počas animácie dobytia ešte pôvodný vlastník
  const provOwner = i => {
    const pa = st.provAnim;
    if (pa && pa.i === i) return pa.from === 'horde' ? 1 : 0;
    return provState(i) === 'horde' ? 1 : 0;
  };
  // hranice: tenká tmavá čiara medzi provinciami – farebné pásy rás po jej stranách ich oddelia (front je modrá × oranžová)
  function borderLayer() {
    if (island.border && island.borderKey === 'lines') return island.border;
    if (island.provR && island.bgR > 1) { // jemná čiara hrubá pol bodu
      const R = island.bgR, FWd = MW * R, FHd = MH * R, P = island.provR, c = document.createElement('canvas'); c.width = FWd; c.height = FHd;
      const bx = c.getContext('2d'), bd = bx.createImageData(FWd, FHd);
      for (let y = 1; y < FHd - 1; y++) for (let x = 1; x < FWd - 1; x++) {
        const v = P[y * FWd + x]; if (v === 255) continue;
        const a = P[y * FWd + x + 1], b = P[(y + 1) * FWd + x];
        if (!((a !== 255 && a !== v) || (b !== 255 && b !== v))) continue;
        const k = (y * FWd + x) * 4; bd.data[k] = 24; bd.data[k + 1] = 18; bd.data[k + 2] = 12; bd.data[k + 3] = 175;
      }
      bx.putImageData(bd, 0, 0);
      island.border = c; island.borderKey = 'lines';
      return c;
    }
    const P = island.prov, c = island.border || document.createElement('canvas'); c.width = MW; c.height = MH;
    const bx = c.getContext('2d'), bd = bx.createImageData(MW, MH);
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const v = P[y * MW + x]; if (v === 255) continue;
      const nbs = [P[y * MW + x + 1], P[(y + 1) * MW + x]];
      if (!nbs.some(q => q !== 255 && q !== v)) continue;
      const k = (y * MW + x) * 4; bd.data[k] = 24; bd.data[k + 1] = 18; bd.data[k + 2] = 12; bd.data[k + 3] = 150;
    }
    bx.putImageData(bd, 0, 0);
    island.border = c; island.borderKey = 'lines';
    return c;
  }
  function drawProvince(i, state, time, ctx) {
    const L = provLayers(), c = ctx || g;
    // za orkov je územie hráča oranžové a ľudí modré; vlastná rasa v moci roja (domovský ostrov ľudí za ľudí) je fialová
    const own = L[ownKey()], foe = L.purple; // neoslobodené provincie drží roj
    const put = lay => { if (lay.c) c.drawImage(lay.c, lay.x, lay.y, lay.w, lay.h); else c.drawImage(lay, 0, 0); }; // jemné pásy sú orezané
    if (state === 'horde') { put(foe[i]); return; }
    put(own[i]);
    if (state === 'attacked') { c.globalAlpha = 0.35; put(foe[i]); c.globalAlpha = 1; } // napadnutá: cez vlastný pás presvitá farba útočníka
  }
  // aktuálna misia: okraje územia žiaria farbou hráča (ľudia modrou, orkovia oranžovou) – mäkká žiara dovnútra, svetlé jadro
  // na hranici a plynulé dýchanie celého okraja naraz; na živej aj námorníckej mape
  const BLINK_R = 14; // ako hlboko do regiónu žiara siaha (body)
  // dobytie na farebnej mape: z hradu sa po regióne rozleje vlna farby hráča (svetlé čelo, za ním farba, ktorá na konci vybledne)
  function waveData(i) {
    const B = island.wave || (island.wave = []);
    if (B[i]) return B[i];
    const F = fineProv(), P = F > 1 ? island.provR : island.prov, IW = (island.w || MW) * F, IH = MH * F, n = island.nodes[i], cx = n.x, cy = n.y - 4;
    let x0 = IW, y0 = IH, x1 = 0, y1 = 0;
    for (let k = 0; k < P.length; k++) if (P[k] === i) { const x = k % IW, y = (k / IW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    x0 -= x0 % F; y0 -= y0 % F;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, pts = [];
    let maxD = 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (P[y * IW + x] === i) {
      const px = (x + 0.5) / F - 0.5, py = (y + 0.5) / F - 0.5; // stred jemného pixelu v bodoch
      const d = Math.hypot(px - cx, (py - cy) * 1.1) + (fbm(px * 0.12, py * 0.12, 77) - 0.5) * 6; // mierne zvlnené čelo
      pts.push((y - y0) * w + x - x0, d); if (d > maxD) maxD = d;
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return (B[i] = { x0, y0, w, h, F, pts, maxD, c, ctx: c.getContext('2d'), id: c.getContext('2d').createImageData(w, h) });
  }
  function drawConquerWave() {
    const pa = st.provAnim;
    if (!pa || !island.nodes[pa.i]) return;
    const D = waveData(pa.i), d = D.id.data, [r, gg, b] = PROV_COL[ownKey()];
    const R = Math.min(1, pa.t / 0.7) * (D.maxD + 8), fade = pa.t < 0.7 ? 1 : 1 - (pa.t - 0.7) / 0.3; // vlna dobehne za 70 % času, potom farba vybledne
    d.fill(0);
    for (let n = 0; n < D.pts.length; n += 2) {
      const k = D.pts[n], dd = D.pts[n + 1];
      if (dd > R) continue;
      const front = Math.max(0, 1 - (R - dd) / 7); // svetlé čelo vlny
      const wht = front * 0.7, al = (0.42 + front * 0.5) * fade;
      d[k * 4] = r + (255 - r) * wht; d[k * 4 + 1] = gg + (255 - gg) * wht; d[k * 4 + 2] = b + (255 - b) * wht; d[k * 4 + 3] = al * 255;
    }
    D.ctx.putImageData(D.id, 0, 0);
    g.drawImage(D.c, D.x0 / D.F, D.y0 / D.F, D.w / D.F, D.h / D.F);
  }
  // jemný ostrov má provincie aj po polovičných bodoch (island.provR): žiara a vlna dobytia sa potom počítajú v nich
  const fineProv = () => (island.provR && island.bgR > 1 ? island.bgR : 1);
  function blinkData(i) {
    const B = island.blink || (island.blink = []);
    if (B[i]) return B[i];
    const F = fineProv(), P = F > 1 ? island.provR : island.prov, R = BLINK_R * F, IW = (island.w || MW) * F, IH = MH * F; // námornícke územia môžu byť širšie
    let x0 = IW, y0 = IH, x1 = 0, y1 = 0;
    for (let k = 0; k < P.length; k++) if (P[k] === i) { const x = k % IW, y = (k / IW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    x0 -= x0 % F; y0 -= y0 % F;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, dist = new Uint8Array(w * h).fill(255), q = [];
    const inP = (x, y) => x >= 0 && y >= 0 && x < IW && y < IH && P[y * IW + x] === i;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inP(x, y)) continue;
      if (!inP(x + 1, y) || !inP(x - 1, y) || !inP(x, y + 1) || !inP(x, y - 1)) { dist[(y - y0) * w + x - x0] = 0; q.push((y - y0) * w + x - x0); }
    }
    for (let hd = 0; hd < q.length; hd++) {
      const k = q[hd], x = k % w, y = (k / w) | 0, v = dist[k] + 1;
      if (v >= R) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || dist[nk] <= v || !inP(nx + x0, ny + y0)) continue;
        dist[nk] = v; q.push(nk);
      }
    }
    const pts = [];
    for (let k = 0; k < w * h; k++) if (dist[k] < R) pts.push(k, dist[k]);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return (B[i] = { x0, y0, w, h, F, pts, c, ctx: c.getContext('2d'), id: c.getContext('2d').createImageData(w, h) });
  }
  const provEase = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }; // plynulý nábeh aj dobeh prefarbenia
  function drawMissionBlink(time) {
    const pa = st.provAnim;
    if (pa || st.mapAnim) return; // nový región začne pulzovať až po prefarbení dobytého a vyšliapaní chodníka
    for (let i = 0; i < island.nodes.length; i++) {
      if (missionAt(i) !== st.unlocked || (pa && pa.i === i)) continue; // pulzuje aj misia 1, hoci jej provincia už je hráča
      const D = blinkData(i), d = D.id.data, [r, gg, b] = PROV_COL[ownKey()];
      const br = 0.5 - 0.5 * Math.cos(time * 1.7), breath = br * br * (3 - 2 * br); // plynulé dýchanie (ease in-out), celý okraj naraz
      d.fill(0);
      for (let n = 0; n < D.pts.length; n += 2) {
        const k = D.pts[n], dd = D.pts[n + 1] / D.F; // vzdialenosť od hranice v bodoch (na jemnej mape po pol bode)
        const glow = Math.pow(1 - dd / BLINK_R, 1.4) * (0.3 + 0.7 * breath);               // žiara dovnútra slabne s hĺbkou
        const core = dd < 1 ? 0.55 + 0.45 * breath : dd < 2 ? 0.3 + 0.45 * breath : dd < 3 ? 0.15 + 0.3 * breath : 0; // svetlé jadro na hranici
        const wht = core * 0.6;                                                          // biely nádych jadra
        const al = Math.min(1, glow + core * 0.5);
        d[k * 4] = r + (255 - r) * wht; d[k * 4 + 1] = gg + (255 - gg) * wht; d[k * 4 + 2] = b + (255 - b) * wht; d[k * 4 + 3] = al * 255;
      }
      D.ctx.putImageData(D.id, 0, 0);
      g.drawImage(D.c, D.x0 / D.F, D.y0 / D.F, D.w / D.F, D.h / D.F);
    }
  }
  // podklad mapy: ostrov, chodník a farby provincií, ktoré sa nehýbu, sa zložia raz do jedného obrázka
  // a prepočítajú sa, len keď sa zmení vlastník provincie alebo sa chodník vyšliapava; živé (pulzujúca, práve dobytá) sa kreslia každý snímok
  function mapBase(live) {
    const n = island.nodes.length, ma = st.mapAnim;
    const key = MW + 'x' + MH + ':' + st.unlocked + ':' + (ma ? ma.seg + '/' + Math.floor(Math.min(1, ma.t) * 400) : '-') + ':' + Array.from({ length: n }, (_, i) => live(i) ? 'L' : provState(i)).join(',');
    if (island.baseKey === key) return island.base;
    const R = island.bgR || 1, c = island.base || document.createElement('canvas'); c.width = MW * R; c.height = MH * R; // jemný ostrov: podklad v dvojnásobnom rozlíšení
    const bx = c.getContext('2d'); bx.setTransform(R, 0, 0, R, 0, 0); bx.imageSmoothingEnabled = false;
    bx.drawImage(island.bg, 0, 0, MW, MH);
    drawMapPath(bx); // chodník leží na zemi pod farbou provincií
    for (let i = 0; i < n; i++) if (!live(i)) drawProvince(i, provState(i), 0, bx);
    island.base = c; island.baseKey = key;
    return c;
  }
  function drawProvinces(time) {
    const n = island.nodes.length, pa = st.provAnim;
    const live = i => pa && pa.i === i;
    g.drawImage(mapBase(live), 0, 0, MW, MH);
    for (let i = 0; i < n; i++) {
      if (!live(i)) continue;
      if (pa && pa.i === i) { // práve dobytá: hranice sa plynule prefarbia na farbu hráča
        const e = provEase(pa.t);
        g.globalAlpha = 1 - e; drawProvince(i, pa.from, time);
        g.globalAlpha = e; drawProvince(i, 'ours', time);
        g.globalAlpha = 1;
      } else drawProvince(i, provState(i), time);
    }
    g.drawImage(borderLayer(), 0, 0, MW, MH);
    drawConquerWave();
    drawMissionBlink(time);
  }
  // kryštály roja roztrúsené po provinciách v jeho moci (namiesto starých ohňov); pri dobytí provincie zhasnú
  // kresba v jemných pixeloch (pol bodu): obrys, tmavá, sýta a svetlá červená ako kryštály na nakazených jednotkách
  const CRYS_ART = [
    ['.....K.....', '....KxK....', '....KxK....', '...KxXYK...', '.K.KxXYK...', 'KxKKxXYK.K.', 'KxXKxXYKKxK', 'KXYKxXYKKXK', 'KXYKXXYKKYK', '.KKKKKKKKK.'],
    ['..K..', '.KxK.', '.KxK.', 'KxXYK', 'KxXYK', 'KXYYK', '.KKK.'],
  ];
  const CRYS_COL = { K: '#1c140e', x: '#ffd0c8', X: '#f04848', Y: '#8a1a22' }; // červené ako kryštály na nakazených jednotkách
  const crysCv = (() => { const m = {}; return (k, flip) => m[k + flip] || (m[k + flip] = (() => {
    const rows = CRYS_ART[k], w = rows[0].length, c = document.createElement('canvas'); c.width = w; c.height = rows.length;
    const x = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, i) => { if (CRYS_COL[ch]) { x.fillStyle = CRYS_COL[ch]; x.fillRect(flip ? w - 1 - i : i, y, 1, 1); } }));
    return c;
  })()); })();
  // miesta kryštálov provincie (pár bodov okolo osady na súši, nie cez osadu a jej číslo), počítajú sa raz pre mapu
  function crysSpots(i) {
    const S0 = island.crys || (island.crys = []);
    if (S0[i]) return S0[i];
    const P = island.prov, pw = island.seaMap ? island.w : MW, ph = P.length / pw, n = island.nodes[i], pts = [];
    for (let k = 0; k < 80 && pts.length < 4; k++) {
      const a = hash2(i, k, 913) * 6.283, r = 11 + hash2(k, i, 917) * 20;
      const x = Math.round(n.x + Math.cos(a) * r), y = Math.round(n.y + Math.sin(a) * r * 0.8);
      if (x < 3 || y < 6 || x >= pw - 3 || y >= ph - 2 || P[y * pw + x] !== i || P[(y - 4) * pw + x] !== i) continue;
      if (Math.abs(x - n.x) < 12 && y > n.y - 22 && y < n.y + 12) continue; // nie cez osadu a číslo
      if (pts.some(p => Math.hypot(p.x - x, p.y - y) < 9)) continue;
      pts.push({ x, y, k: pts.length % 2, flip: hash2(k, 3, 919) < 0.5 ? 1 : 0, ph: hash2(k, i, 921) * 6.28 });
    }
    return (S0[i] = pts);
  }
  function drawWarFx(time) {
    const pa = st.provAnim;
    island.nodes.forEach((nd, i) => {
      const anim = pa && pa.i === i;
      if (!anim && provState(i) !== 'horde') return;
      const fade = anim ? (pa.from === 'horde' ? 1 - provEase(pa.t) : 0) : 1;
      if (fade <= 0) return;
      for (const p of crysSpots(i)) {
        const c = crysCv(p.k, p.flip), w = c.width / BR, h = c.height / BR, x = p.x - w / 2, y = p.y - h;
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + p.ph);
        g.globalAlpha = fade * 0.35; g.fillStyle = '#1c140e'; g.fillRect(x + 0.5, p.y - 0.5, w - 1, 1); // tieň na zemi
        g.globalAlpha = fade * (0.12 + 0.16 * pulse); g.fillStyle = '#f04848'; // červená žiara okolo
        g.fillRect(x - 1, y + 1, w + 2, h - 1); g.fillRect(x, y - 0.5, w, h + 1);
        g.globalAlpha = fade; g.drawImage(c, x, y, w, h);
        if (pulse > 0.93) { g.globalAlpha = fade * (pulse - 0.93) * 12; g.fillStyle = '#fff4fc'; g.fillRect(p.x - 0.5, y + 1, 0.5, 0.5); } // záblesk na hrane
      }
    });
    g.globalAlpha = 1;
  }
  // plameň po bodoch: zúžený nahor, jazyky sa vlnia, horúce biele jadro dole, tmavočervené okraje a špička
  const FLAME = ['#6a1408', '#b02810', '#d83818', '#f89838', '#f8d048', '#fff7c8'];
  function drawFlame(x, y, ph, time) {
    if (BR > 1) return drawFlameFine(x, y, ph, time);
    // žiara na zemi a ohorené miesto
    g.globalAlpha = 0.22 + 0.08 * Math.sin(time * 11 + ph);
    g.fillStyle = '#f89838';
    for (let dx = -3; dx <= 3; dx++) { const w = Math.round(Math.sqrt(9 - dx * dx) * 0.35); g.fillRect(x + dx, y - w, 1, w * 2 + 1); }
    g.globalAlpha = 1;
    g.fillStyle = '#2a1a10'; g.fillRect(x - 1, y + 1, 3, 1);
    const h = 5 + Math.round(Math.sin(time * 9 + ph) * 0.8 + Math.sin(time * 14.3 + ph * 2) * 0.6);
    for (let r = 0; r < h; r++) {
      const t = r / h;
      const half = 1.7 * Math.pow(1 - t, 0.75) + (r < 1 ? 0.3 : 0);
      const cx = x + Math.sin(time * 7 + ph + r * 0.55) * t * 1.2 + Math.sin(time * 3.1 + ph) * t * 0.4;
      for (let px = Math.floor(cx - half - 0.5); px <= Math.ceil(cx + half + 0.5); px++) {
        const d = Math.abs(px - cx) / (half + 0.35);
        if (d > 1) continue;
        const heat = (1 - t) * 0.95 + (1 - d) * 0.55 - 0.35 + Math.sin(time * 17 + px * 1.7 + r) * 0.06;
        const k = heat > 0.9 ? 5 : heat > 0.68 ? 4 : heat > 0.48 ? 3 : heat > 0.28 ? 2 : heat > 0.12 ? 1 : 0;
        g.fillStyle = FLAME[k]; g.fillRect(px, y - r, 1, 1);
      }
    }
    // odletujúce iskry a dym
    if (Math.random() < 0.05) part(x + (Math.random() - 0.5) * 3, y - h, (Math.random() - 0.5) * 6, -10 - Math.random() * 8, 0.6, Math.random() < 0.5 ? '#f8d048' : '#f89838', -4);
    if (Math.random() < 0.04) part(x, y - h - 1, (Math.random() - 0.5) * 4, -6 - Math.random() * 4, 1.8, Math.random() < 0.5 ? '#525262' : '#3e3e4c', -2);
  }

  // plameň v jemnej kresbe (pol bodu na pixel): mäkká žiara, uhlíky, tri jazyky, ktoré sa vlnia, biele jadro, iskry a dym
  function drawFlameFine(x, y, ph, time) {
    const u = 1 / BR, X = (x + 0.5) * BR, Y = (y + 1) * BR; // stred päty ohňa v jemných pixeloch
    const dot = (fx, fy, col) => { g.fillStyle = col; g.fillRect(fx * u, fy * u, u, u); };
    g.globalAlpha = 0.2 + 0.07 * Math.sin(time * 11 + ph); g.fillStyle = '#f89838'; // žiara na zemi
    for (let dy = -3; dy <= 2; dy++) for (let dx = -7; dx <= 7; dx++) if ((dx * dx) / 49 + (dy * dy) / 9 <= 1) g.fillRect((X + dx) * u, (Y + dy) * u, u, u);
    g.globalAlpha = 1;
    for (let dx = -3; dx <= 3; dx++) dot(X + dx, Y, Math.abs(dx) === 3 ? '#2a1a10' : '#3e2614'); // ohorené polená
    for (let dx = -2; dx <= 2; dx += 2) dot(X + dx, Y - 1, Math.sin(time * 8 + ph + dx) > 0 ? '#e85818' : '#8a2a10'); // uhlíky
    const heatAt = new Map();
    for (const [ox, hs, tp] of [[0, 1, 0], [-1.6, 0.72, 1.7], [1.7, 0.66, 3.1]]) { // jazyky plameňa
      const h = (10 + Math.sin(time * 9 + ph + tp) * 1.6 + Math.sin(time * 14.3 + ph * 2 + tp) * 1.1) * hs;
      for (let r = 0; r < h; r++) {
        const t = r / h, half = 2.6 * Math.pow(1 - t, 0.8) * (0.7 + hs * 0.3) + (r < 2 ? 0.4 : 0);
        const cx = X + ox + Math.sin(time * 7 + ph + tp + r * 0.35) * t * 2 + Math.sin(time * 3.1 + ph) * t * 0.8;
        for (let fx = Math.floor(cx - half - 0.5); fx <= Math.ceil(cx + half + 0.5); fx++) {
          const d = Math.abs(fx + 0.5 - cx) / (half + 0.4); if (d > 1) continue;
          const heat = ((1 - t) * 0.95 + (1 - d) * 0.55 - 0.35) * (0.75 + hs * 0.25) + Math.sin(time * 17 + fx * 1.7 + r) * 0.05;
          const key = fx * 4096 + (Y - 2 - r); if (!(heatAt.get(key) >= heat)) heatAt.set(key, heat);
        }
      }
    }
    for (const [key, heat] of heatAt) {
      const fx = Math.floor(key / 4096), fy = key - fx * 4096;
      dot(fx, fy, FLAME[heat > 0.9 ? 5 : heat > 0.68 ? 4 : heat > 0.48 ? 3 : heat > 0.28 ? 2 : heat > 0.12 ? 1 : 0]);
    }
    if (Math.random() < 0.07) part(x + (Math.random() - 0.5) * 3, y - 5, (Math.random() - 0.5) * 6, -10 - Math.random() * 8, 0.6, Math.random() < 0.5 ? '#f8d048' : '#f89838', -4);
    if (Math.random() < 0.04) part(x, y - 6, (Math.random() - 0.5) * 4, -6 - Math.random() * 4, 1.8, Math.random() < 0.5 ? '#525262' : '#3e3e4c', -2);
  }
  // chodník medzi hradmi: všetky úseky sú vyšliapané od začiatku (hlina 1–2 px, okraje s vychodenou trávou)
  // jemný chodník: vzdialenosť od stredovej čiary po polovičných bodoch – svetlá vyšliapaná hlina v strede, tmavší okraj,
  // kamienky a vychodená tráva po krajoch; šírka sa pozdĺž cesty mierne mení; nakreslí sa raz do vlastného obrázka
  function pathFine() {
    if (island.pathF) return island.pathF;
    const R = island.bgR, FWd = MW * R, FHd = MH * R, D = new Float32Array(FWd * FHd).fill(9);
    for (const pts of island.segs) for (let j = 0; j < pts.length; j++) {
      const a = pts[j], b = pts[Math.min(pts.length - 1, j + 1)];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * R * 2));
      for (let s2 = 0; s2 < steps; s2++) {
        const t = s2 / steps, cx = (a.x + (b.x - a.x) * t + 0.5) * R, cy = (a.y + (b.y - a.y) * t + 0.5) * R;
        for (let fy = Math.floor(cy - 4); fy <= cy + 4; fy++) for (let fx = Math.floor(cx - 4); fx <= cx + 4; fx++) {
          if (fx < 0 || fy < 0 || fx >= FWd || fy >= FHd) continue;
          const d = Math.hypot(fx + 0.5 - cx, fy + 0.5 - cy), k = fy * FWd + fx; if (d < D[k]) D[k] = d;
        }
      }
    }
    const c = document.createElement('canvas'); c.width = FWd; c.height = FHd;
    const x2 = c.getContext('2d'), id = x2.createImageData(FWd, FHd), dd = id.data;
    for (let k = 0; k < D.length; k++) {
      const d0 = D[k]; if (d0 >= 4) continue;
      const fx = k % FWd, fy = (k / FWd) | 0, h = hash2(fx, fy, 71), d = d0 - (fbm(fx * 0.08, fy * 0.08, 73) - 0.5) * 0.9;
      let col = null, al = 255;
      if (d < 1.4) col = pickRamp(RAMP.dirt, 0.66 + h * 0.16 - d * 0.04, fx, fy);              // vyšliapaný stred
      else if (d < 2.3) col = pickRamp(RAMP.dirt, 0.5 + h * 0.12, fx, fy);                  // okraj hliny
      else if (d < 2.9) { if (h < 0.55) col = pickRamp(RAMP.dirt, 0.34 + h * 0.1, fx, fy); else { col = [30, 40, 16]; al = 70; } } // tmavá hrana / vychodená tráva
      else if (d < 3.6 && h < 0.3) { col = [30, 40, 16]; al = 55; }
      if (col && d < 2.3 && h > 0.94) col = pickRamp(RAMP.dirt, 0.92, fx, fy);              // kamienok
      if (!col) continue;
      dd[k * 4] = col[0]; dd[k * 4 + 1] = col[1]; dd[k * 4 + 2] = col[2]; dd[k * 4 + 3] = al;
    }
    x2.putImageData(id, 0, 0);
    return (island.pathF = c);
  }
  function drawMapPath(c) {
    if ((island.bgR || 1) > 1) { c.drawImage(pathFine(), 0, 0, MW, MH); return; }
    const px = (x, y, col) => { c.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')'; c.fillRect(x, y, 1, 1); };
    island.segs.forEach(pts => {
      let lx = null, ly = null;
      for (let j = 0; j < pts.length; j++) {
        const x = Math.round(pts[j].x), y = Math.round(pts[j].y);
        if (x === lx && y === ly) continue;
        lx = x; ly = y;
        const h = hash2(x, y, 71);
        // smer chodníka: druhý pás hliny leží bokom (vodorovný chodník je široký nadol, zvislý doprava)
        const q = pts[Math.min(pts.length - 1, j + 2)], vert = Math.abs(q.x - pts[j].x) < Math.abs(q.y - pts[j].y);
        const sx = vert ? 1 : 0, sy = vert ? 0 : 1;
        px(x, y, pickRamp(RAMP.dirt, 0.62 + h * 0.18, x, y));                                   // svetlá vyšliapaná hlina
        if (h > 0.2) px(x + sx, y + sy, pickRamp(RAMP.dirt, 0.48 + h * 0.15, x + sx, y + sy)); // druhý pás, tmavší okraj
        if (h > 0.86) px(x - sx, y - sy, pickRamp(RAMP.dirt, 0.5, x - sx, y - sy));             // miestami ešte širší
        else if (h < 0.12) px(x - sx, y - sy, pickRamp(RAMP.grass, 0.82, x - sx, y - sy));     // vychodená tráva pri kraji
      }
    });
  }
  // ---- papierová námornícka mapa: ten istý ostrov ako starý pergamen, regióny vyfarbené podľa rasy, ktorá ich drží
  // (ľudia bledomodrí, orkovia oranžoví); nehýbe sa – bez vĺn, lodí a ohňov. Hráč ju prepína ikonkou vľavo dole ----
  let mapStyle = 'live'; // každá nová aj načítaná hra začína živou mapou; námornícka platí len do ďalšieho načítania
  // rasa, ktorá provinciu drží (nie strana hráča): za orkov je „horda“ protivník, teda ľudia
  const provRace = i => provOwner(i) === 1 ? (swarmHeld(missionAt(i)) ? 'swarm' : curLand().race === 'orc' ? 'orc' : curLand().race === 'undead' ? 'undead' : curLand().race === 'desert' ? 'desert' : curLand().race === 'elf' ? 'elf' : curLand().race === 'nordic' ? 'nordic' : 'human') : myRace();
  // tóny papierovej mapy (od tieňa k svetlu) – všetko sa kreslí po bodoch a ditheruje (Bayer 4×4) do týchto rámp
  const PR = Object.fromEntries(Object.entries({
    paper:  ['#4a3420', '#664a2c', '#84653c', '#a2804e', '#bc9a62', '#d0b276', '#dfc68c', '#ead6a2', '#f3e4b8'],
    sea:    ['#463a28', '#5e4e36', '#7a6646', '#947e58', '#aa946a', '#bea87c', '#ccb88c', '#d8c69c', '#e2d2aa'],
    human:  ['#1c2850', '#26366c', '#30448a', '#3c56a6', '#4c6abc', '#6282cc', '#7e9cda', '#9ab4e4', '#b4c8ec'],
    orc:    ['#5e3618', '#7e4a22', '#9c622e', '#b87a3c', '#cc9250', '#daa868', '#e6be86', '#eecea2', '#f4dcb8'],
    swarm:  ['#360e10', '#4c1a1a', '#5e2422', '#76302c', '#8e403a', '#a6584e', '#bc7668', '#d09888', '#e0baae'], // provincie v moci roja (ako v paper.js)
    seaT:   ['#2e3e3a', '#3e5450', '#526c66', '#68847a', '#7e988c', '#94aa9c', '#a8baa8', '#bac8b2', '#cad4bc'], // modrozelený pás pri brehu
  }).map(([k, v]) => [k, v.map(hexRGB)]));
  const INK = hexRGB('#2a1c10'), INK2 = hexRGB('#5a4028'), INKR = hexRGB('#8a2614'), INKR2 = hexRGB('#b44a2a'), SNOWP = hexRGB('#fbf4dc'), OLIVE = hexRGB('#5c6438');
  // perom kreslené značky: K = tuš, k = šrafa (tuš len na párnych stĺpcoch), L = svetlá strana, S = sneh, g = olivová koruna stromu
  const P_MOUNT = [
    '.....K.....',
    '....KLK....',
    '...KLLkK...',
    '..KLLLkkK..',
    '.KLLLLkkkK.',
    'KLLLLLkkkkK',
  ];
  const P_MOUNT_S = [ // zasnežený štít
    '.....K.....',
    '....KSK....',
    '...KSSkK...',
    '..KLSLkkK..',
    '.KLLLLkkkK.',
    'KLLLLLkkkkK',
  ];
  const P_HILL = [
    '..KKK..',
    '.KLLkK.',
    'KLLLkkK',
  ];
  const P_TREE = [
    '.K.',
    'KgK',
    'KgK',
    '.K.',
  ];
  // farba z rampy plynulo (bez ditheringu) – pre akvarel regiónov
  const rampAt = (ramp, v) => { const f = v * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(f)), t = f - i; return [0, 1, 2].map(c => ramp[i][c] + (ramp[i + 1][c] - ramp[i][c]) * t); };
  // ovr = provincia, ktorá je už dobytá (stav po animácii dobytia) – kreslí sa do zvláštneho obrázka
  function paperBase(ovr) {
    const n = island.nodes.length, races = [], hit = [], slot = ovr == null ? 'paper' : 'paperNext';
    const pa = st.provAnim; // počas prefarbenia ukazuje starý obrázok dobytý región ešte v pôvodnom stave (napadnutý či hordy)
    for (let i = 0; i < n; i++) { races[i] = i === ovr ? myRace() : provRace(i); hit[i] = i !== ovr && (pa && pa.i === i ? pa.from === 'attacked' : provState(i) === 'attacked'); }
    const key = W + ':' + mapOX() + ':' + MW + 'x' + MH + ':' + st.unlocked + ':' + races.map((r, i) => r[0] + (hit[i] ? '!' : '')).join('');
    if (island[slot + 'Key'] === key && island[slot]) return island[slot];
    // jemná grafika: R pixelov na bod (provincie po polovičných bodoch z island.provR), PW × PH = rozmer obrázka
    const R = island.provR && island.bgR > 1 ? island.bgR : 1, PW = MW * R, PH = MH * R, N = PW * PH;
    const P = R > 1 ? island.provR : island.prov, T0 = island.terr || new Uint8Array(MW * MH).fill(2);
    const Tr = R === 1 ? T0 : new Uint8Array(N); // terén z hrubých bodov
    if (R > 1) for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) Tr[y * PW + x] = T0[((y / R) | 0) * MW + ((x / R) | 0)];
    const c = island[slot] || document.createElement('canvas'); c.width = PW; c.height = PH; c.fine = R;
    const x2 = c.getContext('2d'), id = x2.createImageData(PW, PH), d = id.data;
    const sea = i => P[i] === 255;
    // vzdialenostné polia (BFS): more od brehu, súš od brehu, súš od hranice regiónu (aj breh je hranica)
    const bfs = (seed, ok, max) => {
      const dist = new Uint8Array(N).fill(255), q = [];
      for (let i = 0; i < N; i++) if (seed(i)) { dist[i] = 0; q.push(i); }
      for (let h = 0; h < q.length; h++) {
        const i = q[h], x = i % PW, y = (i / PW) | 0, v = dist[i] + 1;
        if (v > max) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, ni = ny * PW + nx;
          if (nx < 0 || ny < 0 || nx >= PW || ny >= PH || dist[ni] <= v || !ok(ni)) continue;
          dist[ni] = v; q.push(ni);
        }
      }
      return dist;
    };
    const nbDiff = (i, f) => { const x = i % PW, y = (i / PW) | 0; return (x > 0 && f(i - 1)) || (x < PW - 1 && f(i + 1)) || (y > 0 && f(i - PW)) || (y < PH - 1 && f(i + PW)); };
    const sd = bfs(i => !sea(i), sea, 24);
    const bd = bfs(i => !sea(i) && nbDiff(i, j => P[j] !== P[i]), i => !sea(i), 14);
    const pd = bfs(i => !sea(i) && nbDiff(i, j => !sea(j) && P[j] !== P[i]), i => !sea(i), 4); // len hranice medzi provinciami (pásy rás)
    // miesta bez kreslených značiek: okolo hradov a pozdĺž chodníka
    const keep = new Uint8Array(N);
    const stampK = (px, py, r) => { for (let y = Math.max(0, py - r | 0); y <= Math.min(PH - 1, py + r); y++) for (let x = Math.max(0, px - r | 0); x <= Math.min(PW - 1, px + r); x++) if (Math.hypot(x - px, y - py) <= r) keep[y * PW + x] = 1; };
    island.nodes.forEach(nd => stampK(nd.x * R, (nd.y - 4) * R, 14 * R));
    island.segs.forEach(pts => { for (let k = 0; k < pts.length; k += 2) stampK(pts[k].x * R, pts[k].y * R, 3 * R); });
    // UI: domček vľavo hore, truhlica vpravo hore, ikonky vľavo dole a karty dole – tam sa ružica ani lode nedávajú
    const yb = paperYB(), oxs = mapOX(); // spodok viditeľnej mapy a posun ostrova na obrazovke (okraje papiera sú okraje obrazovky)
    const uiBand = (x, y) => { x /= R; y /= R; return (x < 40 && y < 36) || (x > MW - 50 && y < 30) || (x < 42 && y > yb - 40) || y > yb - 3; };

    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const i = y * PW + x, k = i * 4;
      let v = R > 1 ? paperV(x / R, y / R, x / R + oxs, yb) : paperV(x, y, x + oxs, yb); // pergamen v bodoch hry (rovnaké škvrny a prehyby)
      let ramp = PR.paper, col = null;
      if (sea(i)) {
        ramp = PR.sea;
        const s = sd[i];
        if (s <= 9 && BAYER4[(y & 3) * 4 + (x & 3)] < 1 - s / 10 + (fbm(x * 0.06, y * 0.06, 129) - 0.5) * 0.3) ramp = PR.seaT; // akvarel pri brehu
        v += 0.04 + Math.min(1, s / 24) * 0.06; // more pri brehu tmavšie (tieň pobrežia), ďalej svetlejšie
        if (s === 1) v -= 0.22;
        else if (s === 2) v -= 0.12;
        if (s === 4 || (s === 7 && (x + y) % 2 === 0) || (s === 11 && (x + y) % 3 === 0) || (s === 16 && (x + 2 * y) % 5 === 0)) col = INK2; // vlnovky pobrežia
        else if (s > 18 && y % 9 === 0 && (x + ((y / 9) | 0) * 11) % 17 < 4) col = INK2;                                                   // šrafy vĺn na šírom mori
      } else {
        const pv = P[i], race = races[pv], b = bd[i], t = Tr[i];
        if (t === 1) v -= 0.08;                              // pláž
        if (t === 4) v -= 0.04; else if (t === 5) v += 0.06; // hory a sneh v podklade
        if (sd[i] === 0 && nbDiff(i, sea)) col = INK;        // pobrežie perom
        // akvarel: farba rasy sa od hraníc nerovnomerne vytráca do papiera – plynulo, bez šrafovania
        const vv = Math.max(0, Math.min(1, v + 0.05));
        if (!col) {
          let wash = Math.max(0, Math.min(1, 0.95 - Math.min(b, 16) / 16 * 0.55 + (fbm(x * 0.07, y * 0.07, 131) - 0.5) * 0.45));
          wash = hit[pv] ? wash * 0.45 : Math.min(1, wash * 1.1 + 0.3); // oslobodené a držané regióny sýtejšie, okupované (napadnuté) bledšie
          const a = rampAt(PR.paper, vv), r = rampAt(PR[race], vv);
          col = [0, 1, 2].map(ch => a[ch] + (r[ch] - a[ch]) * wash);
          if (!hit[pv]) { const gy = (col[0] + col[1] + col[2]) / 3; col = col.map(c => Math.max(0, Math.min(255, gy + (c - gy) * 1.4))); } // držané regióny ešte sýtejšie
          // hranice ako na živej mape: pás vo farbe rasy, ktorá provinciu drží (napadnutá: farba útočníka), v strede tenká tmavá čiara
          const pb = pd[i];
          if (pb < BAND_A.length) { const bc = PROV_COL[hit[pv] ? (race === 'orc' ? 'blue' : 'red') : ({ orc: 'red', undead: 'undead', desert: 'desert', elf: 'elf', nordic: 'nordic' })[race] || 'blue'], al = BAND_A[pb]; col = [0, 1, 2].map(ch => col[ch] + (bc[ch] - col[ch]) * al); }
          const x1 = x < PW - 1 ? P[i + 1] : 255, y1 = y < PH - 1 ? P[i + PW] : 255;
          if ((x1 !== 255 && x1 !== pv) || (y1 !== 255 && y1 !== pv)) col = col.map((c, ch) => c + ([24, 18, 12][ch] - c) * 0.59);
        }
      }
      if (!col) col = pickRamp(ramp, Math.max(0, Math.min(1, v)), x, y);
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    // ---- kreslené značky (rovno do toho istého rastra) ----
    const put = (x, y, col) => { if (x < 0 || y < 0 || x >= PW || y >= PH) return; const k = (y * PW + x) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; };
    const lit = (x, y, f) => { const k = (y * PW + x) * 4; return [Math.min(255, d[k] * f), Math.min(255, d[k + 1] * f), Math.min(255, d[k + 2] * f)]; };
    const stamp = (glyph, gx, gy) => glyph.forEach((row, j) => { for (let q = 0; q < row.length; q++) {
      const ch = row[q], x = gx + q, y = gy + j;
      if (ch === '.' || x < 0 || y < 0 || x >= PW || y >= PH) continue;
      if (ch === 'K') put(x, y, INK);
      else if (ch === 'k') put(x, y, (x & 1) ? INK2 : lit(x, y, 0.82));
      else if (ch === 'L') put(x, y, lit(x, y, 1.12));
      else if (ch === 'S') put(x, y, SNOWP);
      else if (ch === 'g') put(x, y, OLIVE);
    } });
    const fits = (glyph, gx, gy, okT) => { // značka celá na súši daného terénu a mimo hradov a chodníka
      for (let j = 0; j < glyph.length; j++) for (let q = 0; q < glyph[0].length; q++) {
        const x = gx + q, y = gy + j; if (x < 1 || y < 1 || x >= PW - 1 || y >= PH - 1) return false;
        const i = y * PW + x; if (sea(i) || keep[i] || bd[i] <= 1 || !okT(Tr[i])) return false;
      }
      return true;
    };
    const used = new Uint8Array(N), free = (gx, gy, w, h) => { for (let y = gy - 1; y <= gy + h; y++) for (let x = gx - 1; x <= gx + w; x++) if (x >= 0 && y >= 0 && x < PW && y < PH && used[y * PW + x]) return false; return true; };
    const mark = (gx, gy, w, h) => { for (let y = gy; y < gy + h; y++) for (let x = gx; x < gx + w; x++) if (x >= 0 && y >= 0 && x < PW && y < PH) used[y * PW + x] = 1; };
    // pohoria zhora nadol (nižšie prekryjú vyššie), potom pahorky a lesy
    for (let y = 2; y < PH - 8; y += 3) for (let x = 1 + ((y / 3 | 0) % 3) * 3; x < PW - 12; x += 6) {
      const jx = x + Math.floor(hash2(x, y, 111) * 3) - 1, jy = y + Math.floor(hash2(y, x, 113) * 2);
      const snow = Tr[(jy + 1) * PW + jx + 5] === 5, g0 = snow ? P_MOUNT_S : P_MOUNT;
      const base = [1, 5, 9].filter(q => { const t = Tr[(jy + 5) * PW + jx + q]; return t === 4 || t === 5; }).length;
      if (base >= 2 && fits(g0, jx, jy, t => t >= 2) && free(jx, jy, 11, 6)) { stamp(g0, jx, jy); mark(jx, jy, 11, 5); } // štíty sa môžu prekrývať ako reťaz
    }
    for (let y = 2; y < PH - 4; y += 5) for (let x = 2 + ((y / 5 | 0) & 1) * 4; x < PW - 8; x += 9) {
      const jx = x + Math.floor(hash2(x, y, 115) * 4), jy = y + Math.floor(hash2(y, x, 117) * 3);
      if (hash2(jx, jy, 119) < 0.75 && fits(P_HILL, jx, jy, t => t === 2 || t === 4) && free(jx, jy, 7, 3) && Tr[jy * PW + jx + 3] !== 3) {
        if (Tr[(jy + 2) * PW + jx + 3] === 4 || hash2(jx, jy, 121) < 0.12) { stamp(P_HILL, jx, jy); mark(jx, jy, 7, 3); }
      }
    }
    for (let y = 1; y < PH - 4; y += 3) for (let x = 1 + ((y / 3 | 0) % 2) * 2; x < PW - 3; x += 4) {
      const jx = x + Math.floor(hash2(x, y, 123) * 2), jy = y;
      if (fits(P_TREE, jx, jy, t => t === 3) && free(jx, jy, 3, 4) && hash2(jx, jy, 125) > 0.2) { stamp(P_TREE, jx, jy); mark(jx, jy, 3, 3); }
    }
    // cesta medzi hradmi: celá nakreslená červenou čiarou
    island.segs.forEach(pts => {
      let last = null, m = 0;
      for (let q = 0; q < pts.length; q++) for (let t = q ? 1 / R : 0; t <= 1; t += 1 / R) { // medzi bodmi cesty aj jemné medzikroky
        const a = pts[q ? q - 1 : 0], b = pts[q], x = Math.round((a.x + (b.x - a.x) * t) * R), y = Math.round((a.y + (b.y - a.y) * t) * R);
        if (last && last[0] === x && last[1] === y) continue;
        last = [x, y];
        if (m++ % (5 * R) < 3 * R) put(x, y, INKR);
      }
    });
    // veterná ružica s kurzovými čiarami na voľnom mori (najďalej od UI a ostrova)
    const seaBox = (cx, cy, r) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { if (x < 0 || y < 0 || x >= PW || y >= PH) return false; const i = y * PW + x; if (!sea(i) || sd[i] < 3 || uiBand(x, y)) return false; } return true; };
    let rose = null; // veterná ružica hore vľavo pod domčekom (kompas z obrázka dokreslí present v plnom rozlíšení), inak najbližšie voľné more
    for (let r = 0; r < 160 * R && !rose; r += 2 * R) for (let a = 0; a < 16 && !rose; a++) { const x = Math.round(22 * R + Math.cos(a / 16 * 6.283) * r), y = Math.round(46 * R + Math.sin(a / 16 * 6.283) * r); if (seaBox(x, y, 11 * R)) rose = [x, y]; }
    island.paperRose = rose && [rose[0] / R, rose[1] / R]; // v bodoch hry
    if (rose) {
      const [cx, cy] = rose;
      for (let a = 0; a < 16; a++) { // kurzové čiary (portolán): z ružice cez more, bodkované
        const an = a * Math.PI / 8, dx = Math.cos(an), dy = Math.sin(an);
        for (let r = 16 * R; r < 400 * R; r += 2) {
          const x = Math.round(cx + dx * r), y = Math.round(cy + dy * r);
          if (x < 0 || y < 0 || x >= PW || y >= PH) break;
          const i = y * PW + x; if (sea(i) && sd[i] > 3 && (r % 6 !== 0)) put(x, y, lit(x, y, a % 2 ? 0.9 : 0.84));
        }
      }
    }
    x2.putImageData(id, 0, 0);
    island[slot] = c; island[slot + 'Key'] = key;
    return c;
  }
  // jas pergamenu v bode (x, y) ostrova; X = stĺpec na obrazovke – opálené okraje a tieň k okrajom sú na okrajoch obrazovky,
  // takže papier prechádza cez celú šírku bez pásov
  const paperYB = () => Math.max(MH * 0.6, Math.min(MH, Math.round(mapViewBottom()))); // spodok viditeľnej mapy (pri posunutí nadol)
  function paperV(x, y, X, yb) {
    let v = 0.7 + (fbm(x * 0.03, y * 0.03, 101) - 0.5) * 0.22 + (fbm(x * 0.15, y * 0.15, 103) - 0.5) * 0.08 + (hash2(x, y, 105) - 0.5) * 0.05;
    const stain = fbm(x * 0.018, y * 0.022, 107);
    if (stain > 0.64) v -= (stain - 0.64) * 0.9;
    if (Math.abs(stain - 0.64) < 0.006) v -= 0.1; // okraj škvrny
    const fx = MW >> 1, fy1 = Math.round(MH / 3), fy2 = Math.round(MH * 2 / 3);
    if (x === fx || y === fy1 || y === fy2) v -= 0.07; else if (x === fx + 1 || y === fy1 + 1 || y === fy2 + 1) v += 0.05; // prehyby
    const e = Math.min(X, y, W - 1 - X, yb - 1 - y) + (fbm(x * 0.08, y * 0.08, 109) - 0.5) * 12; // opálené okraje
    if (e < 22) v -= Math.pow((22 - e) / 22, 2.2) * 0.75;
    const vx = (X - W / 2) / (W / 2), vy = (y - yb / 2) / (yb / 2);
    return v - Math.pow(Math.min(1, vx * vx * 0.7 + vy * vy * 0.9), 2) * 0.16; // tieň k okrajom (vinetácia)
  }
  // pergamen s morom vedľa ostrova (širší displej) – rovnaký papier a šrafy vĺn ako na šírom mori mapy
  function paperSurround(ox, hgt) {
    const key = W + 'x' + hgt + ':' + ox + ':' + Math.round(mapViewBottom());
    if (island.paperSurKey === key) return island.paperSur;
    const c = island.paperSur || document.createElement('canvas'); c.width = W; c.height = hgt;
    const x2 = c.getContext('2d'), id = x2.createImageData(W, hgt), d = id.data, yb = paperYB();
    for (let y = 0; y < hgt; y++) for (let X = 0; X < W; X++) {
      const x = X - ox; if (x >= 0 && x < MW && y < MH) continue; // tu leží papier ostrova
      const col = y % 9 === 0 && (x + ((y / 9) | 0) * 11 + 1700) % 17 < 4 ? hexRGB('#5a4028') : pickRamp(PR.sea, Math.max(0, Math.min(1, paperV(x, y, X, yb) + 0.1)), x & 255, y);
      const k = (y * W + X) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    x2.putImageData(id, 0, 0);
    island.paperSur = c; island.paperSurKey = key;
    return c;
  }
  function renderPaperMap(time) {
    const pb = paperBase(), pf = pb.fine || 1; g.drawImage(pb, 0, 0, pb.width / pf, pb.height / pf); // jemná papierová mapa má R-násobné rozlíšenie
    if (island.paperRose) mapRose = { x: mapOX() + island.paperRose[0], y: island.paperRose[1] };
    const pa = st.provAnim;
    if (pa) { g.globalAlpha = provEase(pa.t); g.drawImage(paperBase(pa.i), 0, 0, pb.width / pf, pb.height / pf); g.globalAlpha = 1; } // dobytý región sa plynule zafarbí farbou hráča
    drawMissionBlink(time);
    island.nodes.forEach((n, i) => drawMapNode(i, n, time));
    for (const q of st.parts) {
      g.globalAlpha = Math.min(1, q.life / q.max * 2);
      g.fillStyle = q.col; g.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
  // more okolo plátna ostrova (na širších či vyšších displejoch) – rovnaký vzorec ako more na okraji ostrova, bez švu
  function mapSurround(ox, hgt) {
    const key = W + 'x' + hgt + ':' + ox;
    if (island.surKey === key) return island.sur;
    const c = island.sur || document.createElement('canvas'); c.width = W; c.height = hgt;
    const x2 = c.getContext('2d'), id = x2.createImageData(W, hgt), d = id.data;
    for (let y = 0; y < hgt; y++) for (let x = 0; x < W; x++) {
      const lx = x - ox; if (lx >= 0 && lx < MW && y < MH) continue; // tu leží ostrov
      const col = island.seaAround(lx, y), k = (y * W + x) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
    }
    x2.putImageData(id, 0, 0);
    island.sur = c; island.surKey = key;
    return c;
  }
  function renderMap(time) {
    worldLbls = null; mapRose = null;
    if (st.world) { if (bufH() < WORLD_H + 8) sizeBuf(W, WORLD_H + 8); renderWorld(time); return; } // + 8: okraj pod mapou sveta (mapCamMax), inak tam ostane čierny pás
    if (bufH() < MH) sizeBuf(W, MH); // plátno aspoň na výšku mapy – pri posunutí nadol by inak dole ostal čierny pás
    if (island.seaMap) { renderPaperLand(time); return; } // územia mimo domovského ostrova: námornícka mapa
    const ox = mapOX(), hgt = Math.max(MH, bufH());
    if (mapStyle === 'paper') g.drawImage(paperSurround(ox, hgt), 0, 0); // pergamen pokračuje aj vedľa ostrova
    else g.drawImage(mapSurround(ox, hgt), 0, 0);
    g.save(); g.translate(ox, 0);
    drawMapScene(time);
    g.restore();
  }
  function drawMapScene(time) {
    if (mapStyle === 'paper') { renderPaperMap(time); return; }
    drawProvinces(time); // ostrov s provinciami (podklad je v drawProvinces)
    // príboj
    g.fillStyle = 'rgba(240,250,255,0.85)';
    for (const f of island.foam) if (Math.sin(time * 1.8 + f.ph) > 0.55) g.fillRect(f.x, f.y, 1, 1);
    // hrebene vĺn na otvorenom mori: krátke svetlé čiarky, pomaly plávajú a objavujú sa/miznú
    for (const w of island.waves) {
      const a = Math.sin(time * 0.9 + w.ph);
      if (a < 0.2) continue;
      const x = Math.round(w.x + Math.sin(time * 0.35 + w.ph) * 2);
      g.globalAlpha = Math.min(1, (a - 0.2) * 1.6);
      g.fillStyle = '#8ad0e8'; g.fillRect(x, w.y, w.len, 1);
      g.fillStyle = '#e8f8ff'; g.fillRect(x + 1, w.y, Math.max(1, w.len - 2), 1);
      g.fillStyle = '#163a7a'; g.fillRect(x, w.y + 1, w.len, 1);
      g.globalAlpha = 1;
    }
    drawWarFx(time);
    island.nodes.forEach((n, i) => drawMapNode(i, n, time));
    for (const q of st.parts) {
      g.globalAlpha = Math.min(1, q.life / q.max * 2);
      g.fillStyle = q.col; g.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
    }
    g.globalAlpha = 1;
  }

  // ---- mapa sveta: námornícka mapa so všetkými územiami (paper.js) – dobyté provincie vo farbe hráča, ostatné vo farbe rasy,
  // ktorá ich drží, plavebné trasy a kompas; po dobytí územia sa ukáže nové územie (st.sail). Je to režim mapy (st.world) ----
  const landsSeen = () => loadJSON(sk('lands'), [LANDS[0].id]);
  const markLandSeen = id => { const a = landsSeen(); if (!a.includes(id)) { a.push(id); saveJSON(sk('lands'), a); } };
  const worldPct = () => Math.round(Math.min(st.unlocked - 1, MAX_MISSION) / MAX_MISSION * 100);
  const landReached = l => st.unlocked >= l.first && landsSeen().includes(l.id);
  const myRace = landRace;
  // papier okolo mapy: mapy sa kreslia s pásom mora navyše, aby papier pokračoval aj na širšom displeji a pri posune
  const PPX = 48, PPY = 40;
  let worldGeom = null;
  // domovský ostrov na mape sveta: jeho skutočná mapa (tvar aj provincie) zmenšená na miesto pôvodného obrysu
  function homeMask(L) {
    const isl = landIsland('home'), P = isl.prov, h = P.length / MW, b = L.shape.poly;
    const cx = (Math.min(...b.map(p => p[0])) + Math.max(...b.map(p => p[0]))) / 2, cy = (Math.min(...b.map(p => p[1])) + Math.max(...b.map(p => p[1]))) / 2;
    const sc = 80 / (isl.landBot - isl.landTop);
    return { data: P, w: MW, h, sc, ox: cx - MW / 2 * sc, oy: cy - (isl.landTop + isl.landBot) / 2 * sc };
  }
  function worldG() {
    if (worldGeom) return worldGeom;
    const spec = worldSpec(), L0 = spec.lands[0];
    spec.lands[0] = Object.assign({}, L0, { shape: { mask: homeMask(L0) }, maskZone: () => 0 }); // celý ostrov ľudí
    return (worldGeom = PAPER.build(Object.assign(spec, { W: WORLD_W + 2 * PPX, H: WORLD_H + 2 * PPY, view: { s: 1, cx: WORLD_W / 2, cy: WORLD_H / 2 } })));
  }
  // poradie misií: skupiny (súš, pásmo krajiny) za sebou, v každej od hradu najbližšieho predošlému (prvý celkovo najnižší)
  function snakeOrder(items, groups, key) {
    const out = [];
    for (const gr of groups) {
      const left = items.filter(p => gr.some(([li, zi]) => key(p, li, zi)));
      let cur = out.length ? out[out.length - 1] : null;
      while (left.length) {
        const c0 = cur, nx = c0 ? left.reduce((a, p) => Math.hypot(p.x - c0.x, p.y - c0.y) < Math.hypot(a.x - c0.x, a.y - c0.y) ? p : a) : left.reduce((a, p) => p.y > a.y ? p : a);
        left.splice(left.indexOf(nx), 1); out.push(nx); cur = nx;
      }
    }
    return out;
  }
  // misia každej provincie mapy sveta (domovský ostrov: zdola nahor, za orkov naopak)
  let worldMis = null;
  function worldMissions() {
    const key = st.race;
    if (worldMis && worldMis.key === key) return worldMis.m;
    const G0 = worldG(), m = new Array(G0.provs.length).fill(0), idx = G0.provs.map((p, i) => Object.assign({ i }, p));
    for (const l of LANDS) {
      const groups = l.groups || [l.wl.map(li => [li, 0]).concat(l.wl.map(li => [li, 1]))];
      if (l.home) { idx.filter(p => p.land === l.wl[0]).forEach(p => { m[p.i] = l.first + p.maskId; }); continue; } // provincia = uzol mapy ostrova
      snakeOrder(idx, groups, (p, li, zi) => p.land === li && p.zone === zi).forEach((p, k) => { m[p.i] = l.first + k; });
    }
    worldMis = { key, m };
    return m;
  }
  // šírenie roja po svete: na každom území (okrem vlastného) poradie provincií, v ktorom ich roj obsadzuje – od hlavného mesta
  // cez susedné provincie (ďalší ostrovček územia až keď nie je sused), vždy najbližšia k hlavnému mestu; čísla misií
  let swarmOrd = null;
  function swarmOrder() {
    if (swarmOrd && swarmOrd.key === st.race) return swarmOrd.m;
    const G0 = worldG(), mis = worldMissions(), P = G0.prov, WG = G0.W, n = G0.provs.length, adj = Array.from({ length: n }, () => new Set());
    for (let y = 0; y < G0.H - 1; y++) for (let x = 0; x < WG - 1; x++) {
      const a = P[y * WG + x]; if (a < 0) continue;
      for (const b of [P[y * WG + x + 1], P[(y + 1) * WG + x]]) if (b >= 0 && b !== a) { adj[a].add(b); adj[b].add(a); }
    }
    const m = {};
    for (const l of LANDS) {
      const ids = G0.provs.map((p, i) => i).filter(i => mis[i] >= l.first && mis[i] <= landLast(l));
      if (!ids.length) { m[l.id] = []; continue; }
      const c = CAPITALS[l.race], capNum = c && c[0] === l.id ? l.first + c[1] - 1 : landLast(l);
      const s0 = ids.find(i => mis[i] === capNum) ?? ids[0], P0 = G0.provs[s0], out = [s0], got = new Set(out);
      const dist = i => Math.hypot(G0.provs[i].x - P0.x, G0.provs[i].y - P0.y);
      while (out.length < ids.length) {
        let cand = ids.filter(i => !got.has(i) && out.some(j => adj[j].has(i)));
        if (!cand.length) cand = ids.filter(i => !got.has(i));
        const nx = cand.reduce((a, b) => dist(b) < dist(a) ? b : a);
        out.push(nx); got.add(nx);
      }
      m[l.id] = out.map(i => mis[i]);
    }
    swarmOrd = { key: st.race, m };
    return m;
  }
  // drží misiu num roj? vlastné územie: všetko okrem štartovej provincie; ostatné: hlavné mesto a jeden sused, s každou vyhratou
  // misiou na vlastnom území o provinciu viac – po dobytí vlastného územia je v moci roja celý zvyšok sveta; ostrov roja vždy
  function swarmHeld(num) {
    const l = landOfMission(num);
    if (l.race === 'swarm') return true;
    if (l === LANDS[0]) return num !== l.first;
    const N0 = LANDS[0].count, k = Math.max(0, Math.min(st.unlocked - 1, N0)), cnt = k >= N0 ? l.count : Math.min(l.count, 2 + k);
    const o = swarmOrder()[l.id], at = o.indexOf(num);
    return at >= 0 && at < cnt;
  }
  // kto provinciu drží: dobytá = hráč, v moci roja = fialová, inak rasa územia
  const provRaceW = (p, num, skip) => num < st.unlocked && num !== skip ? myRace() : swarmHeld(num) ? 'swarm' : p.race;
  // súš územia na mape sveta (súradnice mapy sveta)
  function landBox(l) {
    if (l.box) return l.box;
    const B = l.wl.map(i => worldG().boxes[i]), x0 = Math.min(...B.map(b => b.x0)) - PPX, x1 = Math.max(...B.map(b => b.x1)) - PPX, y0 = Math.min(...B.map(b => b.y0)) - PPY, y1 = Math.max(...B.map(b => b.y1)) - PPY;
    return (l.box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  let worldImg = null, worldImgKey = null;
  function worldPaint() {
    const seen = landsSeen(), key = st.unlocked + ':' + st.race + ':' + seen.join(',');
    if (worldImg && worldImgKey === key) return worldImg;
    const G0 = worldG(), mis = worldMissions(), li = id => LANDS.findIndex(l => l.id === id), raceOf = i => provRaceW(G0.provs[i], mis[i]);
    worldImg = PAPER.paintFine(G0, { raceOf, rose: [PPX + 51, PPY + 38], roseImg: true, noEdge: true }, BR); // papierová mapa sveta v jemnej grafike
    // všetky územia sú vo farbách (aj ešte nenavštívené): hráč vidí, ako sa roj šíri po svete
    worldImgKey = key;
    return worldImg;
  }
  // ---- mapy území (okrem domovského ostrova): výrez mapy sveta – rovnaký tvar súše aj provincie, zväčšený (view.s);
  // mapa širšia ako obrazovka sa posúva aj do strán. Uzly (hrady) idú v poradí misií ----
  function paperLand(l) {
    const G0 = worldG(), WS = worldSpec(), mis = worldMissions();
    let spec, w = (l.view && l.view.w) || MW, h = 400, wids = null;
    const bar = mapBarH(), vis = Math.round(H - bar * DPR / S); // viditeľná výška mapy (pod hlavičkou a nad kartami)
    if (l.own) { // vlastná mapa (ostrov roja): kopce sa vycentrujú do viditeľnej časti mapy
      const p0 = G0.provs.find(p => p.land === l.wl[0]), C = l.own.circles;
      const y0 = Math.min(...C.map(q => q[1] - q[2])), y1 = Math.max(...C.map(q => q[1] + q[2])), x0 = Math.min(...C.map(q => q[0] - q[2])), x1 = Math.max(...C.map(q => q[0] + q[2]));
      h = Math.max(vis, Math.round(y1 - y0 + 90));
      spec = { W: w + 2 * PPX, H: h + 2 * PPY, seed: l.own.seed, provJit: 13, provFreq: 0.04, view: { s: 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - MAP_HEAD / 2 },
        lands: [{ shape: { circles: l.own.circles }, amp: l.own.amp, zones: [{ n: l.count, race: p0.race, biome: p0.biome }] }] };
    } else {
      // výška mapy = viditeľná výška obrazovky (pod hlavičkou a nad kartami), ostrov je v jej strede;
      // vyšší ostrov má mapu vyššiu a posúva sa prstom
      const b = landBox(l), s = l.view.s;
      h = Math.max(vis, Math.round(b.h * s + 90));
      wids = [];
      const lands = l.wl.map(li => { const L = WS.lands[li]; return Object.assign({}, L, { nseed: WORLD_SEED + li * 13,
        zones: L.zones.map((Z, zi) => { const ps = G0.provs.map((p, i) => [p, i]).filter(([p]) => p.land === li && p.zone === zi); ps.forEach(([, i]) => wids.push(i)); return Object.assign({}, Z, { seeds: ps.map(([p]) => [p.wx, p.wy]) }); }) }); });
      spec = { W: w + 2 * PPX, H: h + 2 * PPY, seed: 11 + LANDS.indexOf(l) * 10, provSeed: WORLD_SEED, provJit: 13, provFreq: 0.04, view: { s, cx: b.x + b.w / 2, cy: b.y + b.h / 2 - MAP_HEAD / 2 / s }, lands }; // provJit: zvlnené hranice ako na domovskom ostrove
    }
    const geom = PAPER.build(spec);
    // poradie misií na mape územia: podľa misií provincií mapy sveta (výrez), vlastná mapa zdola nahor
    let order;
    if (wids) order = geom.provs.map((p, j) => j).sort((a, b) => mis[wids[a]] - mis[wids[b]]);
    else order = snakeOrder(geom.provs.map((p, j) => Object.assign({ j }, p)), [[[0, 0]]], (p, li, zi) => p.land === li && p.zone === zi).map(p => p.j);
    const node = new Array(geom.provs.length); order.forEach((j, k) => { node[j] = k; });
    const prov = new Uint8Array(w * h).fill(255);
    let landTop = h, landBot = 0, landLeft = w, landRight = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const pj = geom.prov[(y + PPY) * geom.W + x + PPX];
      if (geom.land[(y + PPY) * geom.W + x + PPX] < 0 || pj < 0) continue;
      prov[y * w + x] = node[pj]; if (y < landTop) landTop = y; if (y > landBot) landBot = y; if (x < landLeft) landLeft = x; if (x > landRight) landRight = x;
    }
    const nodes = order.map(j => ({ x: geom.provs[j].x - PPX, y: geom.provs[j].y - PPY + 4 }));
    // hrady tesne nad sebou (hrad by zakryl hviezdičky toho nad ním) sa rozostúpia do strán – len ak ostanú na súši
    const onLand = (x, y) => [-8, 0, 8].every(d => { const px = Math.round(x + d), py = Math.round(y - 4); return px >= 0 && px < w && py >= 0 && py < h && prov[py * w + px] !== 255; });
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], dx = b.x - a.x;
      if (Math.abs(b.y - a.y) >= 34 || Math.abs(dx) >= 24) continue;
      const half = Math.ceil((24 - Math.abs(dx)) / 2), sg = dx >= 0 ? 1 : -1; // celé body, inak by sa hrad kreslil rozmazane
      if (onLand(a.x - sg * half, a.y) && onLand(b.x + sg * half, b.y)) { a.x -= sg * half; b.x += sg * half; }
      else if (onLand(b.x + sg * half * 2, b.y)) b.x += sg * half * 2;
      else if (onLand(a.x - sg * half * 2, a.y)) a.x -= sg * half * 2;
    }
    return { seaMap: true, builtH: H, // námornícke územie (island.paper je obrázok námorníckej mapy domovského ostrova); builtH = výška obrazovky pri výrobe
      land: l, w, h, geom, order, node, prov, nodes, segs: [], landTop, landBot, landLeft, landRight, foam: [], waves: [], fires: nodes.map(() => []),
      bg: { height: h } };
  }
  // vyfarbená mapa územia; skip = uzol, ktorý sa ešte kreslí v pôvodnej farbe (počas prefarbenia po dobytí)
  function landPaint(skip) {
    const I = island, l = I.land, live = mapStyle !== 'paper', key = st.unlocked + ':' + st.race + ':' + skip + (live ? ':live' : '');
    if (!I.geom) return { canvas: document.createElement('canvas'), rose: null }; // poistka (mapa územia ešte nie je hotová)
    I.pimg = I.pimg || {};
    if (I.pimg[key]) return I.pimg[key];
    const G0 = I.geom;
    const raceOf = j => { const k = I.node[j], num = l.first + k; return num < st.unlocked && k !== skip ? myRace() : swarmHeld(num) ? 'swarm' : G0.provs[j].race; }, keep = I.nodes.map(n => [n.x + PPX, n.y + PPY - 4]);
    I.pimg[key] = live ? PAPER.paintLiveFine(G0, { raceOf, keep }, BR) // kreslená mapa v jemnej grafike (ako domovský ostrov)
      : PAPER.paintFine(G0, { raceOf, keep, rose: [PPX + 22, PPY + 72], roseImg: true, noEdge: true, noRhumb: I.w > W }, BR); // papierová v jemnej grafike; kompas hore vľavo (pod okienkom hrdinu); široká mapa bez kurzových čiar
    for (const k in I.pimg) if (k !== key && !k.startsWith(st.unlocked + ':' + st.race + ':')) delete I.pimg[k]; // staré stavy preč
    if (live && G0.fine && !I.provR) { // provincie mapy územia po polovičných bodoch (žiara aktuálnej misie, vlna dobytia)
      const F = G0.fine, R = F.RS, w = I.w * R, h = I.h * R, pr = new Uint8Array(w * h).fill(255);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fk = (y + PPY * R) * F.FW + x + PPX * R; if (F.fl[fk] && F.fp[fk] >= 0) pr[y * w + x] = I.node[F.fp[fk]]; }
      I.provR = pr; I.bgR = R; I.blink = null; I.wave = null;
    }
    return I.pimg[key];
  }
  // opálené okraje papiera na okrajoch obrazovky (mapy sa posúvajú, okraje ostávajú) – tmavý pergamen s ditheringom
  let edgeImg = null, edgeKey = null;
  function paperEdges(hv, W) { // W = šírka papiera (obrazovka alebo široká mapa)
    const key = W + 'x' + hv;
    if (edgeKey === key) return edgeImg;
    const c = edgeImg || document.createElement('canvas'); c.width = W; c.height = hv;
    const x2 = c.getContext('2d'), id = x2.createImageData(W, hv), d = id.data, [r, gg, b] = PR.paper[0];
    for (let y = 0; y < hv; y++) for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x, hv - 1 - y) + (fbm(x * 0.08, y * 0.08, 109) - 0.5) * 12;
      let a = e < 22 ? Math.pow((22 - e) / 22, 2.2) * 0.75 : 0;
      const vx = (x - W / 2) / (W / 2), vy = (y - hv / 2) / (hv / 2);
      a += Math.pow(Math.min(1, vx * vx * 0.7 + vy * vy * 0.9), 2) * 0.16;
      a = Math.min(1, Math.floor(Math.min(1, a * 1.3) * 6 + BAYER4[(y & 3) * 4 + (x & 3)]) / 6); // stupne s ditheringom ako na papieri
      const k = (y * W + x) * 4; d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = Math.round(a * 255);
    }
    x2.putImageData(id, 0, 0);
    edgeImg = c; edgeKey = key;
    return c;
  }
  // okraje papiera patria mape (posúvajú sa s ňou): hore pri y = 0, dole tam, kde končí mapa pri najnižšom posune;
  // mapa širšia ako obrazovka má okraje aj vľavo a vpravo na svojich krajoch, užšia na krajoch obrazovky
  const drawPaperEdges = () => {
    const hv = Math.max(60, Math.round(H - mapBarH() * DPR / S)) + Math.round(mapCamMax());
    const wide = !st.world && island && island.w > W;
    g.drawImage(paperEdges(hv, wide ? island.w : W), wide ? mapOX() : 0, 0);
  };
  const PAPER_BG = 'rgb(' + PR.sea[5].join(',') + ')';
  let mapRose = null; // kompas (obrázok v plnom rozlíšení cez present)
  function renderPaperLand(time) {
    const ox = mapOX(), pa = st.provAnim, live = mapStyle !== 'paper';
    g.fillStyle = live ? 'rgb(' + SEA[2].join(',') + ')' : PAPER_BG; g.fillRect(0, 0, W, bufH());
    const cur = landPaint(pa ? pa.i : -1), drawLand = p => { const f = p.fine || 1; g.drawImage(p.canvas, ox - PPX, -PPY, p.canvas.width / f, p.canvas.height / f); }; // jemná mapa má dvojnásobné rozlíšenie
    drawLand(cur);
    if (pa) { g.globalAlpha = provEase(pa.t); drawLand(landPaint(-1)); g.globalAlpha = 1; } // dobytý región sa plynule zafarbí farbou hráča
    if (live) { // príboj a hrebene vĺn (súradnice obrázka s pásom mora navyše)
      g.save(); g.translate(ox - PPX, -PPY);
      g.fillStyle = 'rgba(240,250,255,0.85)';
      const ff = cur.fine || 1; // príboj jemnej mapy je v jemných pixeloch
      for (const f of cur.foam) if (Math.sin(time * 1.8 + f.ph) > 0.55) g.fillRect(f.x / ff, f.y / ff, 1 / ff, 1 / ff);
      for (const w of cur.waves) {
        const a = Math.sin(time * 0.9 + w.ph); if (a < 0.2) continue;
        const x = Math.round(w.x + Math.sin(time * 0.35 + w.ph) * 2);
        g.globalAlpha = Math.min(1, (a - 0.2) * 1.6);
        g.fillStyle = '#8ad0e8'; g.fillRect(x, w.y, w.len, 1); g.fillStyle = '#e8f8ff'; g.fillRect(x + 1, w.y, Math.max(1, w.len - 2), 1); g.fillStyle = '#163a7a'; g.fillRect(x, w.y + 1, w.len, 1);
        g.globalAlpha = 1;
      }
      g.restore();
    }
    g.save(); g.translate(ox, 0);
    if (live) drawConquerWave();
    drawMissionBlink(time);
    drawWarFx(time); // kryštály roja aj na námorníckych mapách území
    island.nodes.forEach((n, i) => drawMapNode(i, n, time));
    for (const q of st.parts) { g.globalAlpha = Math.min(1, q.life / q.max * 2); g.fillStyle = q.col; g.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }
    g.globalAlpha = 1;
    g.restore();
    if (live) return;
    drawPaperEdges();
    if (cur.rose) { const f = cur.fine || 1; mapRose = { x: ox - PPX + cur.rose[0] / f, y: cur.rose[1] / f - PPY }; }
  }
  // zvolené územie: jeho pobrežie pulzuje zlatým lemom (dva pásy mora pri brehu, vnútorný jasnejší); obrázok lemu sa pripraví raz
  const coastGlow = {};
  function landGlow(l) {
    if (coastGlow[l.id]) return coastGlow[l.id];
    const G0 = worldG(), { W, H, land } = G0, own = k => l.wl.includes(land[k]);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const cx = c.getContext('2d'), id = cx.createImageData(W, H), d = id.data;
    const dist = new Uint8Array(W * H); // 1 = more pri brehu územia, 2 = o pixel ďalej
    for (let pass = 1; pass <= 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const k = y * W + x; if (land[k] >= 0 || dist[k]) continue;
      const hit = pass === 1 ? [k - 1, k + 1, k - W, k + W].some(own) : [k - 1, k + 1, k - W, k + W].some(j => dist[j] === 1);
      if (hit) dist[k] = pass;
    }
    for (let k = 0; k < W * H; k++) if (dist[k]) { const q = k * 4, a = dist[k] === 1; d[q] = 255; d[q + 1] = a ? 236 : 200; d[q + 2] = a ? 120 : 64; d[q + 3] = a ? 255 : 150; }
    cx.putImageData(id, 0, 0);
    return (coastGlow[l.id] = c);
  }
  function drawWorldRing(l, time) {
    g.save(); g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 4));
    g.drawImage(landGlow(l), -PPX, -PPY);
    g.restore();
  }
  let worldLbls = null; // názvy území (hladké písmo cez present)
  // provincie dobyté od posledného pohľadu na mapu sveta: najprv v pôvodnej farbe, z hradu sa po nich rozleje farba hráča
  // (rovnaká vlna ako na farebnej mape územia)
  function worldWaveStart(time) {
    const seenU = loadJSON(sk('worldSeenU'), 0);
    saveJSON(sk('worldSeenU'), st.unlocked);
    if (!seenU || seenU >= st.unlocked) return null;
    const G0 = worldG(), mis = worldMissions(), anim = new Set();
    G0.provs.forEach((p, i) => { if (mis[i] >= seenU && mis[i] < st.unlocked) anim.add(i); });
    if (!anim.size) return null;
    const img = worldPaint(), f = img.fine || 1, oldRace = i => anim.has(i) ? G0.provs[i].race : provRaceW(G0.provs[i], mis[i]);
    const nd = img.canvas.getContext('2d').getImageData(0, 0, img.canvas.width, img.canvas.height).data; // farby po dobytí (skôr, než jemný podklad prepíše vyfarbenie starej mapy)
    const old = PAPER.paintFine(G0, { raceOf: oldRace, rose: [PPX + 51, PPY + 38], roseImg: true, noEdge: true }, BR);
    const GW = old.canvas.width, GH = old.canvas.height, od = old.canvas.getContext('2d').getImageData(0, 0, GW, GH).data;
    const provAt = k => f > 1 ? (G0.fine.fl[k] ? G0.fine.fp[k] : -1) : G0.prov[k]; // jemná mapa: provincie po polovičných bodoch
    let x0 = GW, y0 = GH, x1 = 0, y1 = 0;
    for (let k = 0; k < GW * GH; k++) if (anim.has(provAt(k))) { const x = k % GW, y = (k / GW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, pts = [];
    let maxD = 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * GW + x, i = provAt(k); if (!anim.has(i)) continue;
      const p = G0.provs[i], d = Math.hypot(x / f - p.x, (y / f - p.y) * 1.1) + (fbm(x / f * 0.12, y / f * 0.12, 77) - 0.5) * 4;
      pts.push((y - y0) * w + x - x0, d, k * 4); if (d > maxD) maxD = d;
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d');
    return { t0: time, x0, y0, f, pts, maxD, nd, od, c, cx, id: cx.createImageData(w, h) };
  }
  function drawWorldWave(time, ox) {
    const A = st.wwave, t = (time - A.t0) / 2.2;
    if (t >= 1) { st.wwave = { done: true }; return; }
    const R = Math.min(1, t / 0.8) * (A.maxD + 6), d = A.id.data, [r, gg, b] = PROV_COL[ownKey()];
    for (let n = 0; n < A.pts.length; n += 3) {
      const k = A.pts[n] * 4, dd = A.pts[n + 1], q = A.pts[n + 2];
      if (dd > R) { d[k] = A.od[q]; d[k + 1] = A.od[q + 1]; d[k + 2] = A.od[q + 2]; d[k + 3] = 255; continue; } // vlna sem ešte nedošla
      const front = Math.max(0, 1 - (R - dd) / 5) * Math.min(1, (1 - t) * 4), mix = front * 0.55; // svetlé čelo vlny vo farbe hráča
      d[k] = A.nd[q] + (r + (255 - r) * 0.5 - A.nd[q]) * mix; d[k + 1] = A.nd[q + 1] + (gg + (255 - gg) * 0.5 - A.nd[q + 1]) * mix; d[k + 2] = A.nd[q + 2] + (b + (255 - b) * 0.5 - A.nd[q + 2]) * mix; d[k + 3] = 255;
    }
    A.cx.putImageData(A.id, 0, 0);
    const f = A.f || 1; g.drawImage(A.c, ox - PPX + A.x0 / f, -PPY + A.y0 / f, A.c.width / f, A.c.height / f);
  }
  function renderWorld(time) {
    const ox = mapOX(), img = worldPaint(), f = img.fine || 1; // papierová mapa sveta v jemnej grafike (f-násobné rozlíšenie)
    g.fillStyle = PAPER_BG; g.fillRect(0, 0, W, Math.max(WORLD_H, bufH()));
    g.drawImage(img.canvas, ox - PPX, -PPY, img.canvas.width / f, img.canvas.height / f);
    if (!st.wwave) st.wwave = worldWaveStart(time) || { done: true };
    if (!st.wwave.done) drawWorldWave(time, ox);
    g.save(); g.translate(ox, 0);
    const seen = landsSeen(), lbl = [];
    for (const l of LANDS) {
      const b = landBox(l), known = seen.includes(l.id) || st.unlocked >= l.first;
      const won = Math.max(0, Math.min(l.count, st.unlocked - l.first));
      lbl.push({ s: l.name, sub: known ? (won >= l.count ? 'dobyté ✓' : won + ' / ' + l.count) : '', x: ox + b.x + b.w / 2 + (l.lblDx || 0), y: b.y - 9 }); // názov kúsok nad ostrovom, nie na ňom // názvy jednou farbou (zamknuté územia sú vyšedené na mape)
    }
    const ringL = st.sail ? landById(st.sail.to) : landById(st.land); // zvolené územie (počas plavby to, kam sa pláva)
    if (ringL) drawWorldRing(ringL, time);
    g.restore();
    drawPaperEdges();
    worldLbls = lbl;
    mapRose = img.rose ? { x: ox - PPX + img.rose[0] / f, y: img.rose[1] / f - PPY } : null;
  }
  // ťuk na mapu sveta: dosiahnuté územie sa otvorí, ďalšie čaká na dobytie predošlého
  // územie pod prstom: súš mapy sveta (alebo najbližšia do 8 bodov od pobrežia), inak názov územia nad ním
  function worldLandAt(x, y) {
    const G0 = worldG(), gx = Math.round(x) + PPX, gy = Math.round(y) + PPY;
    let li = -1, bd = 1e9;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const px = gx + dx, py = gy + dy, d = dx * dx + dy * dy;
      if (px < 0 || py < 0 || px >= G0.W || py >= G0.H || d >= bd || d > 64) continue;
      const v = G0.land[py * G0.W + px]; if (v >= 0) { bd = d; li = v; }
    }
    if (li >= 0) return LANDS.find(l => l.wl.includes(li));
    return LANDS.find(l => { const b = landBox(l); return Math.abs(x - (b.x + b.w / 2 + (l.lblDx || 0))) < 34 && y > b.y - 14 && y < b.y; }) || null;
  }
  function tapWorld(x, y) {
    if (st.sail) return;
    const l = worldLandAt(x - mapOX(), y);
    if (!l) return;
    if (!landReached(l)) { const prev = LANDS[LANDS.indexOf(l) - 1]; toast('Najprv dobyj ' + (prev ? prev.name.toLowerCase() : 'domovský ostrov')); AUDIO.play('deny'); return; }
    AUDIO.play('click'); enterLand(l.id);
  }
  // otvorí mapu územia (z mapy sveta alebo po plavbe)
  function enterLand(id) {
    st.world = false; setLand(id);
    const l = curLand(); st.mapSel = Math.max(l.first, Math.min(st.unlocked, landLast(l)));
    renderMapPanel(); centerLand(); updateMapUi(); // po prepnutí územia je ostrov v strede obrazovky (nie pri vybranom hrade)
  }
  function openWorld() {
    if (st.mapAnim || st.provAnim) return;
    st.world = true; st.wwave = null; mapCam = mapCamTarget = clampMap(9999); $('missionBox').hidden = true; updateMapUi(); // svet sa otvorí pri domovskom ostrove (dole)
  }
  // plavba k novému územiu: na chvíľu sa ukáže mapa sveta s krúžkom okolo nového územia, potom sa otvorí jeho mapa
  function startSail(to) {
    st.world = true; st.wwave = null; mapCam = mapCamTarget = clampMap(9999);
    st.sail = { from: seaFrom(to), to, t: 0 };
    updateMapUi();
    banner('Na more!');
  }
  function sailTick(dt) {
    const sl = st.sail;
    if (!sl || st.phase !== 'map') return;
    sl.t += dt / 1.8;
    if (sl.t < 1) return;
    st.sail = null;
    markLandSeen(sl.to);
    enterLand(sl.to);
    AUDIO.play('unlock'); banner(curLand().name);
  }
  // ovládanie mapy podľa režimu: tlačidlo sveta, názov územia / sveta v hlavičke; námornícke územia nemajú prepínač vzhľadu
  function updateMapUi() {
    $('mapStyleBtn').hidden = !!st.world;
    if (mapTab === 'map' || mapTab === 'world') { // karta Boj = mapa územia, karta Mapa = svet (aj po plavbe či ťuknutí na územie)
      mapTab = st.world ? 'world' : 'map';
      document.querySelectorAll('.tabCard').forEach(b => b.classList.toggle('on', b.dataset.tab === mapTab));
    }
    renderMapHead();
  }
  // horný riadok mapy: zlatky v truhlici, získané hviezdy, percentá dobytého sveta
  function renderMapHead() {
    updateChest();
    $('starBox').querySelector('span').textContent = starsTotal();
    $('heroLvl').textContent = kingMeta.lvl; // úroveň nasadeného hrdinu
    $('pctBox').querySelector('span').textContent = worldPct();
  }

  const COMPASS = new Image(); COMPASS.src = 'img/compass.png'; // veterná ružica na námorníckych mapách (predloha hráča)
  function present() {
    let sx = 0, sy = 0;
    if (st.shake > 0) { sx = Math.round((Math.random() - 0.5) * 3); sy = Math.round((Math.random() - 0.5) * 3); }
    sctx.imageSmoothingEnabled = false;
    sctx.fillStyle = '#000'; sctx.fillRect(0, 0, screen.width, screen.height);
    sctx.drawImage(buf, 0, 0, buf.width, buf.height, sx * S, (sy - Math.round(camY)) * S, W * S, bufH() * S);
    if (st.phase !== 'map' && st.phase !== 'title' && scene && scene.bg) { // pod spodkom bojiska (za zaobleným panelom stavby) zrkadlový pás samotného terénu – inak by tam presvital čierny podklad
      const yb = (sy - Math.round(camY) + bufH()) * S, rest = screen.height - yb;
      if (rest > 0) {
        const sb = scene.bg, R = scene.R || 1, rows = Math.min(sb.height, Math.ceil(rest / S * R) + R);
        sctx.save(); sctx.translate(0, 2 * yb); sctx.scale(1, -1);
        sctx.drawImage(sb, 0, sb.height - rows, sb.width, rows, sx * S, yb - rows / R * S, W * S, rows / R * S);
        sctx.restore();
      }
    }
    if (mapRose && st.phase === 'map' && COMPASS.complete && COMPASS.width) { // kompas z obrázka v plnom rozlíšení
      const w = COMPASS.width / 3.3 * S, h = COMPASS.height / 3.3 * S; // menší kompas (≈ 30 bodov mapy)
      sctx.imageSmoothingEnabled = true; sctx.drawImage(COMPASS, (mapRose.x + sx) * S - w / 2, (mapRose.y + sy - Math.round(camY)) * S - h / 2, w, h); sctx.imageSmoothingEnabled = false;
    }
    if (worldLbls && st.phase === 'map') for (const lb of worldLbls) { // názvy území na mape sveta
      const lx = (lb.x + sx) * S, ly = (lb.y + sy - Math.round(camY)) * S;
      sctx.textAlign = 'center'; sctx.textBaseline = 'bottom'; sctx.lineJoin = 'round';
      sctx.font = '700 ' + (5 * S).toFixed(1) + 'px Rubik, sans-serif';
      sctx.lineWidth = Math.max(2, S * 0.9); sctx.strokeStyle = '#f3e4b8'; sctx.strokeText(lb.s, lx, ly - (lb.sub ? 4.2 * S : 0));
      sctx.fillStyle = '#2a1c10'; sctx.fillText(lb.s, lx, ly - (lb.sub ? 4.2 * S : 0));
      if (lb.sub) { sctx.font = '600 ' + (3.6 * S).toFixed(1) + 'px Rubik, sans-serif'; sctx.strokeText(lb.sub, lx, ly); sctx.fillStyle = '#5a4028'; sctx.fillText(lb.sub, lx, ly); }
    }
    if (hallLbl) { // číslo zdravia radnice: hladké písmo s tmavým obrysom, v strede tenkého pruhu
      const lx = (hallLbl.x + sx) * S, ly = (hallLbl.y + sy - Math.round(camY)) * S;
      sctx.font = '700 ' + (3.4 * S).toFixed(1) + 'px Rubik, sans-serif';
      sctx.textAlign = 'center'; sctx.textBaseline = 'middle'; sctx.lineJoin = 'round';
      sctx.lineWidth = Math.max(2, S * 0.7); sctx.strokeStyle = PAL.K; sctx.strokeText(hallLbl.s, lx, ly);
      sctx.fillStyle = '#fff2d0'; sctx.fillText(hallLbl.s, lx, ly);
    }
  }
  // cieľový posun kamery: v stavaní o výšku panela, v boji o spodné tlačidlá
  // ---- posúvanie mapy prstom ----
  let mapCam = 0, mapCamTarget = 0, mapDrag = null;
  let mapCamX = 0, mapCamXTarget = 0; // vodorovný posun širokej námorníckej mapy
  const mapCamXMax = () => !st.world && island && island.seaMap ? Math.max(0, island.w - W) : 0;
  const clampMapX = v => Math.max(0, Math.min(mapCamXMax(), v));
  const MAP_HEAD = 26; // hlavička mapy (v herných px)
  function mapCamMax() {
    if (st.world) return Math.max(0, WORLD_H + 8 - (H - mapBarH() * DPR / S));
    if (!island) return 0;
    const panelLow = mapBarH() * DPR / S;
    const lowest = Math.max(Math.max(...island.nodes.map(n => n.y)) + 22, island.landBot + 14); // hrad s tabuľkou aj voda pod južným pobrežím
    return Math.max(0, Math.min(MH, lowest) - (H - panelLow));
  }
  const clampMap = v => Math.max(0, Math.min(mapCamMax(), v));
  function focusMapNode(num, instant) {
    const n = island && island.nodes[nodeOf(num)];
    if (!n) return;
    const panelLow = mapBarH() * DPR / S;
    const mid = MAP_HEAD + (H - panelLow - MAP_HEAD) / 2;
    mapCamTarget = clampMap(n.y - 6 - mid);
    mapCamXTarget = clampMapX(n.x - W / 2);
    if (instant) { mapCam = mapCamTarget; mapCamX = mapCamXTarget; }
  }

  // celé územie do stredu viditeľnej časti mapy (medzi horným riadkom a kartami); široká či vysoká mapa sa posunie tak, aby bol stred súše v strede
  function centerLand() {
    const I = island;
    if (!I || !I.nodes.length) return;
    const low = mapBarH() * DPR / S, mid = MAP_HEAD + (H - low - MAP_HEAD) / 2, xs = I.nodes.map(n => n.x), ys = I.nodes.map(n => n.y);
    const top = I.landTop != null ? I.landTop : Math.min(...ys), bot = I.landBot != null ? I.landBot : Math.max(...ys);
    const lx = I.landLeft != null ? I.landLeft : Math.min(...xs), rx = I.landRight != null ? I.landRight : Math.max(...xs);
    mapCam = mapCamTarget = clampMap((top + bot) / 2 - mid);
    mapCamX = mapCamXTarget = clampMapX((lx + rx) / 2 - W / 2);
  }
  const panelLow = () => $('build').offsetHeight * DPR / S;
  const INTRO_PAN = [1.8, 1.6]; // s: pohľad na tábor, zvezenie k radnici
  function camTick(dt) {
    if (st.phase === 'title') { camY = 0; return; }
    if (st.phase === 'map') {
      if (!mapDrag) { mapCam += (mapCamTarget - mapCam) * Math.min(1, dt * 8); mapCamX += (mapCamXTarget - mapCamX) * Math.min(1, dt * 8); }
      camY = mapCam;
      return;
    }
    // pri budovaní posuň bojisko nad panel; v boji nie – spodné tlačidlá sú priehľadné nad mapou
    // potiahnutím mapy nadol sa ukáže vrch bojiska; viewUp = o koľko je pohľad vyššie než pri radnici
    const full = st.phase === 'build' && !$('build').hidden ? panelLow() : 0;
    st.viewUp = Math.max(0, Math.min(full + camBase(), st.viewUp || 0));
    let target = camBase() + full - st.viewUp;
    if (st.introPan && (vscroll || st.phase !== 'build')) st.introPan = null; // ťuk/ťah alebo štart vlny prelet preruší
    if (st.introPan) {
      const P = INTRO_PAN, t = (st.introPan.t += dt), ease = x => x * x * (3 - 2 * x);
      const k = t < P[0] ? 1 : ease(Math.max(0, 1 - (t - P[0]) / P[1]));
      camY = target * (1 - k);
      if (t >= P[0] + P[1]) st.introPan = null;
      return;
    }
    if (vscroll) camY = target;
    target = Math.min(target, Math.max(0, FH - 60));
    camY += (target - camY) * Math.min(1, dt * 10);
    if (Math.abs(target - camY) < 0.3) camY = target;
  }

  // živé prvky krajiny: príboj, hmla, iskry, láva
  function drawSceneFx(time) {
    if (scene.mill) { // koleso mlyna sa točí, spodok je pod hladinou, pri hladine čľapot
      const m = scene.mill, fr = BSPR.millWheel[Math.floor(time * 7) % BSPR.millWheel.length];
      // os od náboja do múru mlyna
      g.fillStyle = PAL.K; g.fillRect(m.cx + 1, m.cy - 1, m.wallX - m.cx - 1, 4);
      g.fillStyle = '#8a5a2e'; g.fillRect(m.cx + 1, m.cy, m.wallX - m.cx - 1, 1);
      g.fillStyle = '#5a3a1e'; g.fillRect(m.cx + 1, m.cy + 1, m.wallX - m.cx - 1, 1);
      const vis = Math.max(0, Math.min(fr.h, m.waterY - m.y));
      if (vis) g.drawImage(fr.c, 0, 0, fr.w, vis, m.x, m.y, fr.w, vis);
      for (let k = -4; k <= 4; k++) if (Math.sin(time * 9 + k * 1.7) > 0.3) { g.fillStyle = k % 2 ? '#d8f0ff' : '#ffffff'; g.fillRect(m.cx + k, m.surfY + 1 - (Math.sin(time * 6 + k) > 0.7 ? 1 : 0), 1, 1); }
    }
    const a = scene.theme.anim;
    if (a === 'foam') {
      g.fillStyle = 'rgba(240,250,255,0.85)';
      for (const f of scene.foam) if (Math.sin(time * 1.8 + f.ph) > 0.4) g.fillRect(f.x, f.y, f.s, f.s);
    } else if (a === 'lava') {
      for (const l of scene.lava) {
        const v = Math.sin(time * 2 + l.ph);
        if (v > 0.6) { g.fillStyle = v > 0.9 ? '#fff070' : '#f89838'; g.fillRect(l.x, l.y, 1, 1); }
      }
      if (Math.random() < 0.15 && scene.lava.length) { const l = scene.lava[Math.floor(Math.random() * scene.lava.length)]; part(l.x, l.y, (Math.random() - 0.5) * 6, -8 - Math.random() * 10, 1, '#f89838', -2); }
    } // hmla, sneženie, poletujúce uhlíky a spóry ponad bojisko sú zrušené
  }
  function render(time) {
    hallLbl = null; // nastaví ho drawHallBar, keď je pruh radnice na obrazovke
    if (st.phase === 'map') { renderMap(time); present(); return; }
    if (st.phase === 'title') return; // menu má za pozadím úvodný obrázok, plátno sa nekreslí
    g.drawImage(scene.bg, 0, 0, scene.bg.width / scene.R, scene.bg.height / scene.R); // jemný terén má 2 pixely na bod
    drawSceneFx(time);
    const playing = st.phase !== 'title';
    if (playing) drawSpringGround(); // veža jari: rozkvitnutá zem
    if (playing) for (const f of st.blooms || []) drawBloomGround(f); // kvet druidky: na chvíľu premenená zem
    if (playing) drawDeadGround(); // kostnica: mŕtva zem okolo hradu (pod dlažbou a stavbami)
    if (playing) for (const key in st.paving) { const [pc, pr] = key.split(','); drawPaveCut(+pc, +pr, st.paving[key]); } // dlažba pod všetkým
    if (playing && st.camp) drawCampPaving(g, st.camp.race, st.camp.paving, st.camp.parts.filter(o => o.hp > 0), G.gx0, G.gy0); // dlažba hradu protivníka
    if (playing && !isAssault()) drawOre(); // zlatá ruda (miesta pre bane)
    if (playing) { firepitN = 0; for (const b of st.blds) if (b.kind === 'firepit') firepitN++; }
    if (playing) for (const b of st.blds) if (TRAPS[b.kind]) drawPit(b, time); else if (b.kind === 'mud') drawMud(b); // pasce a bahno ležia na zemi
    if (playing && st.camp) for (const o of st.camp.parts) if (o.role === 'trap') drawPit({ kind: o.kind, c: o.c, r: o.r, lvl: 1, armT: o.armT }, time); // pasce tábora tiež na zemi
    if (st.phase === 'build') drawBuildOverlay(time);
    for (const m of st.marks) drawMark(m);
    if (playing) drawShadows(); // vrhnuté tiene budov a veží na zemi
    drawPools(time);
    for (const s of st.sinks || []) drawSink(s, time);
    for (const q of st.quakes || []) drawQuake(q);
    for (const o of st.eyes || []) drawBloodEyeGround(o, time);
    drawClouds(time); // jedový mrak leží na zemi pod nohami jednotiek
    drawGroundAuras(); // liečivé kruhy šamanov na zemi – jednotky stoja nad nimi
    for (const fw of st.fireWalls || []) drawFireGround(fw, time);
    // objekty zoradené podľa základne (hĺbka)
    const objs = [];
    // hĺbka jednotky sa posunie až pri skutočnom pohybe o viac ako bod – susedia v rade sa pri drobnom odtlačení neprekreslia cez seba
    const dpt = u => { if (u._dy == null || Math.abs(u.y - u._dy) > 1.5) u._dy = u.y; return u._dy; };
    for (const fw of st.fireWalls || []) { // nepriateľ za stenou je za plameňmi, pred ňou pred nimi; nízky predný rad zakryje nohy tomu, kto práve prechádza
      objs.push({ y: fw.y - 1, f: () => drawFireFlames(fw, time, false) });
      objs.push({ y: fw.y + 3, f: () => drawFireFlames(fw, time, true) });
    }
    if (playing) {
      if (!isAssault()) objs.push({ y: G.hallBot, x: 1e9, f: () => drawHall(time) }); // hrad je v svojom rade vždy vpredu
      for (const b of st.blds) if (!TRAPS[b.kind] && b.kind !== 'mud') objs.push({ y: tileY(b.r) + T - (b.kind === 'wall' ? (b.gate ? -0.1 : 0.5) : 0), x: b.c, f: () => drawBuilding(b, time) }); // brána vždy v popredí: po susedných hradbách aj vežiach v tom istom rade (vysoká je širšia ako políčko)
      for (const b of st.blds) if (b.kind === 'wall' && b.gate) objs.push({ y: tileY(b.r) + T - 0.5, x: b.c, f: () => drawBuilding(b, time, true) }); // mur za vysokou bránou: ako hradba, za vežami vedľa (brána sama ostáva v popredí)
      for (const b of st.blds) { const q = vGateOf(b); if (q) objs.push({ y: tileY(b.r) + T + 0.1, x: b.c, f: () => drawVGate(b, time) }); } // brána na zvislej hradbe: po vlastnom úseku, no pred úsekom pod ňou – ten prekryje jej spodok so vchodom
      for (const s of st.soldiers) {
        const cast = s.helper === 'chapel' && s.working && s.tgt && !s.dead && !totemOn(s); // mních pri liečení zdvihne palicu (šaman s totemom má auru, nie lúč)
        if (s.skel) { objs.push({ y: dpt(s), id: s.slot, f: () => drawSkelUnit(s, time) }); continue; }
        objs.push(s.fly ? { y: 9990, f: () => drawFalcon(s, time) } : { y: dpt(s), id: s.slot, f: () => { sunk(s, () => drawFighter(s, raceSpr(cast ? 'monkCast' : s.spr || 'soldier'))); if (cast && !(SPR.monk8 && raceSpr('monk') === 'monk') && !isUndead() && !isNordic() && raceSpr('monk') !== 'dpriest') drawStaffGlow(s, time); } }); // liečiteľ z PixelLabu má kúzlo v animácii (bez svetla na palici)
        if (cast && !isNordic()) { const t = s.tgt; objs.push({ y: t.y - healAuraH(t) - 1, f: () => drawHealAura(s, t, time) }); }
      }
      if (st.phase === 'build') for (const o of st.siegeOrder) { // kúpené obliehacie stroje čakajú na mieste, odkiaľ vyrazia
        const sp = SPR[raceSpr(BUY[o.key].siege) + '8'][6].idle; // otočený k horde
        objs.push({ y: o.y, f: () => { shadow(o.x, o.y, 9); g.drawImage(sp.c, Math.round(o.x - sp.ax), Math.round(o.y - sp.ay), sp.w, sp.h); } });
      }
      if (st.king && !st.king.dead) objs.push({ y: st.king.y, f: () => sunk(st.king, () => drawFighter(st.king, isElf() ? elfSprKey(heroDef().spr) : isNordic() ? nordicSprKey(heroDef().spr) : heroDef().spr)) });
      else if (st.king && kingLying(st.king)) objs.push({ y: st.king.y, f: () => drawDeadKing(st.king, time) });
    }
    for (const w of st.bells || []) objs.push({ y: -1e9, f: () => drawBellWave(w, performance.now()) }); // vlna zvona po zemi (pod stavbami a postavami)
    for (const s of st.soldiers) if (s.helper === 'chapel' && s.castT > 0 && !s.dead) objs.push({ y: 9988, f: () => drawNecroBeam(s, performance.now()) }); // lúč nekromanta
    for (const e of st.enemies) if (e.castT > 0 && e.tgt && !e.dead) objs.push({ y: 9988, f: () => drawNecroBeam(e, performance.now()) }); // aj nekromanta hordy
    for (const b of st.banners || []) objs.push({ y: -1e9 + 1, f: () => drawBannerAura(b, performance.now()) }, { y: b.y, f: () => drawBanner(b, performance.now()) }); // čierny prápor: kruh na zemi, prápor medzi postavami
    for (const s of st.snares || []) objs.push({ y: -1e9 + 1, f: () => drawSnare(s, time) });
    if (st.king && !st.king.dead && st.king.huntT > 0) for (const front of [false, true]) objs.push({ y: st.king.y + (front ? 0.2 : -0.2), f: () => drawHunt(st.king, time, front) });
    for (const w of st.gales || []) objs.push({ y: w.y + w.R * 0.7, f: () => drawGale(w) }); // schopnosti elfov
    for (const r of st.roots || []) for (const q of r.spikes) objs.push({ y: q.y, f: () => drawRootSpike(q, r) });
    for (const h of st.thickets || []) for (const s of h.sp) objs.push({ y: s.y, f: () => drawBranch(h, s) }); // koreňová veža elfov
    for (const f of st.blooms || []) objs.push({ y: f.y - 0.5, f: () => drawBloom(f) }); // liečivý kvet druidky
    for (const w of st.springWaves || []) objs.push({ y: -1e9 + 2, f: () => drawSpringWave(w) });
    for (const s of st.flies || []) objs.push({ y: -1e9 + 1, f: () => drawFlyGlow(s) }, { y: 9991, f: () => drawFlies(s, time) }); // svetlušky: žiara na zemi, roj nad postavami aj letcami
    for (const e of st.enemies) if (e.glowT > 0 && !e.dead) objs.push({ y: 9991, f: () => drawGlowMark(e, time) });
    for (const e of st.enemies) if (e.lullT > 0 && !e.dead) objs.push({ y: 9991, f: () => drawLull(e, time) }); // uspatý rojom svetlušiek
    for (const h of st.grasps || []) objs.push({ y: -1e9 + 1, f: () => drawGrasp(h) });
    for (const e of st.enemies) if (e.rootT > 0 && !e.dead) objs.push({ y: e.y + 0.3, f: () => drawRooted(e) });
    for (const s of st.soldiers) if (s.sproutT > 0 && !s.dead) objs.push({ y: s.y + 0.3, f: () => drawSprout(s, time) });
    if (st.king && !st.king.dead && st.king.thornT > 0) for (const front of [false, true]) objs.push({ y: st.king.y + (front ? 0.2 : -0.2), f: () => drawThorns(st.king, front) });
    for (const f of st.reapFx || []) objs.push({ y: f.y + 1, f: () => drawReapFx(f) }); // oblúk žatvy
    if (st.soulBeam) objs.push({ y: 9988, f: () => drawSoulBeam(st.soulBeam, performance.now()) }); // lúč vysatia duše nad postavami
    for (const h of st.ghosts || []) objs.push({ y: 9989, f: () => drawGhost(h, performance.now()) }); // duchovia padlých čiernych rytierov letia nad všetkým
    for (const c of st.curseFx || []) objs.push({ y: -1e9, f: () => drawCurseCircle(c, performance.now()) }); // kruh kliatby na zemi
    for (const e of st.enemies) if (e.curseT > 0 && !e.dead) objs.push({ y: e.y + 0.2, f: () => drawCurseMark(e, performance.now()) }); // znak nad prekliatym
    for (const fx of st.drainFx || []) {
      objs.push({ y: (!fx.e || fx.e.dead ? fx.y : fx.e.y) - 0.6, f: () => drawDrainGlow(fx, performance.now()) }); // žiara vysatia pod nepriateľom
      if (fx.big && !fx.red) objs.push({ y: 9988, f: () => { const p = (performance.now() - fx.at) / 1000; if (p > DRAIN_GLOW) return; const e = fx.e, op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; drawSoulPull(fx, !e || e.dead ? fx.x : e.x, !e || e.dead ? fx.y : e.y, p, 1 - p / DRAIN_GLOW); g.globalAlpha = 1; g.globalCompositeOperation = op; } }); // prúd duše do dlane pána duchov nad všetkým
    }
    for (const e of st.enemies) {
      objs.push({ y: e.d.fly ? 9990 : dpt(e), id: 1e5 + (e._id || (e._id = ++enemyN)), f: () => { sunk(e, () => drawEnemy(e, time)); if (e.healTgt && !e.healTgt.dead && foeSpr(e.d.spr, e) === 'monk' && !SPR.monk8) drawStaffGlow(e, time); } }); // letci (netopiere) sa kreslia ponad hradby a stavby
    for (const e of st.burrows || []) objs.push({ y: e.y - 0.5, f: () => drawBurrow(e, time) }); // vrtáre pod zemou
      const t = e.healTgt; // aura liečeného (ako pri mníchovi hráča)
      if (t && !t.dead && !e.dead && (foeK(e) === 'monk' || foeK(e) === 'dpriest')) objs.push({ y: t.y - healAuraH(t) - 1, f: () => drawHealAura(e, t, time) });
    }
    for (const tm of st.totems || []) objs.push({ y: tm.y, f: () => drawTotem(tm, time) }); // totem duchov šamana
    if (st.camp) {
      for (const o of st.camp.parts) if (o.hp > 0 && o.role !== 'trap') objs.push({ y: o.y, f: () => {
        const sp = o.skin.spr(o, time); // tieň je vo vrstve tieňov (drawShadows)
        campWallSlices(g, o, o.bld, o.x - T / 2, o.y, CAMP_PIECES[campRace()].wall); // napojenie hradby na susednú vežu
        { // tábor je v moci roja: farba rasy a vlajky fialové; vlajky vejú, ohne horia (ako stavby hráča)
          const LH = o.role === 'keep' && campLandHall(), ir = LH ? LH.race : campRace(); // hrad rasy územia: jej farba -> fialová
          const isp = infectBldSpr(sp, ir), cv = bldCanvas(isp, time, o.x * 0.07 + o.y * 0.03);
          g.drawImage(isp === sp ? infectCanvas(cv, ir) : cv, Math.round(o.x - sp.w / 2) + hitJit(o.flash), o.y - sp.h + (o.skin.dy || 0), sp.w, sp.h);
        }
        if (campRace() === 'nordic') bldPuffs(o.kind, o.x, o.y - sp.h, time + o.x); // dym vyhne, para kuchyne
        if (o.burnT > 0) drawBurning(o, sp, time); else { // horiaca stavba (sud smoly z orkského vrhača)
          o.fireSpots = null;
          const LH = o.role === 'keep' && campLandHall(), ir = LH ? LH.race : campRace();
          drawDmgFire(o.hp / o.max, o.x, o.y + (o.skin.dy || 0), sp, time, o.x * 31 + o.y * 7, o.role === 'keep', ir === 'undead'); // poškodená nepriateľská stavba horí ako stavby hráča
        }
        if (o.lvl > 1 && !o.skin.lvlArt) pxText(g, String(o.lvl), Math.round(o.x + sp.w / 2) - 4, o.y - 7, '#f8d048'); // úroveň stavby bez vlastného vzhľadu
      } });
      for (const r of st.camp.rocks) objs.push({ y: 9999, f: () => drawRock(r) });
    }
    for (const sf of st.sunFlashes || []) objs.push({ y: sf.y - 1, f: () => { // záblesk slnečného balvanu (jemná mriežka): zlatý prstenec na zemi sa rozšíri a zbledne, v strede biely záblesk, okolo krátke lúče
      const k = 1 - sf.t / sf.t0, rx = 4 + k * 11, ry = rx * 0.5;
      g.globalAlpha = Math.max(0, 1 - k * 1.1);
      for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; fpx(Math.round((sf.x + Math.cos(a) * rx) * 2) / 2, Math.round((sf.y + Math.sin(a) * ry) * 2) / 2, i % 2 ? '#f8d048' : '#fff070'); }
      if (k < 0.5) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; for (let q = 1; q <= 3; q++) fpx(Math.round((sf.x + Math.cos(a) * (rx * 0.35 + q)) * 2) / 2, Math.round((sf.y - 1 + Math.sin(a) * (ry * 0.35 + q * 0.5)) * 2) / 2, q === 1 ? '#fff8c0' : '#f8e070'); }
      if (k < 0.3) { fpx(sf.x - 1.5, sf.y - 1.5, '#fff8c0', 3, 2); fpx(sf.x - 0.5, sf.y - 2, '#ffffff', 1, 1); }
      g.globalAlpha = 1;
    } });
    for (const pf of st.pitchFires || []) objs.push({ y: pf.y, f: () => { // horiaca smola: malé plamene z PixelLabu, rozhoria sa a dohasnú (po lebke z lebkometu tyrkysové)
      const F = pf.teal ? tealFrames() : fireFrames(); if (!F) return;
      g.globalAlpha = Math.min(1, pf.t / 0.6, (pf.t0 - pf.t) / 0.2 + 0.2);
      for (const s of pf.spots) { const f = F.small[Math.floor(time * 10 + s.ph) % F.small.length]; g.drawImage(f.c, h2(pf.x + s.dx - f.w / 2), h2(pf.y + s.dy - f.h), f.w, f.h); }
      g.globalAlpha = 1;
    } });
    if (st.camp) {
    }
    objs.sort((a, b) => a.y - b.y || (a.x || 0) - (b.x || 0) || (a.id || 0) - (b.id || 0)); // v rovnakom rade je pravejšia budova vpredu (hrad vždy), jednotky v stálom poradí
    for (const o of objs) o.f();
    if (st.phase === 'build') drawPlaceGhost(time);
    if (st.phase === 'build') drawBlockedMarks(time); // výkričníky až nad budovami a hradbami
    if (st.phase === 'build' && st.siegePick) drawSiegePick(time);
    // ukazovatele zdravia
    for (const e of st.enemies) if (e.hp < e.max && (!e.d.boss || (e.d.giant && st.boss !== e))) bar(e.x, Math.round(e.y - e.h - 3), Math.max(6, e.w - 4), e.hp / e.max, '#e84838');
    for (const b of st.blds) if (BUILD[b.kind].hp && b.hp < bMaxHp(b)) bar(bCenter(b).x, b.kind === 'wall' ? tileY(b.r) - 9 : tileY(b.r) + T - bsprOf(b.kind, b.lvl).h - 2, 12, b.hp / bMaxHp(b), '#9cd45a');
    for (const s of st.soldiers) if (s.hp < s.max) { // nad hlavou: vyššie postavy (jazdec na koni) majú pruh vyššie
      const s8 = !s.siege && SPR[raceSpr(s.spr || 'soldier') + '8'], top = s8 ? s8[2].idle.h - U8_PB : 15;
      bar(s.x, Math.round(s.y - Math.max(17, top + 2)), 8, s.hp / s.max, '#88b4ff');
    }
    for (const o of campLive()) if (o.hp < o.max) bar(o.x, o.y - o.skin.spr(o, 0).h - 4, 14, o.hp / o.max, '#e84838');
    if (!isAssault() && (st.phase === 'build' || st.phase === 'battle' || st.phase === 'pause')) drawHallBar(); // zdravie radnice pod radnicou
    if (st.king && !st.king.dead && st.king.hp < kingMax()) bar(st.king.x, Math.round(st.king.y - 19), 10, st.king.hp / kingMax(), '#f8d048');
    // úroveň budov a pascí až nad všetkým (nezakryje ju budova, jednotka, hradba ani ukazovateľ zdravia); veže ju majú len na vzhľade
    if (playing) for (const b of st.blds) if (b.lvl > 1 && b.kind !== 'wall' && b.kind !== 'mud' && tabOf(b.kind) !== 'towers') pxText(g, String(b.lvl), tileX(b.c) + bW(b) * T - 3, tileY(b.r) + T - 6, '#f8d048');
    for (const p of st.proj) drawProj(p);
    for (const p of st.eproj) { // šíp goblina (tmavý)
      if (p.acid) { // pľuvanec roja: svietiaca kvapka kyseliny s obrysom a stekajúcim chvostom
        const x = Math.round(p.x), y = Math.round(p.y);
        g.fillStyle = '#5a6a18'; g.fillRect(Math.round(p.x - p.vx * 3), Math.round(p.y - p.vy * 3), 1, 1); g.fillStyle = '#8aa820'; g.fillRect(Math.round(p.x - p.vx * 2), Math.round(p.y - p.vy * 2), 1, 1);
        g.fillStyle = PAL.K; g.fillRect(x - 1, y - 1, 3, 3);
        g.fillStyle = '#c8e838'; g.fillRect(x - 0.5, y - 0.5, 2, 2); g.fillStyle = '#f0ff90'; g.fillRect(x - 0.5, y - 0.5, 1, 1);
        continue;
      }
      const cols = ['#bcc0cc', '#3e2614', '#3e2614', '#3e2614', '#62a03a'];
      for (let k = 0; k < 5; k++) { g.fillStyle = cols[k]; g.fillRect(Math.round(p.x - p.vx * k), Math.round(p.y - p.vy * k), 1, 1); }
    }
    for (const dr of st.drops) drawDrop(dr);
    drawAxes();
    for (const b of st.bolts) drawBolt(b);
    for (const r of st.sunRays || []) drawSunRay(r);
    for (const m of st.moons || []) drawMoonBlade(m);
    for (const m of st.fans || []) drawLeafArrow(m.x, m.y, m.ux, m.uy, true, Math.min(1, m.left / 16));
    for (const c of st.redChains || []) drawRedChain(c);
    for (const o of st.eyes || []) drawBloodEye(o, time);
    for (const e of st.enemies) if (e.markT > 0 && !e.dead) drawEyeMark(e, time);
    if (isDesert()) for (const b of st.blds) if (isMirror(b) && b.hp > 0 && mirrorOk(b, b.beamT)) drawMirrorBeam(b, time);
    for (const f of st.fallFx) drawFallingFireball(f);
    for (const s of st.soups || []) drawSoup(s);
    for (const b of st.hbombs || []) drawHBomb(b);
    for (const bl of st.blasts || []) drawBlast(bl);
    for (const cf of st.castFx || []) drawCastSwirl(cf);
    for (const h of st.healFx || []) if (h.t >= 0) drawHealFx(h);
    drawLvlFx(time); // žiara novej úrovne hrdinu
    for (const sh of st.shields || []) {
      const a = Math.min(1, sh.t / 0.4, (sh.max - sh.t) / 0.2 + 0.2);
      g.globalAlpha = 0.18 * a; g.fillStyle = '#fff070';
      g.beginPath(); g.ellipse(sh.x, sh.y, sh.R, sh.R * 0.7, 0, 0, 6.29); g.fill();
      g.globalAlpha = 0.7 * a; g.strokeStyle = '#f8d048'; g.lineWidth = 0.5;
      g.beginPath(); g.ellipse(sh.x, sh.y, sh.R, sh.R * 0.7, 0, 0, 6.29); g.stroke();
      g.globalAlpha = 1;
    }
    for (const q of st.parts) { // iskry, dym a úlomky v jemnej mriežke (pol bodu)
      g.globalAlpha = Math.min(1, q.life / q.max * 2);
      fpx(q.x, q.y, q.col);
    }
    g.globalAlpha = 1;
    for (const t of st.texts) pxText(g, t.s, Math.round(t.x - t.s.length * 2), Math.round(t.y), '#f8d048');
    present();
  }

  // ---------------- UI ----------------
  let bannerTimer = 0;
  function banner(txt) {
    const b = $('banner');
    b.textContent = txt; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('show'), 1800);
  }
  let hintTimer = 0;
  function hint(txt) {
    const h = $('hint'); h.textContent = txt; h.hidden = false;
    clearTimeout(hintTimer); hintTimer = setTimeout(() => { h.hidden = true; }, 4500);
  }
  let toastTimer = 0;
  function toast(txt) {
    const t = $('toast'); t.textContent = txt; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
  }

  function updateHud() {
    $('waveTxt').textContent = isAssault() ? 'Útok na hrad' : st.endless ? 'Vlna ' + Math.max(1, st.phase === 'build' ? st.wave + 1 : st.wave) : 'Vlna ' + Math.min(missionWaves(st.mission), Math.max(1, st.phase === 'build' ? st.wave + 1 : st.wave)) + '/' + missionWaves(st.mission);
    $('goldTxt').textContent = st.gold;
    const gi = $('hud-gold').querySelector('img'), gsrc = isAssault() ? ICONS.chest : ICONS.coin; // pri útoku zlatky z truhlice
    if (gsrc && gi.getAttribute('src') !== gsrc) gi.src = gsrc;
    const keep = isAssault() && st.camp ? st.camp.parts.find(o => o.role === 'keep') : null; // pri útoku pruh ukazuje srdce hradu
    $('hud-wall').style.display = keep ? '' : 'none'; // zdravie radnice je pod radnicou na bojisku (skrytý pruh nesmie zväčšiť riadok – pásik vlny je vysoký ako kolónky vlny a zlatiek)
    $('hud-boss').style.gridArea = ''; // zdravie bossa vždy v druhom riadku (pod pásikom vlny) – keď pásik vlny zmizne, nepreskočí vyššie
    const r = keep ? Math.max(0, keep.hp / keep.max) : Math.max(0, st.hallHp / hallMax());
    $('hallFill').style.width = (r * 100) + '%';
    $('hallFill').className = r < 0.3 ? 'low' : '';
    $('hallTxt').textContent = keep ? 'Srdce hradu ' + Math.max(0, Math.ceil(keep.hp)) + '\u00a0/\u00a0' + Math.ceil(keep.max) : hallName() + ' ' + Math.max(0, Math.ceil(st.hallHp)) + '\u00a0/\u00a0' + hallMax();
    $('kingLvl').textContent = kingMeta.lvl;
    const hk = $('hud-king'), bld = st.phase === 'build' && !isAssault();
    hk.classList.toggle('tap', bld);
    hk.classList.toggle('neon', false); // v hre sa hrdina len vymieňa – vylepšuje sa na mape (tam svieti ponuka hrdinov)
    $('xpFill').style.width = (kingMeta.lvl >= KING_MAX_LVL ? 100 : Math.min(100, kingMeta.xp / kingXpNeed(kingMeta.lvl) * 100)) + '%';
  }

  // tlačidlá stavania na hracej ploche: viditeľné spolu so stavebným panelom; Do boja v strede viditeľného bojiska
  // (ak by zasahovalo do stavebnej zóny, posunie sa nad ňu), Späť a Opraviť všetko vpravo nad zónou; zóna sa berie pri hrade 5. úrovne,
  // aby tlačidlá neskákali, keď hráč hrad vylepší
  function placeBuildBtns() {
    const bb = $('buildBtns'), on = !$('build').hidden && st.phase === 'build';
    if (bb.hidden === on) bb.hidden = !on;
    if (!on) return;
    const hud = $('hud'), top = hud && !hud.hidden ? hud.getBoundingClientRect().bottom - $('game').getBoundingClientRect().top + 8 : 60;
    const bot = $('game').clientHeight - $('build').offsetHeight - 10, mid = (top + bot) / 2;
    const zone = (tileY(G.rows - ZONE_MAX_ROWS) - camY) * S / DPR; // horná hrana stavebnej zóny hradu najvyššej úrovne – tlačidlá stoja na rovnakom mieste pri každej úrovni hradu
    let y = mid - 74;
    if (zone < y + 110) y = Math.max(top, zone - 110);         // vysoko nad zónou, aby nezavadzalo pri stavaní
    $('nextWave').style.top = Math.round(y) + 'px';
    // Späť a Opraviť všetko: nad hornou hranou stavebnej zóny (dve okrúhle tlačidlá s cenou ≈ 130 bodov), nezakrývajú stavebnú plochu
    $('sideBtns').style.top = Math.round(Math.max(top, Math.min(mid - 58, zone - 136))) + 'px';
  }
  // čas (s) do vstupu posledného nepriateľa vlny: do najbližšieho + rozostupy všetkých ďalších vo fronte
  const spawnLeft = () => st.spawnQ.length ? Math.max(0, st.spawnT) + st.spawnQ.slice(1).reduce((t, q) => t + (q.gap || 0), 0) : 0;
  // pásik vlny: plný na začiatku vlny, plynule ubúda a zmizne, keď na bojisko vstúpi posledný nepriateľ (pri útoku na hrad nie je)
  const foesShown = () => st.phase === 'battle' && !isAssault() && st.waveSpan > 0 && st.spawnQ.length > 0;
  function foesTick() {
    // údaj o vlne a pásik v jednej kolónke, ktorá sa nezatvára: keď vlna nepribúda (stavanie, posledný nepriateľ už vstúpil), pásik je prázdny
    const wide = !isAssault(), box = $('foesBar');
    if (box.hidden === wide) { box.hidden = !wide; $('hud-wave').classList.toggle('foes', wide); }
    if (!wide) return;
    const w = foesShown() ? Math.round(Math.min(1, spawnLeft() / st.waveSpan) * 1000) / 10 + '%' : '0%';
    if ($('foesFill').style.width !== w) $('foesFill').style.width = w;
  }
  // schopnosť práve dosiahla ďalšiu úroveň: jej ikonka poskočí, rozbehnú sa od nej zlaté kruhy a iskry a stúpa šípka (jemné body, bez textu);
  // kým má schopnosť nevybraté vylepšenie, ostane na ikonke malá zlatá šípka (trieda pend v hudTick)
  function spellLevelFx(id) {
    const b = document.querySelector('.spell[data-spell="' + id + '"]'); if (!b || b.hidden) return;
    const old = b.querySelector('.lvFx'); if (old) old.remove();
    const N = 120, C = N / 2, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = cv.height = N; cv.className = 'lvFx'; b.appendChild(cv);
    if (b.animate) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)', offset: 0.18 }, { transform: 'scale(.96)', offset: 0.36 }, { transform: 'scale(1.12)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 900, easing: 'ease-out' });
    const COL = ['#ffffff', '#fff7c8', '#f8d048', '#d89a24'], sp = Array.from({ length: 34 }, (_, k) => ({ a: k / 34 * 6.283 + Math.random() * 0.15, v: 20 + Math.random() * 16, d: Math.random() * 0.25, c: k % 4, s: k % 3 ? 1 : 2 }));
    const t0 = performance.now(), DUR = 2.2;
    const dot = (px, py, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(px), Math.round(py), w, h); };
    const frame = now => {
      const t = Math.max(0, (now - t0) / 1000); x.clearRect(0, 0, N, N);
      if (t >= DUR || !b.isConnected) { cv.remove(); return; }
      for (const w of [0, 0.35, 0.9]) { // kruhy sa rozbiehajú od okraja ikonky
        const p = (t - w) / 0.75; if (p <= 0 || p >= 1) continue;
        const r = 25 + 27 * (1 - (1 - p) * (1 - p)), n = Math.round(r * 7);
        for (let k = 0; k < n; k++) { const a = k / n * 6.283; x.globalAlpha = (1 - p) * 0.95; dot(C + Math.cos(a) * r, C + Math.sin(a) * r, 1, 1, '#fff7c8'); x.globalAlpha = (1 - p) * 0.6; dot(C + Math.cos(a) * (r - 1), C + Math.sin(a) * (r - 1), 1, 1, '#f8d048'); dot(C + Math.cos(a) * (r - 2), C + Math.sin(a) * (r - 2), 1, 1, '#d89a24'); }
      }
      for (const q of sp) for (const w of [0, 0.9]) { // iskry
        const p = (t - q.d - w) / 0.9; if (p <= 0 || p >= 1) continue;
        const r = 24 + q.v * (1 - (1 - p) * (1 - p)); x.globalAlpha = 1 - p; dot(C + Math.cos(q.a + w) * r, C + Math.sin(q.a + w) * r + p * p * 6, q.s, q.s, COL[q.c]);
      }
      const p = Math.min(1, t / 0.5), y0 = C + 12 - 14 * (1 - (1 - p) * (1 - p)) - Math.max(0, t - 1.5) * 16; // šípka nahor cez ikonku
      x.globalAlpha = Math.min(1, t * 5, (DUR - t) / 0.6);
      for (const [o, c] of [[1, '#1c140e'], [0, null]]) for (let j = -o; j < 20 + o; j++) { const w = j < 11 ? Math.min(10, j + 1) : 4; dot(C - w - o, y0 + j, w * 2 + o * 2, 1, c || (j < 3 ? '#ffffff' : j < 9 ? '#fff0a0' : j < 11 ? '#f8d048' : j < 17 ? '#f0c040' : '#d89a24')); }
      x.globalAlpha = 1; requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function hudTick() {
    placeBuildBtns();
    foesTick();
    const k = st.king, kp = $('hud-king');
    if (k) {
      const r = k.dead ? 0 : Math.max(0, k.hp / kingMax());
      $('kingFill').style.width = (r * 100) + '%';
      kp.classList.toggle('dead', !!k.dead);
      kp.classList.toggle('hurt', !k.dead && r < 0.35 && st.phase === 'battle');
    }
    for (const [id, cd, max] of [['warcry', st.cryCd, ABIL.warcry.cd]]) {
      const el = $(id + 'Btn');
      el.hidden = !has(id);
      const pp = cd > 0 ? 1 - cd / max : 1;
      el.style.setProperty('--p', (pp * 100) + '%');
      el.classList.toggle('ready', pp >= 1 && kingUp());
      el.classList.toggle('dead', !kingUp());
    }
    if (st.spellSel && !kingUp()) st.spellSel = null;
    for (const b of document.querySelectorAll('.spell')) {
      const id = b.dataset.spell, sp = SPELLS[id], cd = st[sp.cdKey] || 0;
      b.hidden = !spellOn(id);
      const p = cd > 0 ? 1 - cd / spellMax(id) : 1;
      b.style.setProperty('--p', (p * 100) + '%');
      if (!b.hidden) { const l = abilLvl(id), mx = l >= ABIL_MAX, u = mx ? 1 : Math.max(0, Math.min(1, ((kingMeta.use[id] || 0) - abilUsesTo(l)) / abilNeed(l))); b.style.setProperty('--u', (u * 100) + '%'); b.classList.toggle('upNext', !mx && u >= 0.75); b.dataset.lv = l; b.classList.toggle('pend', abilPending(id) > 0); } // postup k ďalšej úrovni schopnosti
      b.classList.toggle('ready', p >= 1 && st.spellSel !== id && kingUp());
      b.classList.toggle('dead', !kingUp());
      b.classList.toggle('sel', st.spellSel === id);
    }
    const bb = $('hud-boss'), B = st.boss;
    if (B && !B.dead && st.phase === 'battle') {
      bb.hidden = false;
      $('bossFill').style.width = (Math.max(0, B.hp / B.max) * 100) + '%';
      $('bossTxt').textContent = bossName(B.d) + ' ' + Math.max(0, Math.ceil(B.hp)) + '\u00a0/\u00a0' + Math.ceil(B.max);
    } else bb.hidden = true;
  }

  const ICONS = {};
  const heroIcon = id => ICONS['hero_' + id] || ICONS.king;
  // portrét nasadeného hrdinu v HUD a na karte Hrdinovia
  function syncHeroIcons() {
    $('kingIcon').src = heroIcon(st.hero); $('icoHero').src = heroIcon(st.hero);
    $('hud-king').title = heroName() + (ownedHeroes().length > 1 ? ' – ťukni pred vlnou a vymeň hrdinu' : '');
  }
  // ikony stavieb hráča v podobe jeho rasy (prekreslia sa pri zmene rasy pozície)
  // ikona stavby: jemná kresba z PixelLabu v jej vlastných pixeloch (natiahnutá 1,5× pôsobila hrubo), stará kresba 3×
  const sprIcon = spr => spr.hd ? spriteURL({ c: spr.c, w: spr.c.width, h: spr.c.height }, 1) : spriteURL(spr, 3);
  function buildingIcons() {
    // obrázok v podobe, v akej sa stavba postaví (smolná veža na 2. úrovni, ohnivá na 3.) – nie vždy 1. úroveň
    for (const k of ['tower', 'barracks', 'mage', 'mageIce', 'pitch', 'icetower', 'ballista', 'mine', 'chapel', 'workshop', 'range', 'stables', 'armory', 'falconry']) ICONS[k] = sprIcon(k === 'ballista' && isNordic() && NSPR.ballistaIcon || bsprOf(k, resMin(k === 'mageIce' ? 'mage' : k)));
    ICONS.pit = sprIcon(BSPR.pit);
    for (const k of ['firepit', 'beartrap']) ICONS[k] = BSPR[k].hd ? sprIcon(BSPR[k]) : spriteURL(BSPR[k], 3);
    ICONS.stake = spriteURL(BSPR.stake, 3);
    ICONS.wall = spriteURL(wallsOf()[0][10], 3);
    ICONS.gate = spriteURL(BUILD_RACE === 'orc' ? OBSPR.gateIcon : PLAY_RACE === 'elf' && ESPR.gateIcon ? ESPR.gateIcon : isNordic() && NSPR.gateArt ? NSPR.gateArt[0] : BSPR.gateIcon, 3);
    ICONS.hall = spriteURL(bsprOf('hall', 3), 2);
  }
  // ---- rasa hráča: podoba a názvy jeho stavieb (logika ostáva rovnaká, menia sa len obrázky a mená) ----
  const HUMAN_NAMES = {};
  for (const k in BUILD) HUMAN_NAMES[k] = { name: BUILD[k].name, short: BUILD[k].short, desc: BUILD[k].desc };
  const UNDEAD_NAMES = { // nemŕtvi: vlastné mená len pre vlastné stavby (ostatné zatiaľ ľudské)
    paving: { name: 'Popraskané platne', short: 'Platne', desc: 'Tmavé náhrobné platne, na niektorých ešte svieti runa – dajú sa položiť aj pod budovy. Ďalší ťuk ich zoberie späť' },
    tower: { name: 'Strážna veža', short: 'Veža', desc: 'Z opustenej veže lietajú šípy na hordu v dosahu' },
    ballista: { name: 'Kostnica', short: 'Kostnica', desc: 'Premení zem okolo hradu na mŕtvu – kto na nej padne, vstane ako slabý kostlivec a zdrží hordu. Nevylepšuje sa' },
    mage: { name: 'Zvonica smrti', short: 'Zvonica', desc: 'Zvon vyšle vlnu strachu – nepriatelia v dosahu cúvnu a chvíľu stoja; zraní len málo' },
    stables: { name: 'Kostené stajne', short: 'Stajne', desc: 'Vysiela kostených jazdcov – prvý úder po rozbehu zaženie nepriateľov okolo na útek' },
    mine: { name: 'Opustená štôlňa', short: 'Štôlňa', desc: 'Po každej prežitej vlne z nej prinesú zlato' },
    workshop: { name: 'Hrobárska dielňa', short: 'Dielňa', desc: 'Vyšle remeselníka, ktorý chodí opravovať poškodené budovy' },
    chapel: { name: 'Krypta nekromanta', short: 'Krypta', desc: 'Vyšle nekromanta, ktorý chodí za vojskom a z padlých – nepriateľov aj vlastných vojakov – dvíha kostlivcov' },
    barracks: { name: 'Čierne mauzóleum', short: 'Mauzóleum', desc: 'Z hrobky vychádzajú prízrační rytieri alebo čierni kopijníci. Kto z nich padne, o chvíľu z neho vyletí duch a vrazí do najbližšieho nepriateľa' },
    range: { name: 'Kostená strelnica', short: 'Strelnica', desc: 'Vysiela kostlivcov s lukmi, ktorí sa držia za rytiermi a strieľajú z diaľky' },
    falconry: { name: 'Kolumbárium', short: 'Duchovia', desc: 'Z výklenkov vylietajú duchovia – letia ponad hradby a lovia netopiere, šamanov a podkopníkov; strelci ich ľahko zostrelia' },
    pitch: { name: 'Duchová veža', short: 'Duch', desc: 'Okná veže zablysnú a o chvíľu duchovia vysajú nepriateľovi život – nič neletí, nedá sa uhnúť' },
  };
  const wunit = type => isDesert() && type === 'archer' ? Object.assign({}, WUNIT[type], { name: 'Puškár' }) : WUNIT[type]; // strelec na hradbe: za púštnych puškár
  const ELF_NAMES = { // elfovia: vlastné mená len pre vlastné stavby
    paving: { name: 'Machová dlažba', short: 'Dlažba', desc: 'Oblé svetlé kamene, medzi ktorými rastie mach a drobné kvietky – dajú sa položiť aj pod budovy. Ďalší ťuk ich zoberie späť' },
    barracks: { desc: 'Posiela listových strážcov proti horde. Od 7. misie môžu namiesto nich vychádzať glejvári, ktorí sekajú viacerých naraz (prepína sa v ponuke)' },
    range: { desc: 'Vysiela elfských lukostrelcov – držia sa za strážcami, dostrelia najďalej zo všetkých rás a každý tretí výstrel sú dva šípy' },
    stables: { desc: 'Vysiela jazdcov na jeleňoch – rýchlo obídu líniu a idú po strelcoch a šamanoch. Prvý bod kopijou po rozbehu nepriateľa odhodí' },
    falconry: { name: 'Hniezdo svetlušiek', short: 'Hniezdo', desc: 'Vypúšťa roje fialových svetlušiek – letia ponad hradby a lovia letcov, šamanov a podkopníkov. Každý tretí zásah nepriateľa na chvíľu uspí; strelci ich ľahko zostrelia' },
    chapel: { name: 'Kvetinová svätyňa', short: 'Svätyňa', desc: 'Vyšle druidku, ktorá chodí za strážcami a hrdinom. Pri zranenom zasadí kvet a zem okolo neho sa na chvíľu premení na elfskú – kto na nej stojí, lieči sa' },
    workshop: { name: 'Dielňa drevíkov', short: 'Dielňa', desc: 'Vyšle drevíka – oživený brezový peň s kladivom, ktorý chodí opravovať poškodené budovy' },
    tower: { name: 'Strážna veža', short: 'Veža', desc: 'Z galérie pod listovou strechou lietajú šípy na hordu v dosahu' },
    pitch: { name: 'Koreňová veža', short: 'Korene', desc: 'Pod hordou v dosahu vyrazia zo zeme konáre – kto sa cez ne prediera, ide polovičnou rýchlosťou. Letcov nezachytia' },
    mage: { name: 'Svetlušková veža', short: 'Svetlušky', desc: 'Roj svetlušiek obletí skupinu nepriateľov aj letcov, páli ju a označí – označení dostávajú o 20 % väčšie poškodenie od všetkého' },
    ballista: { name: 'Veža jari', short: 'Jar', desc: 'Zem okolo nej zozelenie a rozkvitne – vojaci a hrdina sa na nej sami liečia. Keď ju nepriateľ zbúra, tlaková vlna zraní všetkých v okolí. Najviac jedna, nevylepšuje sa' },
  };
  const NORDIC_NAMES = { // trpaslíci: vlastné mená len pre vlastné stavby
    paving: { name: 'Kovaná dlažba', short: 'Dlažba', desc: 'Presne tesané žulové platne s medenými ozdobami, sem-tam s runou – dajú sa položiť aj pod budovy. Ďalší ťuk ich zoberie späť' },
    barracks: { name: 'Sieň štítonošov', short: 'Kasárne', desc: 'Posiela štítonošov proti horde – šípy im uberú len polovicu. Od 7. misie môžu namiesto nich vychádzať berserkeri: čím sú zranenejší, tým rýchlejšie sekajú (prepína sa v ponuke)' },
    stables: { name: 'Stajne baranov', short: 'Stajne', desc: 'Vysiela jazdcov na baranoch – pomalší než kone, no odolní. Obídu líniu, idú po strelcoch a šamanoch a náraz po rozbehu nepriateľov omráči' },
    falconry: { name: 'Dielňa vrtuľníkov', short: 'Vrtuľníky', desc: 'Vypúšťa vrtuľníky – pomaly preletia ponad hradby a zhadzujú bomby, ktoré zrania celú skupinu na zemi; strelci ich zostrelia' },
    chapel: { name: 'Kuchyňa', short: 'Kuchyňa', desc: 'Vyšle kuchára s kotlom. Zraneným podáva horúcu polievku – vylieči ich a najedení aj ich susedia chvíľu rýchlejšie útočia' },
    workshop: { name: 'Kováčska vyhňa', short: 'Vyhňa', desc: 'Vyšle kováča, ktorý chodí opravovať poškodené budovy. Opravovaná stavba je chvíľu spevnená a dostane o 30 % menej poškodenia' },
    range: { name: 'Strelnica kuší', short: 'Strelnica', desc: 'Vysiela kušostrelcov – držia sa za štítonošmi, strieľajú pomalšie, no silná strela preletí aj do druhého nepriateľa' },
    tower: { name: 'Kušová veža', short: 'Kuše', desc: 'Ťažké strely z kuší prebodnú nepriateľa a zasiahnu ešte jedného za ním. Strieľa pomalšie, ale silnejšie' },
    pitch: { name: 'Taviaca veža', short: 'Tavba', desc: 'Vyleje roztavený kov na najhustejšiu skupinu, na zemi ostane žeravá mláka – kto v nej stojí, horí. Letcov nezasiahne' },
    ballista: { name: 'Veľké delo', short: 'Delo', desc: 'Otočné delo vystrelí z veľkej diaľky výbušnú guľu do najhustejšej skupiny, obrov a bossov zraní ešte viac. Nabíja sa dlho. Najviac jedno, nevylepšuje sa' },
    mage: { name: 'Runová veža', short: 'Runy', desc: 'Runy otrasú zemou okolo veže – zrania a omráčia všetkých nepriateľov na zemi naraz. Letcov nezasiahne' },
  };
  const DESERT_NAMES = { // púštni: vlastné názvy len tam, kde sa stavba líši
    barracks: { desc: 'Posiela púštnych bojovníkov proti horde, od 7. misie môžu namiesto nich vychádzať dvojčepeľníci (prepína sa v ponuke)' },
    chapel: { name: 'Chrám uzdravenia', short: 'Chrám', desc: 'Vyšle kňaza, ktorý chodí za bojovníkmi a hrdinom a lieči ich' },
    falconry: { name: 'Pavúčie hniezdo', short: 'Pavúky', desc: 'Zo zaborenej svätyne vybiehajú malé rýchle pavúky – obídu líniu a idú po strelcoch a šamanoch' },
    range: { name: 'Strelnica', short: 'Strelnica', desc: 'Vysiela puškárov, ktorí sa držia za bojovníkmi a strieľajú z diaľky' },
    tower: { name: 'Strážna veža', short: 'Veža', desc: 'Z veže lietajú šípy na hordu v dosahu' },
    ballista: { name: 'Zrkadlová veža', short: 'Zrkadlo', desc: 'Zlaté zrkadlo vrhá lúč slnka na najsilnejšieho nepriateľa v dosahu – čím dlhšie naň svieti, tým viac berie. Nevylepšuje sa' },
    pitch: { name: 'Hadia veža', short: 'Kobra', desc: 'Zlatá kobra pľuje jed – jed sa na nepriateľovi hromadí a pomaly ho zabíja, najlepšia na silných nepriateľov' },
    mage: { name: 'Obelisk života', short: 'Obelisk', desc: 'Neútočí – lieči vojakov a hrdinu v okolí a pomaly opravuje blízke hradby a stavby' },
    stables: { name: 'Stajne', short: 'Stajne', desc: 'Vysiela jazdcov s puškami na chlpatých zveroch – rýchlo obídu líniu a z pušky strieľajú po strelcoch a šamanoch' },
    mine: { name: 'Pieskovcová baňa', short: 'Baňa', desc: 'Po každej prežitej vlne z nej prinesú zlato' },
    paving: { name: 'Pieskovcová dlažba', short: 'Pieskovec', desc: 'Veľké kvádre z pieskovca so škárami zanesenými pieskom – dajú sa položiť aj pod budovy. Ďalší ťuk ich zoberie späť' },
  };
  const ORC_NAMES = {
    wall:     { name: 'Drevená hradba',    short: 'Hradba',    desc: 'Zatarasí cestu – ľudia ju musia rozbiť alebo obísť. Vylepšením pribudnú kostené hroty a železné pláty' },
    paving:   { name: 'Doskový chodník',   short: 'Dosky',     desc: 'Hrubé dosky pribité železnými klincami – dajú sa položiť aj pod budovy. Ďalší ťuk ich zoberie späť' },
    tower:    { name: 'Orkská veža',       short: 'Veža',      desc: 'Goblin z veže strieľa na ľudí v dosahu' },
    barracks: { name: 'Orkský barak',      short: 'Barak',     desc: 'Posiela orkov proti ľuďom' },
    range:    { name: 'Goblinská strelnica', short: 'Strelnica', desc: 'Vysiela goblinov s lukmi, ktorí sa držia za orkmi a strieľajú z diaľky' },
    stables:  { name: 'Vlčia ohrada',      short: 'Ohrada',    desc: 'Vysiela vlčích jazdcov – rýchlo obídu líniu a idú po strelcoch' },
    falconry: { name: 'Netopierí brloh',   short: 'Netopiere', desc: 'Vypúšťa netopiere – letia ponad hradby a lovia slabé ciele; strelci ich ľahko zostrelia' },
    armory:   { name: 'Jama surovcov',     short: 'Jama',      desc: 'Vysiela surovcov – silných bijcov proti jazde' },
    mage:     { name: 'Ohnivý totem',      short: 'Totem',     desc: 'Šamanský oheň zasiahne celú skupinu' },
    icetower: { name: 'Jedový kotol',      short: 'Kotol',     desc: 'Vrhá jed – otrávi a spomalí zasiahnutých, na zemi nechá jedovatú mláku' },
    ballista: { name: 'Trebuchet',         short: 'Trebuchet', desc: 'Pevný vrhač – z veľkej diaľky hádže obrovské balvany do celej skupiny, nabíja sa však dlho. Nevylepšuje sa' },
    chapel:   { name: 'Šamanský stan',     short: 'Stan',      desc: 'Vyšle šamana, ktorý chodí za orkmi a náčelníkom a lieči ich' },
    workshop: { name: 'Opravárska chatrč', short: 'Chatrč',    desc: 'Vyšle goblina, ktorý chodí opravovať poškodené budovy' },
  };
  const HUMAN_UNITS = { king: { name: HEROES.king.name, spr: HEROES.king.spr, desc: HEROES.king.desc, powers: HEROES.king.powers.slice() },
    kt: Object.fromEntries(Object.entries(KTYPES).map(([k, v]) => [k, v.name])), plural: Object.assign({}, UNIT_PLURAL) };
  const ORC_UNITS = { king: { name: 'Náčelník', spr: 'chief', desc: 'Surový vodca hordy, sekerou zasiahne celú skupinu.', powers: ['rage', 'roar', 'axe'] },
    kt: { knight: 'Ork', spear: 'Surovec', rider: 'Vlčí jazdec', gob: 'Goblin' }, plural: { knight: 'Orkovia', rider: 'Vlčí jazdci', spear: 'Surovci', gob: 'Goblini' } };
  const UNDEAD_UNITS = { king: { name: 'Hrobový kráľ', spr: 'uking', desc: 'Padlý kráľ vstal z hrobky, obojručným mečom zasiahne celú skupinu.', powers: ['curse', 'guard', 'dread'] }, kt: Object.assign({}, HUMAN_UNITS.kt, { knight: 'Prízračný rytier', spear: 'Čierny kopijník', rider: 'Kostený jazdec' }), plural: Object.assign({}, HUMAN_UNITS.plural, { knight: 'Prízrační rytieri', spear: 'Čierni kopijníci', rider: 'Kostení jazdci' }) }; // kliatby, oživovanie, strach
  const DESERT_UNITS = { king: { name: 'Vodca karavány', spr: typeof DKING_ART !== 'undefined' ? 'dking' : 'king', desc: 'Vodca kočovných kmeňov púšte, zlatým chopešom zasiahne celú skupinu.', powers: ['sand', 'bless', 'wrath'] }, // vlastná kresba z PixelLabu (dking-art.js) a vlastné schopnosti
    kt: Object.assign({}, HUMAN_UNITS.kt, { knight: 'Púštny bojovník', spear: 'Dvojčepeľník', rider: 'Jazdec s puškou' }), plural: Object.assign({}, HUMAN_UNITS.plural, { knight: 'Púštni bojovníci', spear: 'Dvojčepeľníci', rider: 'Jazdci s puškami' }) };
  const ELF_UNITS = { king: Object.assign({}, HUMAN_UNITS.king, { name: 'Elfský kráľ', spr: typeof EKING_ART !== 'undefined' ? 'eking' : 'king', desc: 'Vládca pralesa, dlhým elfským mečom zasiahne celú skupinu.', powers: ['gale', 'moon', 'rebirth'] }), kt: Object.assign({}, HUMAN_UNITS.kt, { knight: 'Listový strážca', spear: 'Glejvár', rider: 'Jazdec na jeleňovi' }), plural: Object.assign({}, HUMAN_UNITS.plural, { knight: 'Strážcovia', spear: 'Glejvári' }) }; // ostatné zatiaľ ľudské jednotky v zelenom
  const NORDIC_UNITS = { king: Object.assign({}, HUMAN_UNITS.king, { name: 'Trpasličí kráľ', desc: 'Vládca podhorskej ríše, mečom zasiahne celú skupinu.' }), kt: Object.assign({}, HUMAN_UNITS.kt, { knight: 'Štítonoš', spear: 'Berserker', rider: 'Jazdec na baranovi' }), plural: Object.assign({}, HUMAN_UNITS.plural, { knight: 'Štítonoši', spear: 'Berserkeri' }) }; // ostatné zatiaľ ľudské jednotky vo fialovom
  let previewRace = null;
  // novinky misie v rase hráča (za orkov iné poradie veží a orkské mená stavieb)
  const unlockName = u => (BUILD[u.id] && (BUILD_RACE === 'orc' || (isUndead() && UNDEAD_NAMES[u.id]))) ? BUILD[u.id].name : u.name;
  function applyRace() {
    BUILD_RACE = isOrc() ? 'orc' : 'human';
    PLAY_RACE = isUndead() ? 'undead' : isDesert() ? 'desert' : isElf() ? 'elf' : isNordic() ? 'nordic' : BUILD_RACE;
    UNLOCK_RACE = BUILD_RACE;
    if (LANDS[0].race !== landRace()) { // vlastné územie rasy ide prvé; mapa sa otvorí na ňom (loadSlot potom vyberie územie podľa postupu)
      orderLands(landRace()); worldMis = null; worldGeom = null; swarmOrd = null;
      for (const k in islandCache) delete islandCache[k];
      if (island) setLand(LANDS[0].id);
    }
    document.body.classList.toggle('orcs', isOrc()); // rozhranie v rase hráča (napr. oranžový neón noviniek)
    document.body.classList.toggle('undead', isUndead()); // nemŕtvi: tyrkysové okná a neón
    document.body.classList.toggle('desert', isDesert()); // púštni: žlté okná a neón
    document.body.classList.toggle('desert', isDesert());
    document.body.classList.toggle('elf', isElf()); // elfovia: zelené okná a neón
    document.body.classList.toggle('nordic', isNordic()); // trpaslíci: ľadovo biele okná a neón
    const U = isOrc() ? ORC_UNITS : isUndead() ? UNDEAD_UNITS : isDesert() ? DESERT_UNITS : isElf() ? ELF_UNITS : isNordic() ? NORDIC_UNITS : HUMAN_UNITS;
    Object.assign(HEROES.king, U.king);
    for (const k in KTYPES) KTYPES[k].name = U.kt[k];
    Object.assign(UNIT_PLURAL, U.plural);
    if (st.hero && !ownsHero(st.hero)) setActiveHero('king');
    for (const k in BUILD) Object.assign(BUILD[k], HUMAN_NAMES[k], BUILD_RACE === 'orc' ? ORC_NAMES[k] : null, isUndead() ? UNDEAD_NAMES[k] : null, isDesert() ? DESERT_NAMES[k] : null, isElf() ? ELF_NAMES[k] : null, isNordic() ? NORDIC_NAMES[k] : null);
    if (previewRace !== PLAY_RACE) { for (const k in previewCache) delete previewCache[k]; previewRace = PLAY_RACE; }
    if (ICONS.tower) { buildingIcons(); unitIcons(); syncHeroIcons(); }
  }
  // sprite orezaný na obrys (ikony obliehacích strojov: šikmý pohľad spredu z 3D modelu)
  const trimCache = new WeakMap();
  function trimmed(spr) {
    if (trimCache.has(spr)) return trimCache.get(spr);
    const r = trimmedRaw(spr); trimCache.set(spr, r); return r;
  }
  function trimmedRaw(spr) {
    const { w, h } = spr, d = spr.c.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cut = src => { const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(src, -x0, -y0); return c; };
    return { c: cut(spr.c), sil: cut(spr.sil), w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  // ikony jednotiek a hrdinu podľa rasy (portrét = hlava a ramená zozadu, orezané z 8-smerovej sady)
  const portraitCache = new Map();
  // portrét hrdinu: pohľad zo smeru juhovýchod (všade rovnaký), štvorec n pixelov plátna okolo stredu postavy od temena;
  // jemná kresba (PixelLab) 2×, stará kresba 3×; sada je kľúčom vyrovnávacej pamäte
  function heroPortrait(set, n) {
    const fr = set[1].idle, hit = portraitCache.get(set);
    if (hit && hit.key === n) return hit.url;
    const url = hdPortrait(fr, fr.hd ? 30 : n, fr.hd ? 2 : 3); portraitCache.set(set, { key: n, url }); return url;
  }
  function hdPortrait(fr, n, sc) {
    const W = fr.c.width, H = fr.c.height, d = fr.px ? fr.px.data : fr.c.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, x1 = -1, y0 = H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
    const c = document.createElement('canvas'); c.width = n; c.height = n;
    c.getContext('2d').drawImage(fr.c, Math.round((x0 + x1) / 2 - n / 2), y0 - 1, n, n, 0, 0, n, n);
    return spriteURL({ c, w: n, h: n }, sc || 2);
  }
  // ikona jednotky: nová kresba z PixelLabu (jemná, státie tvárou k nám, orezané na postavu, 2× jej pixely), inak stará kresba 3×
  function unitIcon(k) {
    const s8 = SPR[raceSpr(k) + '8'], f = s8 && s8[2].idle;
    if (f && !f.hd) return spriteURL(trimmed(f), 3); // sada v 8 smeroch bez jemnej kresby – tá istá postava ako na bojisku (nie stará kresba)
    if (!f) return SPR[raceSpr(k)] ? spriteURL(SPR[raceSpr(k)][0], 3) : ICONS['u_' + k];
    const c = f.c, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1; t.getContext('2d').drawImage(c, -x0, -y0);
    return spriteURL({ c: t, w: t.width, h: t.height }, 2);
  }
  function unitIcons() {
    const sp = k => (SPR[raceSpr(k)] || SPR[k])[0]; // púštne sady majú len 8 smerov (bez starej kresby)
    ICONS.u_knight = unitIcon('soldier'); ICONS.u_footArcher = unitIcon('footArcher');
    ICONS.u_archer = ICONS.u_footArcher; ICONS.u_crossbow = spriteURL(sp('knight'), 3); // lukostrelec (vojsko aj na hradbách) = ten istý z PixelLabu ako na bojisku
    ICONS.u_spear = unitIcon('spear'); ICONS.u_gob = unitIcon('gobknife'); ICONS.u_rider = unitIcon('rider'); ICONS.u_monk = unitIcon('monk'); ICONS.u_craft = unitIcon('craft'); // aj oddiely pri útoku na hrad
    ICONS.u_falcon = isElf() ? swarmIcon() : isOrc() ? unitIcon('bat') : unitIcon('falcon'); // netopier (bat-art.js) či sokol z PixelLabu // sokol z PixelLabu
    for (const k of ['siegeRam', 'siegeCat']) { const sp = SPR[raceSpr(k) + "8"][1].idle; ICONS['u_' + k] = sp.hd ? spriteURL(trimmed({ c: sp.c, sil: sp.sil, w: sp.c.width, h: sp.c.height }), 1) : spriteURL(trimmed(sp), 2); } // jemná kresba v jej rozlíšení
    const hs = k => SPR[(isElf() ? elfSprKey(k) : isNordic() ? nordicSprKey(k) : k) + '8']; // elfovia: portréty hrdinov v zelenom
    ICONS.king = ICONS.hero_king = heroPortrait(hs(HEROES.king.spr) || SPR.king8, 18);
    if (SPR.paladin8) ICONS.hero_paladin = heroPortrait(hs('paladin'), 20);
    if (SPR.sorc8) ICONS.hero_sorc = heroPortrait(hs('sorc'), 20);
    ICONS.paving = spriteURL({ c: paveAt(0, 0), w: T, h: T }, 3); // kamenná dlažba či orkské dosky
    ICONS.hedge = sprIcon(BSPR.hedge); ICONS.mud = spriteURL(BSPR.mud, 3);
    // ikony nepriateľov (novinky na mape, úspechy): za orkov ľudské jednotky
    for (const k of ['orc', 'garcher', 'bat', 'spider', 'ram', 'shaman', 'sapper', 'orcKing', 'bear', 'wolf', 'giantRam', 'mammoth', 'drone', 'spitter', 'swarm', 'shieldb', 'burrow', 'acidbomb']) {
      if (k === 'spider' && !isDesert()) continue; // pavúky sa predstavujú len na ostrove púštnych
      const f = ENEMY[k].swarm || ['drone', 'spitter', 'shieldb', 'burrow', 'acidbomb'].includes(k) ? ENEMY[k].spr : k === 'spider' ? 'dspider' : foeSpr(k), big = k === 'orcKing' || ENEMY[k].giant;
      // tá istá kresba ako na bojisku: sada v 8 smeroch (pohľad zo juhovýchodu), stará kresba len ak sada nie je
      const s8 = SPR[f + '8'], fr = s8 && s8[ENEMY[k].fly ? 2 : 1] && s8[ENEMY[k].fly ? 2 : 1].idle; // letec (sokol) spredu, inak je z boku len čiarka
      ICONS['e_' + k] = f === 'bat' && SPR.bat8 ? unitIcon('bat')
        : fr ? (fr.hd ? spriteURL(trimmed({ c: fr.c, sil: fr.sil || fr.c, w: fr.c.width, h: fr.c.height }), big ? 1 : 2) : spriteURL(trimmed(fr), big ? 2 : 3))
        : spriteURL(SPR[f][0], big && !isOrc() ? 2 : 3);
    }
  }
  function initIcons() {
    buildingIcons();
    ICONS.u_archer = spriteURL(SPR.archer[0], 3);
    ICONS.u_crossbow = spriteURL(SPR.knight[0], 3);
    ICONS.king = spriteURL(SPR.king[0], 3);
    for (const id of HERO_IDS) ICONS['hero_' + id] = spriteURL(SPR[HEROES[id].spr][0], 3);
    // portréty hrdinov v 8 smeroch: pohľad z juhovýchodu, orezané na postavu od temena
    if (SPR.king8) ICONS.king = ICONS.hero_king = heroPortrait(SPR.king8, 18);
    if (SPR.paladin8) ICONS.hero_paladin = heroPortrait(SPR.paladin8, 20);
    if (SPR.sorc8) ICONS.hero_sorc = heroPortrait(SPR.sorc8, 20);
    if (SPR.oshaman8) ICONS.hero_oshaman = heroPortrait(SPR.oshaman8, 20);
    if (SPR.bearlord8) ICONS.hero_obear = heroPortrait(SPR.bearlord8, 20);
    if (SPR.uwraith8) ICONS.hero_uwraith = heroPortrait(SPR.uwraith8, 20);
    if (SPR.udk8) ICONS.hero_udk = heroPortrait(SPR.udk8, 20);
    if (SPR.dgolem8) ICONS.hero_dgolem = heroPortrait(SPR.dgolem8, 22);
    if (SPR.etree8) ICONS.hero_etree = heroPortrait(SPR.etree8, 22);
    if (SPR.ehunt8) ICONS.hero_ehunt = heroPortrait(SPR.ehunt8, 20);
    if (SPR.djackal8) ICONS.hero_djackal = heroPortrait(SPR.djackal8, 20);
    ICONS.u_knight = spriteURL(SPR.soldier[0], 3); ICONS.u_footArcher = spriteURL(SPR.footArcher[0], 3);
    unitIcons(); // jednotky, obliehacie stroje a portrét hrdinu podľa rasy
    $('icoHall').src = FINE_ICONS.hall;
    syncHeroIcons(); updateGems();
    ICONS.coin = spriteURL(SPR.coin[0], 4);
    ICONS.paving = spriteURL({ c: paveAt(0, 0), w: T, h: T }, 3);
    ICONS.hedge = sprIcon(BSPR.hedge); ICONS.mud = spriteURL(BSPR.mud, 3);
    Object.assign(ICONS, { sp_volley: UI_ICONS.spellVolley, sp_fire: UI_ICONS.spellFire, sp_frost: UI_ICONS.spellFrost, sp_bolt: UI_ICONS.spellBolt,
      sp_warcry: UI_ICONS.spellHorn, sp_shield: UI_ICONS.spellShield, sp_heal: UI_ICONS.spellHeal, sp_firewall: UI_ICONS.spellFirewall, sp_teleport: UI_ICONS.spellTeleport,
      sp_rage: UI_ICONS.spellRage, sp_roar: UI_ICONS.spellRoar, sp_axe: UI_ICONS.spellAxe,
      sp_totem: UI_ICONS.spellTotem, sp_poison: UI_ICONS.spellPoison, sp_hex: UI_ICONS.spellHex,
      sp_curse: UI_ICONS.spellCurse, sp_guard: UI_ICONS.spellGuard, sp_dread: UI_ICONS.spellDread,
      sp_charge: UI_ICONS.spellCharge, sp_hide: UI_ICONS.spellHide, sp_feast: UI_ICONS.spellFeast,
      sp_swarm: UI_ICONS.spellSwarm, sp_drain: UI_ICONS.spellDrain, sp_undying: UI_ICONS.spellUndying,
      sp_reap: UI_ICONS.spellReap, sp_oath: UI_ICONS.spellOath, sp_banner: UI_ICONS.spellBanner,
      sp_sand: UI_ICONS.spellSand, sp_bless: UI_ICONS.spellBless, sp_wrath: UI_ICONS.spellWrath,
      sp_stomp: UI_ICONS.spellStomp, sp_stone: UI_ICONS.spellStone, sp_sink: UI_ICONS.spellSink,
      sp_eye: UI_ICONS.spellEye, sp_judge: UI_ICONS.spellJudge, sp_chain: UI_ICONS.spellChain,
      sp_gale: UI_ICONS.spellGale, sp_moon: UI_ICONS.spellMoon, sp_rebirth: UI_ICONS.spellRebirth, sp_roots: UI_ICONS.spellRoots, sp_thorns: UI_ICONS.spellThorns, sp_grasp: UI_ICONS.spellGrasp, sp_fan: UI_ICONS.spellFan, sp_snare: UI_ICONS.spellSnare, sp_hunt: UI_ICONS.spellHunt });
    const SPI = { volley: 'sp_volley', fireball: 'sp_fire', freeze: 'sp_frost', lightning: 'sp_bolt', warcry: 'sp_warcry', shield: 'sp_shield', heal: 'sp_heal', firewall: 'sp_firewall', teleport: 'sp_teleport',
      rage: 'sp_rage', roar: 'sp_roar', axe: 'sp_axe', curse: 'sp_curse', guard: 'sp_guard', dread: 'sp_dread', totem: 'sp_totem', poison: 'sp_poison', hex: 'sp_hex',
      charge: 'sp_charge', hide: 'sp_hide', feast: 'sp_feast', swarm: 'sp_swarm', drain: 'sp_drain', undying: 'sp_undying', reap: 'sp_reap', oath: 'sp_oath', banner: 'sp_banner', sand: 'sp_sand', bless: 'sp_bless', wrath: 'sp_wrath', stomp: 'sp_stomp', stone: 'sp_stone', sink: 'sp_sink', eye: 'sp_eye', judge: 'sp_judge', chain: 'sp_chain', gale: 'sp_gale', moon: 'sp_moon', rebirth: 'sp_rebirth', roots: 'sp_roots', thorns: 'sp_thorns', grasp: 'sp_grasp', fan: 'sp_fan', snare: 'sp_snare', hunt: 'sp_hunt' };
    document.querySelectorAll('.spell').forEach(b => { b.querySelector('img').src = ICONS[SPI[b.dataset.spell]]; });
    ICONS.gem = spriteURL(SPR.gem[0], 4);
    ICONS.chest = spriteURL(SPR.chest[0], 4);
    document.querySelectorAll('img.chest').forEach(i => { i.src = ICONS.chest; });
    document.querySelectorAll('img.coin').forEach(i => { i.src = ICONS.coin; });
    document.querySelectorAll('img.gem').forEach(i => { i.src = ICONS.gem; });
  }

  // ---- „Späť“: história krokov počas jedného budovania (snímky stavu, vráti aj zlato) ----
  let undoStack = [];
  function snapshot() {
    undoStack.push({
      gold: st.gold, hallLvl: st.hallLvl, hallHp: st.hallHp, volleyLvl: st.volleyLvl, kingDead: !!(st.king && st.king.dead),
      blds: st.blds.map(b => Object.assign({}, b, { unit: b.unit ? Object.assign({}, b.unit) : null })),
      paving: Object.assign({}, st.paving), siegeOrder: st.siegeOrder.map(o => Object.assign({}, o)),
    });
    if (undoStack.length > 40) undoStack.shift();
  }
  function doUndo() {
    const sn = undoStack.pop();
    if (!sn || st.phase !== 'build') return;
    Object.assign(st, { gold: sn.gold, hallLvl: sn.hallLvl, hallHp: sn.hallHp, volleyLvl: sn.volleyLvl, blds: sn.blds, paving: sn.paving, siegeOrder: sn.siegeOrder || [] });
    st.siegePick = null;
    st.sel = null; st.selGroup = null; st.tool = null; st.moving = null;
    if (st.king) {
      if (sn.kingDead && !st.king.dead) Object.assign(st.king, { dead: true, deadT: 9, fadeT: null });
      else if (!sn.kingDead) st.king.dead = false;
      st.king.hp = kingMax(); st.king.x = st.king.hx; st.king.y = st.king.hy;
    }
    rebuildOcc();
    AUDIO.play('sell');
    renderBuild(); updateHud();
  }

  const selGroup = () => st.selGroup && st.selGroup.length > 1 && st.selGroup.includes(st.sel) && st.selGroup.every(w => st.blds.includes(w));

  // oprava stavby podľa jej hodnoty: úplne zničená by stála 40 % z toho, čo do nej hráč vložil –
  // vždy menej než predať (vráti 50 %) a postaviť znova
  const REPAIR_SHARE = 0.4;
  const bRepairCost = b => !BUILD[b.kind].hp || b.hp >= bMaxHp(b) ? 0 : Math.max(1, Math.ceil(b.spent * REPAIR_SHARE * (1 - b.hp / bMaxHp(b))));
  // radnica sa počas misie opravovať nedá – len budovy
  const reviveCost = () => Math.round((40 + 5 * kingMeta.lvl) * goldMul());
  function reviveKing() {
    const k = st.king, c = reviveCost();
    if (!k || !k.dead || st.gold < c) return;
    st.gold -= c;
    Object.assign(k, { dead: false, deadT: 0, fadeT: null, hp: kingMax(), x: k.hx, y: k.hy, tgt: null, flash: 0, swing: 0, cd: 0 });
    for (let q = 0; q < 24; q++) part(k.x + (Math.random() - 0.5) * 10, k.y - Math.random() * 14, (Math.random() - 0.5) * 30, -20 - Math.random() * 30, 0.8, ['#f8d048', '#fff070', '#ffffff'][q % 3], 30);
  }
  function repairCost() {
    let c = 0;
    for (const b of st.blds) c += bRepairCost(b);
    return c;
  }

  // záložky stavebného panela (druhy stavieb); riadok záložiek a riadok označenej stavby majú rovnakú výšku, aby obrazovka neskákala
  const NO_UNDEAD = new Set(['hedge', 'mud']); // nemŕtvi nestavajú živý plot
  const NO_DESERT = new Set(['hedge', 'icetower']); // púštni nemajú živý plot ani ľadový plameň (obelisk života sa neprepína)
  const BUILD_TABS = [
    { id: 'hall',    get name() { return isDesert() ? 'Chrám' : isElf() ? 'Strom' : isNordic() ? 'Sieň' : 'Radnica'; }, kinds: ['paving', 'hedge', 'mud'] }, // hrdina (a oživenie) a ozdoby
    { id: 'towers',  name: 'Veže',    kinds: ['tower', 'pitch', 'mage', 'icetower', 'ballista'] },
    { id: 'walls',   name: 'Hradby',  kinds: ['wall', 'stake', 'pit', 'firepit'] },
    { id: 'army',    name: 'Vojsko',  kinds: ['barracks', 'range', 'stables', 'armory', 'falconry'] },
    { id: 'siege',   name: 'Stroje',  kinds: [] },
    { id: 'support', name: 'Podpora', kinds: ['mine', 'chapel', 'workshop'] },
  ];
  // ikonky záložiek: obrysové vektory 24×24 (ťah a farbu dáva CSS)
  const TAB_SVG = {
    hall: '<path d="M15 19v-2a3 3 0 0 0-6 0v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5h4v3h3V5h4v3h3V5h4v14a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"/><path d="M3 11h18"/>',
    towers: '<path d="M7 21V10"/><path d="M17 21V10"/><path d="M5.5 10h13"/><path d="M5.5 10V4.5h2.5v2h2.5v-2h3v2H16v-2h2.5V10"/><path d="M5 21h14"/><path d="M12 13v3"/>',
    walls: '<path d="M3 7h18v13H3z"/><path d="M3 11.3h18"/><path d="M3 15.6h18"/><path d="M8 7v4.3"/><path d="M15 7v4.3"/><path d="M11.5 11.3v4.3"/><path d="M7 15.6V20"/><path d="M17 15.6V20"/><path d="M3 7V4h3v3"/><path d="M10.5 7V4h3v3"/><path d="M18 7V4h3v3"/>',
    army: '<path d="M12 3l7 2.8v5.4c0 4.6-3 8-7 9.8-4-1.8-7-5.2-7-9.8V5.8z"/><path d="M12 7.5v8"/><path d="M8.5 11h7"/>',
    siege: '<path d="M3 14.5h16v3H3z"/><circle cx="7" cy="19.5" r="2"/><circle cx="15" cy="19.5" r="2"/><path d="M9.5 14.5l2.5-5 2.5 5"/><path d="M7.5 12.5l9-6.2"/><path d="M15.8 5v.8a2.2 2.2 0 0 0 4.4 0V5"/><circle cx="18" cy="3.6" r="1.4"/>', // katapult: voz na kolesách, rameno s kameňom
    support: '<path d="M11.4 10l-7.4 7.4a2.1 2.1 0 0 0 3 3l7.4-7.4"/><path d="M18.1 15.3l2.6-2.6a1 1 0 0 0 0-1.4l-7.6-7.6a1 1 0 0 0-1.4 0l-2.6 2.6a1 1 0 0 0 0 1.4l7.6 7.6a1 1 0 0 0 1.4 0z"/>',
  };
  const tabShine = t => t.kinds.some(isNew);
  function refreshTabShine() {
    for (const tb of document.querySelectorAll('.btab[data-tab]')) {
      const t = BUILD_TABS.find(t => t.id === tb.dataset.tab);
      tb.classList.toggle('shine', !!t && tabShine(t));
    }
  }
  const tabOf = kind => (BUILD_TABS.find(t => t.kinds.includes(kind)) || BUILD_TABS[1]).id;
  const SPEC_SHORT = { fire: 'Oheň', rapid: 'Rýchlosť', sniper: 'Ostreľovač' };
  const coinTxt = n => '<img class="coin" src="' + ICONS.coin + '">' + n;

  function renderBuild() {
    if (st.wallToTower && st.wallToTower !== st.sel) st.wallToTower = null; // ponuka „hradba na vežu“ patrí len zvolenej hradbe
    const pal = $('palette'); pal.innerHTML = '';
    const row = $('selRow'); row.innerHTML = '';
    // karta akcie označenej stavby – rovnako veľká ako karta stavby
    const act = (icon, label, cost, enabled, onClick, cls, px) => {
      const b = document.createElement('button'), c = cls || '';
      b.className = 'pcard act' + (enabled ? '' : ' poor') + (c ? ' ' + c : '');
      b.innerHTML = '<span class="pin"><span class="face front"><span class="pic"><img' + (px ? ' class="px"' : '') + ' src="' + icon + '"></span><b>' + label + '</b><span class="cost">' + (cost == null ? '' : cost) + '</span></span></span>';
      b.addEventListener('click', () => {
        if (c.split(' ').includes('sel')) return; // zvolená možnosť (napr. jednotka kasární) – nič sa nemení
        if (!enabled) { AUDIO.play('deny'); if (typeof onClick === 'string') toast(onClick); return; }
        if (st.phase === 'build') snapshot();
        onClick();
        AUDIO.play(c.includes('up') ? 'upgrade' : c.includes('sell') ? 'sell' : c.includes('unit') ? 'build' : 'click');
        renderBuild(); updateHud();
      });
      pal.appendChild(b);
      return b;
    };
    const shineTech = (el, id) => flashIf(el, isNew(id), id, () => markSeen(id));
    const I = UI_ICONS;
    // zamknutá karta: m = číslo misie (staré odomykanie), alebo meno veci vo výskume – tá chýba vo výskume, alebo na ňu nestačí úroveň hradu
    const lockCard = (hint, msg, id) => { markLocked(id); return act(FINE_ICONS.lock, '', hint, false, msg, 'locked lockCard'); };
    // vyskúmané, ale hrad v misii má nízku úroveň: zámok sa otvorí a vec sa ukáže ako novinka, no nevyfarbená – vyfarbí sa po vylepšení hradu
    const waitCard = (icon, label, need, id, px) => shineTech(act(icon, label, hallWord() + ' ' + need, false, 'Najprv vylepši ' + hallWord() + ' na úroveň ' + need, 'waitHall', px), id);
    const lockAct = (icon, label, m, px) => typeof m === 'number' ? lockCard('misia ' + m, label + ' sa odomkne v misii ' + m)
      : !has(m) ? lockCard('výskum', 'Najprv treba vyskúmať (záložka Výskum na mape)', m)
      : waitCard(icon, label, needHall(m), m, px);
    // ďalšia úroveň: kúpiť / najprv radnica / zamknutá do misie / maximum
    // icon = náhľad stavby na ďalšej úrovni
    const upAct = (lvl, cap, cost, apply, label, icon, newId, kind) => {
      const nx = resLevels(kind).find(r => r.lvl > lvl); // výskum ďalšej úrovne
      if (lvl < cap) shineTech(act(icon, label || 'Vylepšiť', coinTxt(cost), st.gold >= cost, apply, 'up'), newId || (nx && nx.id));
      else if (lvl >= resMax(kind)) act(I.star, 'Max. úr.', '', false, null, 'max', true);
      else if (nx && resHas(nx.id) && kind !== 'hall') waitCard(icon, 'Úr. ' + (dispLvl(kind, lvl) + 1), nx.c, nx.id);
      else lockCard('výskum', 'Úroveň ' + (dispLvl(kind, lvl) + 1) + ' treba najprv vyskúmať (záložka Výskum na mape)', nx ? nx.id : newId);
    };
    const selRow = (icon, title, stats) => {
      const d = document.createElement('div'); d.className = 'selLine';
      d.innerHTML = '<img src="' + icon + '"><div class="info"><b>' + title + '</b><small>' + stats + '</small></div><button class="selX" title="Zavrieť">✕</button>';
      d.querySelector('.selX').addEventListener('click', () => { st.sel = null; st.selGroup = null; st.moving = null; AUDIO.play('click'); renderBuild(); });
      row.appendChild(d);
    };
    const sellAll = (list, refund) => () => {
      st.gold += refund; st.blds = st.blds.filter(x => !list.includes(x)); st.sel = null; st.selGroup = null;
      for (const s of st.soldiers) if (list.includes(s.home)) s.dead = true;
      st.soldiers = st.soldiers.filter(s => !s.dead);
      rebuildOcc();
    };
    if (isAssault()) { // útok na hrad: namiesto stavieb oddiely vojska za zlatky z truhlice
      const n = st.soldiers.filter(u => !u.dead).length;
      selRow(ICONS.chest, 'Vojsko · ' + n + (n === 1 ? ' jednotka' : n && n < 5 ? ' jednotky' : ' jednotiek'),
        st.armyPick ? 'ťukni do zóny · ťuk na oddiel ho vráti do truhlice' : 'vyber oddiel, ťukni do zóny a potom Do útoku');
      for (const k in ARMY) {
        if (ARMY[k].orc && !isOrc()) continue; // goblini len za orkov
        const a = ARMY[k], an = armyN(k), name = armyName(k) + (an > 1 ? ' ×' + an : '');
        if (!armyOpen(k)) { lockAct(armyIcon(k), name, armyTech(k), !!a.siege); continue; }
        const full = a.siege && depSiege(k) >= SIEGE_MAX, picked = st.armyPick === k;
        act(armyIcon(k), name + (a.siege ? ' ' + depSiege(k) + '/' + SIEGE_MAX : ''), full ? 'plné' : chestTxt(a.cost), !full && st.gold >= a.cost,
          full ? null : () => { st.armyPick = picked ? null : k; }, 'pick' + (picked ? ' sel' : ''), !!a.siege);
      }
      $('nextWave').textContent = 'Do útoku!';
      $('nextWave').disabled = !st.deps.length;
      $('undoBtn').hidden = $('repairBtn').hidden = true; // pri útoku na hrad sa nestavia budovy
      updateHud();
      return;
    }
    $('nextWave').disabled = false;

    // karty radnice: vylepšenie (poškodenie radnice ostane, oprava je zvlášť) a oživenie padnutého hrdinu (po ťuku na radnicu aj v záložke Radnica)
    // karta oživenia padnutého hrdinu raz preblikne v každom stavebnom kole
    const reviveAct = () => { const k = st.king; if (k && k.dead) { const c = reviveCost(); flashIf(act(heroIcon(st.hero), 'Oživiť', coinTxt(c), st.gold >= c, reviveKing, 'up'), true, 'revive' + st.mission + '.' + st.wave, () => saveJSON(sk('reviveSeen'), true)); } };
    const hallActs = () => {
      upAct(st.hallLvl, hallCap(), hallUpCost(), () => { const c = hallUpCost(), lost = hallMax() - st.hallHp; st.gold -= c; st.hallLvl++; st.hallHp = Math.max(1, hallMax() - lost); st.king.hp = kingMax(); siegeGoHome(); }, null, bPreview({ kind: 'hall', lvl: st.hallLvl + 1 }), 'hall' + (st.hallLvl + 1), 'hall');
      reviveAct();
    };
    // informačná karta (nedá sa na ňu ťuknúť): obrázok, názov a údaj namiesto ceny
    const infoCard = (icon, label, sub) => {
      const b = document.createElement('div'); b.className = 'pcard act info';
      b.innerHTML = '<span class="pin"><span class="face front"><span class="pic"><img src="' + icon + '"></span><b>' + label + '</b><span class="cost">' + sub + '</span></span></span>';
      pal.appendChild(b);
    };
    if (st.sel === HALL) {
      const k = st.king;
      selRow(bPreview({ kind: 'hall', lvl: st.hallLvl }), hallName() + ' · úr. ' + st.hallLvl + ' (' + lvlName(st.hallLvl) + ')', 'zdravie ' + Math.ceil(st.hallHp) + '/' + hallMax() + ' · ' + heroName().toLowerCase() + ' úr. ' + kingMeta.lvl + (k && k.dead ? (heroDef().fem ? ' · padla' : ' · padol') : '') + ' · vylepšenie rozšíri územie a dovolí vyššie stavby');
      hallActs();
    } else if (selGroup()) {
      // hromadné akcie pre označenú skupinu (rad hradieb alebo všetky stavby jedného druhu)
      const grp = st.selGroup, kind = grp[0].kind, d = BUILD[kind], isWall = kind === 'wall', cap = kindCap(kind);
      const minL = Math.min(...grp.map(w => w.lvl)), maxL = Math.max(...grp.map(w => w.lvl));
      selRow(after(grp.find(w => w.lvl === maxL) || grp[0], { unit: null, gate: false }), (isWall ? 'Rad hradieb' : d.name + ' – všetky') + ' · ' + grp.length + ' ks', 'úroveň ' + (minL === maxL ? dispLvl(kind, minL) : dispLvl(kind, minL) + '–' + dispLvl(kind, maxL)) + ' · akcie platia pre celú skupinu, najprv pre najslabšie');
      // karta „pre všetky“: ak zlato nestačí, urobí toľko, koľko sa dá („3/6“)
      const bulk = (icon, name, list, costFn, apply, cls, px) => {
        if (!list.length) return;
        let sum = 0; const pick = [];
        for (const x of list) { const c = costFn(x); if (sum + c > st.gold) break; sum += c; pick.push(x); }
        const all = pick.length === list.length;
        act(icon, name + ' ' + (all || !pick.length ? list.length + '×' : pick.length + '/' + list.length),
          coinTxt(pick.length ? sum : list.reduce((t, x) => t + costFn(x), 0)), pick.length > 0, () => { for (const x of pick) apply(x); rebuildOcc(); }, cls, px);
      };
      const cand = fixedKind(kind) ? [] : grp.filter(w => w.lvl < cap).sort((a, b) => a.lvl - b.lvl);
      if (fixedKind(kind)) { /* koly a trebuchet sa nevylepšujú */ }
      else if (cand.length) bulk(after(cand[0], { lvl: nextLvl(kind, cand[0].lvl), unit: null, gate: false, spec: null }), 'Vylepšiť', cand, bUpCost, w => {
        const ratio = d.hp ? w.hp / bMaxHp(w) : 1, c = bUpCost(w);
        st.gold -= c; w.spent += c; w.lvl = nextLvl(kind, w.lvl);
        if (d.hp) w.hp = Math.ceil(bMaxHp(w) * ratio);
      }, 'up');
      else upAct(maxL, maxL, 0, null, null, bPreview({ kind, lvl: nextLvl(kind, maxL) }), null, kind);
      if (d.hp) bulk(I.actRepair, 'Opraviť', grp.filter(w => bRepairCost(w) > 0), bRepairCost, w => { st.gold -= bRepairCost(w); w.hp = bMaxHp(w); }, '', true);
      const refund = grp.reduce((t, w) => t + Math.floor(w.spent * sellShare()) + (w.unit ? Math.floor(w.unit.spent * sellShare()) : 0), 0);
      act(ICONS.coin, 'Predať ' + grp.length + '×', '+' + refund, true, sellAll(grp, refund), 'sell', true);
      if (isWall) {
        const free = grp.filter(w => !w.gate && !w.unit && wallNoTower(w)); // strelci na hradbách sa nevylepšujú; nie na vežičky (rohy a konce)
        if (has('wallArcher') && free.length) for (const type in WUNIT) {
          if (type === 'crossbow') continue; // kušník z ponuky vyradený (na hradby len lukostrelec)
          const wd = wunit(type), tid = type === 'archer' ? 'wallArcher' : 'wallCrossbow';
          if (!open(tid)) { lockAct(ICONS['u_' + type], wd.name, tid); continue; }
          bulk(after(free[0], { unit: { type, lvl: 1 }, gate: false }), wd.name, free, () => wd.cost, w => { st.gold -= wd.cost; w.unit = { type, lvl: 1, cd: 0.3, spent: wd.cost }; }, 'unit');
        }
      }
    } else if (st.sel && st.wallToTower === st.sel) {
      // hradba na vežu: len veže; veža vyrastie na tom istom políčku, hradba sa pritom predá – platí sa cena veže mínus to, čo by vrátil predaj hradby
      const b = st.sel, ref = Math.floor(b.spent * sellShare());
      selRow(convertIcon(), 'Zmeniť hradbu na vežu', 'veža vyrastie na mieste hradby · za hradbu sa odráta ' + ref + ' zlata');
      act(after(b, {}), 'Späť', '', true, () => { st.wallToTower = null; }, '', true);
      for (const k of (isOrc() ? ORC_ORDER : BUILD_ORDER).filter(k => BUILD_TABS.find(t => t.id === 'towers').kinds.includes(k))) {
        const td = BUILD[k];
        if ((td.orc && !isOrc()) || (td.human && isOrc()) || (td.w || 1) > 1) continue; // veže na jedno políčko vo farbe rasy
        if (!open(k)) { lockAct(ICONS[k], td.short, k, true); continue; }
        const cost = Math.max(0, costOf(k) - ref), full = bldFull(k);
        const ok = !full && st.gold >= cost;
        act(bPreview({ kind: k, lvl: resMin(k) }), td.short, full ? 'plné' : coinTxt(cost), ok, ok ? () => {
          st.gold -= cost; st.blds = st.blds.filter(x => x !== b);
          const nb = addBuilding(k, b.c, b.r);
          st.sel = nb; st.selGroup = null; st.wallToTower = null;
        } : full ? limitMsg(k) : 'Nedostatok zlata', 'up');
      }
    } else if (st.sel) {
      const b = st.sel, d = BUILD[b.kind];
      let stats = '';
      if (b.kind === 'chapel' && isUndead()) stats = 'nekromant zdvihne kostlivca každé ' + NECRO.cd(b).toFixed(1) + ' s, najviac ' + NECRO.max(b) + ' naraz';
      else if (b.kind === 'chapel' && isElf()) stats = 'na zemi okolo kvetu sa jednotky liečia ' + (HELPERS.chapel.rate(b) * BLOOM.heal).toFixed(1) + '/s';
      else if (b.kind === 'chapel') stats = (isOrc() ? 'šaman' : isNordic() ? 'kuchár' : 'liečiteľ') + ' lieči ' + (isOrc() ? 'orkov a náčelníka ' : isNordic() ? 'trpaslíkov a hrdinu ' : isElf() ? 'elfov a hrdinu ' : 'rytierov a hrdinu ') + HELPERS.chapel.rate(b).toFixed(1) + '/s';
      else if (b.kind === 'mine') stats = 'po vlne +' + Math.round(mineGold(b) * goldMul()) + ' zlata';
      else if (b.kind === 'workshop') stats = (isElf() ? 'drevík' : isNordic() ? 'kováč' : 'remeselník') + ' opravuje budovy ' + craftRate(b).toFixed(1) + '/s';
      else if (b.kind === 'firepit') stats = 'horenie ' + Math.round(bDmg(b)) + '/s počas ' + FIRE_BURN + ' s';
      else if (b.kind === 'beartrap') stats = 'zastaví na ' + trapStun(b).toFixed(1) + ' s';
      else if (isBell(b)) stats = 'vlna strachu: cúvnu a zastavia sa na ' + (BELL_DEF.fear + BELL_DEF.hold + 0.2 * (b.lvl - 3)).toFixed(1) + ' s · poškodenie ' + Math.round(bDmg(b)) + ' · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isCobra(b)) stats = 'jed ' + Math.round(bDmg(b)) + ' + ' + Math.round(bDmg(b) * COBRA_DEF.dps) + '/s za vrstvu (najviac ' + COBRA_DEF.stack + ') · dosah ' + Math.round(bRange(b));
      else if (isRoot(b)) stats = 'konáre spomalia na polovicu, stoja ' + rootHold(b).toFixed(1) + ' s · poškodenie ' + Math.round(bDmg(b)) + ' · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isFirefly(b)) stats = 'roj páli ' + Math.round(bDmg(b)) + '/s každého v skupine ' + flyHold(b).toFixed(1) + ' s · označení dostávajú +' + Math.round(FLY_MARK * 100) + ' % poškodenia · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isCrossbow(b)) stats = 'poškodenie ' + Math.round(bDmg(b)) + ', druhému v rade ' + Math.round(bDmg(b) * CROSSBOW_DEF.pierce) + ' · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isFoundry(b)) stats = 'dopad ' + Math.round(bDmg(b)) + ', v mláke horia ' + Math.round(bDmg(b) * FOUNDRY_DEF.burn) + '/s, žeravá je ' + moltenHold(b).toFixed(1) + ' s · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isCannon(b)) stats = 'výbuch ' + Math.round(bDmg(b)) + ' celej skupine, obrom a bossom ' + Math.round(bDmg(b) * CANNON_DEF.big) + ' · dosah ' + Math.round(bRange(b)) + ' · výstrel každých ' + bCd(b).toFixed(1) + ' s';
      else if (isRune(b)) stats = 'otras omráči na ' + runeStun(b).toFixed(1) + ' s · poškodenie ' + Math.round(bDmg(b)) + ' všetkým okolo · dosah ' + Math.round(bRange(b)) + ' · každých ' + bCd(b).toFixed(1) + ' s';
      else if (isAnkh(b)) stats = 'lieči ' + Math.round(ANKH_DEF.heal * lvlMul(b, 0.35)) + '/s · opravuje ' + Math.round(ANKH_DEF.repair * lvlMul(b, 0.35)) + '/s · dosah ' + Math.round(bRange(b));
      else if (isSpirit(b)) stats = 'vysatie ' + Math.round(bDmg(b)) + ' jednému nepriateľovi · dosah ' + Math.round(bRange(b)) + ' · každé ' + bCd(b).toFixed(1) + ' s';
      else if (b.kind === 'pitch') stats = 'smola ' + Math.round(bDmg(b)) + ' každému pri veži a pri hradbách v okolí · zlepí na ' + (1.5 + 0.2 * (b.lvl - 1)).toFixed(1) + ' s';
      else if (b.kind === 'icetower' || iceMage(b)) stats = 'spomalí na ' + (BUILD.icetower.chill + 0.3 * (b.lvl - 1)).toFixed(1) + ' s · poškodenie ' + Math.round(bDmg(b)) + ' · dosah ' + bRange(b);
      else if (isTreb(b)) stats = 'balvan ' + Math.round(bDmg(b)) + ' celej skupine · dosah ' + Math.round(bRange(b)) + ' · výstrel každých ' + bCd(b).toFixed(1) + ' s';
      else if (isOssuary(b)) stats = 'zamorí pôdu v dosahu ' + Math.round(bRange(b)) + ' · kto na nej padne, vstane ako kostlivec (najviac ' + OSSUARY.max + ')';
      else if (isSpring(b)) stats = 'na kvitnúcej zemi sa vojaci liečia ' + (SPRING_DEF.heal * 100).toLocaleString('sk') + ' % zdravia/s, hrdina ' + (SPRING_DEF.king * 100).toLocaleString('sk') + ' %/s · pri zbúraní tlaková vlna · dosah ' + Math.round(bRange(b));
      else if (isMirror(b)) stats = 'lúč ' + Math.round(bDmg(b) / bCd(b)) + '/s, na tom istom cieli rastie až na ' + Math.round(bDmg(b) / bCd(b) * MIRROR_DEF.max) + '/s · dosah ' + Math.round(bRange(b));
      else if (b.kind === 'ballista') stats = 'poškodenie ' + Math.round(bDmg(b)) + ' každému v rade · dosah ' + bRange(b);
      else if (d.range) stats = 'poškodenie ' + Math.round(bDmg(b)) + ' · dosah ' + bRange(b);
      else if (homeUnit(b)) { const kt = b.kind === 'falconry' ? SPIDER_KT : Object.assign({}, KTYPES[unitOf(b)], dwarfKt(unitOf(b))); stats = (b.kind === 'falconry' ? 'pavúky' : UNIT_PLURAL[unitOf(b)].toLowerCase()) + ' ' + knightCap(b) + ' · sila ' + Math.round(knightDmg(b) * kt.dmg * topMul(b)) + (b.lvl >= MAX_LVL ? (isOrc() ? ' · krvavá zúrivosť +10 %' : ' · zlaté brnenie +10 %') : '') + (isElf() && unitOf(b) === 'spear' ? ' · sek zasiahne viacerých' : isNordic() && unitOf(b) === 'knight' ? ' · šípy uberú polovicu' : isNordic() && unitOf(b) === 'spear' ? ' · zranený seká rýchlejšie' : isNordic() && unitOf(b) === 'rider' ? ' · náraz omráči' : ''); }
      else if (b.kind === 'falconry') stats = (isOrc() ? 'netopiere ' : isDesert() ? 'pavúky ' : isElf() ? 'roje ' : isNordic() ? 'vrtuľníky ' : 'sokoly ') + falconCap(b) + (isNordic() ? ' · bomba ' : ' · sila ') + Math.round(falconDmg(b) * topMul(b) * (isNordic() ? HELI.dmg : 1)) + (b.lvl >= MAX_LVL ? (isOrc() ? ' · krvavá zúrivosť +10 %' : isElf() ? ' · hustejší roj +10 %' : ' · zlaté brnenie +10 %') : '');
      else if (b.kind === 'range') stats = (isOrc() ? 'strelci ' : isDesert() ? 'puškári ' : isNordic() ? 'kušostrelci ' : 'lukostrelci ') + archerCap(b) + ' · poškodenie ' + Math.round(archerDmg(b) * topMul(b)) + (b.lvl >= MAX_LVL ? (isOrc() ? ' · krvavá zúrivosť +10 %' : ' · zlaté brnenie +10 %') : '');
      else if (b.kind === 'pit') stats = 'poškodenie ' + Math.round(bDmg(b)) + ' · spomalí';
      if (d.hp) stats += (stats ? ' · ' : '') + 'zdravie ' + Math.ceil(b.hp) + '/' + bMaxHp(b);
      if (b.kind === 'stake') stats += ' · útočník sa napichne za ' + Math.round(stakeDmg());
      if (b.kind === 'wall' && b.nb) stats += ' · spojenie +' + Math.round(WALL_LINK * b.nb * 100) + ' %';
      if (b.unit) stats += ' · ' + wunit(b.unit.type).name.toLowerCase() + ' (poškodenie ' + Math.round(uDmg(b.unit)) + ')';
      if (b.spec) stats += ' · ' + SPECS[b.spec].name;
      if (b.gate) stats += ' · ' + (isElf() ? 'elfovia' : isNordic() ? 'trpaslíci' : 'rytieri') + ' cez ňu prejdú';
      if ((homeUnit(b) || b.kind === 'range') && knightsBlocked(b)) stats = '<span class="warn">⚠ vojaci sa nedostanú von</span> · ' + stats;
      selRow(after(b, {}), (b.gate ? 'Brána' : iceMage(b) ? BUILD.icetower.name : d.name) + (fixedKind(b.kind) ? '' : ' · úr. ' + dispLvl(b.kind, b.lvl)), stats);
      if (!fixedKind(b.kind)) upAct(b.lvl, kindCap(b.kind), bUpCost(b), () => {
        const ratio = d.hp ? b.hp / bMaxHp(b) : 1, c = bUpCost(b);
        st.gold -= c; b.spent += c; b.lvl = nextLvl(b.kind, b.lvl);
        if (d.hp) b.hp = Math.ceil(bMaxHp(b) * ratio);
        rebuildOcc();
      }, null, after(b, { lvl: nextLvl(b.kind, b.lvl) }), null, b.kind);
      const fc = bRepairCost(b);
      if (fc) act(I.actRepair, 'Opraviť', coinTxt(fc), st.gold >= fc, () => { st.gold -= fc; b.hp = bMaxHp(b); rebuildOcc(); }, '', true);
      const refund = Math.floor(b.spent * sellShare()) + (b.unit ? Math.floor(b.unit.spent * sellShare()) : 0);
      act(ICONS.coin, 'Predať', '+' + refund, true, sellAll([b], refund), 'sell', true);
      if (b.kind === 'barracks') { // jednotky kasární: všetky možnosti naraz, zvolená je označená; prepnutie zadarmo, medzi vlnami (vojaci odídu a vyjdú noví)
        const opts = isOrc() ? [{ mode: null, u: 'knight', name: 'Orkovia' }, { mode: 'gob', u: 'gob', name: 'Goblini', tech: 'gobknife' }] // orkský barak: sekerači alebo goblini s nožíkom
          : [{ mode: null, u: 'knight', name: UNIT_PLURAL.knight }, { mode: 'spear', u: 'spear', name: UNIT_PLURAL.spear, tech: 'armory' }]; // nemŕtvi: čierne mauzóleum – prízrační rytieri alebo čierni kopijníci
        for (const o of opts) {
          const on = (b.mode || null) === o.mode;
          if (o.tech && !open(o.tech)) { lockAct(ICONS['u_' + o.u], o.name, o.tech, true); continue; }
          if (on) { act(ICONS['u_' + o.u], o.name, 'zvolené', true, () => {}, 'sel', true); continue; }
          if (st.phase !== 'build') { act(ICONS['u_' + o.u], o.name, 'medzi vlnami', false, 'Prepnúť sa dá medzi vlnami', 'locked', true); continue; }
          const btn = act(ICONS['u_' + o.u], o.name, 'zvoliť', true, () => {
            b.mode = o.mode;
            st.soldiers = st.soldiers.filter(s => s.home !== b); b.spawnT = 0.3; b.squadUp = true;
          }, 'up', true);
          if (o.tech) shineTech(btn, o.tech);
        }
      }
      if (b.kind === 'mage' && !isOrc() && !isBell(b) && !isAnkh(b) && !isFirefly(b) && !isRune(b)) { // ohnivá veža sa prepína medzi ohňom a ľadom (zadarmo, kedykoľvek)
        const ice = iceMage(b);
        if (!open('icetower')) lockAct(after(b, { mode: 'ice' }), 'Ľad', 'icetower', true);
        else shineTech(act(after(b, { mode: ice ? null : 'ice' }), ice ? 'Oheň' : 'Ľad', 'prepnúť', true, () => { b.mode = ice ? null : 'ice'; b.cd = Math.max(b.cd, 0.5); }, 'up', true), 'icetower');
      }
      if (false && b.kind === 'tower' && !b.spec) { // špecializácia veže je z hry vyradená
        if (!has('spec')) lockAct(I.actSpec.fire, 'Špecializácia', unlockMissionOf('spec'), true);
        else if (b.lvl < 3) act(I.actSpec.fire, 'Špecializácia', 'od úr. 3', false, 'Špecializácia sa dá vybrať od úrovne 3', 'locked', true);
        else for (const k in SPECS) shineTech(act(after(b, { spec: k }), SPEC_SHORT[k], coinTxt(SPEC_COST), st.gold >= SPEC_COST, () => { st.gold -= SPEC_COST; b.spent += SPEC_COST; b.spec = k; }, 'up', true), 'spec');
      }
      if (b.kind === 'wall') {
        const u = b.unit;
        if (b.gate) act(after(b, { gate: false }), 'Na hradbu', '', true, () => { b.gate = false; });
        else if (!u) {
          if (!has('gate')) lockAct(after(b, { gate: true }), 'Brána', 'gate');
          else { const gc = gateCost(); shineTech(act(after(b, { gate: true }), 'Brána', coinTxt(gc), st.gold >= gc, () => { st.gold -= gc; b.spent += gc; b.gate = true; }), 'gate'); }
        }
        if (u) {
          const ur = Math.floor(u.spent * sellShare());
          act(I.actDown, 'Odvolať', '+' + ur, true, () => { st.gold += ur; b.unit = null; }, 'sell', true);
        } else if (!b.gate && has('wallArcher') && wallNoTower(b)) for (const type in WUNIT) { // strelci nie na vežičkách (rohy a konce hradby)
          if (type === 'crossbow') continue; // kušník z ponuky vyradený (na hradby len lukostrelec)
          const wd = wunit(type), tid = type === 'archer' ? 'wallArcher' : 'wallCrossbow';
          if (!open(tid)) { lockAct(ICONS['u_' + type], wd.name, tid); continue; }
          shineTech(act(after(b, { unit: { type, lvl: 1 } }), wd.name, coinTxt(wd.cost), st.gold >= wd.cost, () => { st.gold -= wd.cost; b.unit = { type, lvl: 1, cd: 0.3, spent: wd.cost }; }, 'unit'), tid);
        }
        // hradba na vežu: ikonka veže so zelenými šípkami otvorí ponuku len s vežami
        if (!b.gate && !u) act(convertIcon(), 'Na vežu', '', true, () => { st.wallToTower = b; }, '', true);
      }
    } else {
      // nič nie je označené: záložky s druhmi stavieb a karty stavieb zvolenej záložky
      if (st.tool) st.buildTab = tabOf(st.tool);
      const tab = BUILD_TABS.find(t => t.id === st.buildTab) || BUILD_TABS[0];
      for (const t of BUILD_TABS) {
        const tb = document.createElement('button');
        const open = t.id === 'hall' || t.kinds.some(k => has(k)) || (t.id === 'siege' && !st.endless && Object.values(BUY).some(u => has(u.siege))); // v nekonečnej obrane bez obliehacích strojov
        tb.className = 'btab' + (t === tab ? ' on' : '') + (open ? '' : ' locked') + (tabShine(t) ? ' shine' : '');
        tb.title = t.name; tb.dataset.tab = t.id; tb.setAttribute('aria-label', t.name);
        tb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + TAB_SVG[t.id] + '</svg>';
        tb.addEventListener('click', () => {
          if (st.buildTab === t.id) return;
          for (const k of tab.kinds) if (isNew(k)) markSeen(k); // novinku v opúšťanej záložke už hráč videl
          st.buildTab = t.id; AUDIO.play('click');
          if (st.tool && !t.kinds.includes(st.tool)) { st.tool = null; st.flip = null; }
          renderBuild();
        });
        row.appendChild(tb);
      }
      if (tab.id === 'hall') { // hrdina (a oživenie); radnica sa vylepšuje ťukom na ňu
        const k = st.king;
        reviveAct();
        if (k) infoCard(heroIcon(st.hero), heroName() + ' ' + kingMeta.lvl, k.dead ? (heroDef().fem ? 'padla' : 'padol') : '♥ ' + Math.ceil(k.hp) + '/' + Math.round(kingMax()));
      }
      const order = isOrc() ? ORC_ORDER : BUILD_ORDER; // za orkov kotol ako druhá veža
      let newCard = null; // novo odomknutá stavba, ktorá práve prvý raz bliká – karty sa k nej posunú
      for (const kind of order.filter(k => tab.kinds.includes(k) && (!BUILD[k].orc || isOrc()) && (!BUILD[k].human || !isOrc()) && !(isUndead() && NO_UNDEAD.has(k)) && !(isDesert() && NO_DESERT.has(k)))) {
        const d = BUILD[kind];
        const b = document.createElement('button');
        if (has(kind) && !open(kind)) { // vyskúmaná, no hrad má nízku úroveň: novinka (zámok sa otvorí, zabliká), ale nevyfarbená, kým sa hrad nevylepší
          b.className = 'pcard waitHall';
          b.innerHTML = '<span class="pin"><span class="face front"><span class="pic"><img src="' + ICONS[kind] + '"></span><b>' + d.short + '</b><span class="cost">' + hallWord() + ' ' + needHall(kind) + '</span></span></span>';
          flashIf(b, isNew(kind), kind, () => markSeen(kind));
          b.addEventListener('click', () => { toast(d.name + ': najprv vylepši ' + hallWord() + ' na úroveň ' + needHall(kind)); AUDIO.play('deny'); });
          pal.appendChild(b);
          continue;
        }
        if (!open(kind)) { // zamknutá stavba: chýba výskum
          const why = !has(kind) ? 'výskum' : hallWord() + ' ' + needHall(kind);
          b.className = 'pcard locked lockCard'; markLocked(kind);
          b.innerHTML = '<span class="pin"><span class="face front"><span class="pic"><img src="' + FINE_ICONS.lock + '" alt=""></span><b></b><span class="cost">' + why + '</span></span></span>';
          b.addEventListener('click', () => { toast(!has(kind) ? 'Najprv treba vyskúmať (záložka Výskum na mape)' : 'Najprv vylepši ' + hallWord() + ' na úroveň ' + needHall(kind)); AUDIO.play('deny'); });
          pal.appendChild(b);
          continue;
        }
        if (st.flip && st.flip !== st.tool) st.flip = null;
        const full = bldFull(kind), lim = bldLimit(kind);
        b.className = 'pcard' + (st.tool === kind ? ' sel' : '') + (st.flip === kind ? ' flipped' : '') + (full || st.gold < costOf(kind) ? ' poor' : '');
        const tip = kind === 'wall' || kind === 'stake' || kind === 'hedge' || kind === 'mud' ? ' Ťahaj prstom pre celý rad.' : isPave(kind) ? ' Ťahaj prstom pre celú plochu.' : '';
        const costHtml = full ? 'plné ' + bldCount(kind) + '/' + lim : '<img class="coin" src="' + ICONS.coin + '">' + costOf(kind) + (lim < Infinity ? ' · ' + bldCount(kind) + '/' + lim : '');
        b.innerHTML = '<span class="pin">' +
          '<span class="face front"><span class="pic"><img src="' + ICONS[kind] + '"></span><b>' + d.short + '</b><span class="cost">' + costHtml + '</span></span>' +
          '<span class="face back"><b>' + d.name + '</b><small>' + d.desc + '.' + tip + '</small></span></span>';
        if (!newCard && isNew(kind) && !flashedNew.has(kind)) newCard = b;
        flashIf(b, isNew(kind), kind, () => markSeen(kind));
        b.addEventListener('pointerdown', ev => { if (st.phase === 'build' && !bldFull(kind)) cardPress = { kind, x: ev.clientX, y: ev.clientY }; });
        b.addEventListener('click', () => {
          if (suppressCardClick) { suppressCardClick = false; return; } // bol to ťah, nie ťuk
          if (bldFull(kind)) { toast(limitMsg(kind)); AUDIO.play('deny'); return; }
          AUDIO.play('click');
          if (st.tool === kind) { // druhý ťuk na vybranú kartu ju otočí (vzadu je popis), ďalší ju otočí späť
            st.flip = st.flip === kind ? null : kind;
            b.classList.toggle('flipped', st.flip === kind);
            return;
          }
          st.tool = kind; st.flip = null; st.sel = null; st.moving = null; st.siegePick = null; renderBuild();
        });
        pal.appendChild(b);
      }
      if (newCard) requestAnimationFrame(() => {
        const pr = pal.getBoundingClientRect(), cr = newCard.getBoundingClientRect();
        pal.scrollBy({ left: cr.left + cr.width / 2 - (pr.left + pr.width / 2), behavior: 'smooth' });
      });
      if (tab.id === 'siege') for (const key in BUY) { // obliehacie stroje: vyrazia so začiatkom vlny
        const u = BUY[key], icon = ICONS['u_' + u.siege];
        if (st.endless) { act(icon, u.name, 'nedá sa', false, 'V nekonečnej obrane nie sú obliehacie stroje', 'locked', true); continue; }
        if (!open(u.siege)) { lockAct(icon, u.name, u.siege, true); continue; }
        if (campGone()) { act(icon, u.name, 'tábor zničený', false, 'Tábor hordy je zničený – obliehacie stroje už netreba', 'locked', true); continue; }
        const n = siegeCount(key), full = n >= SIEGE_MAX;
        const picked = !!(st.siegePick && st.siegePick.key === key);
        act(icon, u.name + ' ' + n + '/' + SIEGE_MAX, full ? 'plné' : coinTxt(u.cost), !full && st.gold >= u.cost,
          full ? null : () => { st.siegePick = picked ? null : { key }; st.tool = null; st.sel = null; st.moving = null; },
          'pick' + (picked ? ' sel' : ''), true);
      }
    }
    $('nextWave').textContent = 'Do boja';
    const rc = repairCost();
    $('undoBtn').hidden = !undoStack.length; // Späť sa ukáže až po prvej akcii (napr. postavení budovy)
    const rb = $('repairBtn');
    rb.hidden = !rc; // Opraviť všetko len keď je niečo poškodené
    rb.querySelector('.rcost').textContent = rc || '';
    rb.disabled = !rc || st.gold < rc;
    rb.classList.toggle('neon', !!rc); // kladivo bliká neónom celý čas stavania, kým je čo opraviť (ľudia modrý, orkovia oranžový)
    updateHud();
  }

  // dá sa na políčko postaviť? (na farbu náhľadu a pri pustení prsta)
  const canPlace = (c, r, kind) => { for (let k = 0; k < ((kind && BUILD[kind].w) || 1); k++) if (!placeOk(kind, c + k, r) || inHall(c + k, r) || occAt(c + k, r) || siegeOn(c + k, r)) return false; return true; }; // všetky políčka stavby voľné (aj bez obliehacieho stroja) a na povolenom mieste (placeOk)
  const siegeOn = (c, r) => st.siegeOrder.some(o => { const q = siegeCell(o.x, o.y); return q.c === c && q.r === r; }) || st.soldiers.some(u => u.siege && !u.dead && (q => q.c === c && q.r === r)(siegeCell(u.hx != null ? u.hx : u.x, u.hy != null ? u.hy : u.y)));
  // dlažba: presne ako nádvorie pod radnicou (scene.js) – rovnaké tehlové rady 6×5, škáry a farby RAMP.walk;
  // počíta sa z polohy na bojisku, takže susedné dlaždice aj nádvorie na seba plynule nadväzujú
  // druhy dlažby: v st.paving[„c,r“] je číslo druhu (1 = dlažba / dosky); iné číslo zo starších uložených hier sa kreslí ako dlažba
  const PAVE = { paving: 1 };
  const isPave = k => !!PAVE[k];
  const drawPave = (ctx, x, y, type) => ctx.drawImage(paveAt(x, y, type), x, y, T, T);
  function drawPaveCut(c, r, type) { // pod hradbami sa oreže (drawPaveTile v scene.js)
    const x = tileX(c), y = tileY(r), kind = (cc, rr) => { const o = occAt(cc, rr); return !o ? null : o === HALL ? 'other' : o.kind === 'wall' ? 'wall' : JOINERS[o.kind] ? 'join' : 'other'; };
    drawPaveTile(g, paveAt(x, y, type), x, y, c, r, G.hc0 + 1, kind, (cc, rr) => !!st.paving[cc + ',' + rr], joins);
  }
  const paveAt = (px, py) => paveTile(BUILD_RACE === 'orc' ? 'orc' : PLAY_RACE, px, py); // plátno dlaždice na bode (px, py); kresliť cez drawPave (plátno 2×)
  // ťuk dlažbou: na prázdne políčko ju položí, rovnakú zoberie (vráti zlato), iný druh zadarmo vymení
  function placePaving(c, r, kind) {
    kind = kind || 'paving';
    if (!inZone(c, r)) { dropTool(); return false; } // dlažba sa dá položiť aj pod radnicu
    const key = c + ',' + r, type = PAVE[kind], cur = st.paving[key], dc = costOf(kind);
    if (cur === type) { snapshot(); delete st.paving[key]; st.gold += dc; AUDIO.play('sell'); renderBuild(); return true; } // druhý ťuk dlažbu zoberie
    if (!cur && st.gold < dc) { toast('Nedostatok zlata'); AUDIO.play('deny'); return false; }
    snapshot(); st.paving[key] = type; if (!cur) st.gold -= dc; AUDIO.play('build');
    for (let k = 0; k < 5; k++) part(tileX(c) + 8 + (Math.random() - 0.5) * 12, tileY(r) + 10, (Math.random() - 0.5) * 20, -Math.random() * 14, 0.35, BUILD_RACE === 'orc' ? '#c08848' : isElf() ? '#cfc6a8' : isUndead() ? '#555566' : '#a0a0aa', 60);
    renderBuild();
    return true;
  }
  function placeAt(kind, c, r) {
    if (isPave(kind)) return placePaving(c, r, kind);
    const dc = costOf(kind);
    if (!placeOk(kind, c, r) && !(BUILD[kind].w > 1 && placeOk(kind, c - 1, r))) { if (kind === 'mine') { toast('Baňa sa dá postaviť len na zlatej rude'); AUDIO.play('deny'); return false; } dropTool(); return false; }
    if (!canPlace(c, r, kind) && canPlace(c - 1, r, kind)) c--; // široká budova sa zmestí, keď ju posunieme o políčko doľava
    if (kind === 'mine' && !occAt(c, r) && !oreAt(c, r)) { toast('Baňa sa dá postaviť len na zlatej rude'); AUDIO.play('deny'); return false; }
    if (!canPlace(c, r, kind)) { AUDIO.play('deny'); return false; } // políčko je obsadené
    if (bldFull(kind)) { toast(limitMsg(kind)); AUDIO.play('deny'); st.tool = null; renderBuild(); return false; }
    if (st.gold < dc) { toast('Nedostatok zlata'); AUDIO.play('deny'); return false; }
    snapshot();
    st.gold -= dc;
    addBuilding(kind, c, r); stats.builds++;
    AUDIO.play('build');
    const cx = tileX(c) + (BUILD[kind].w || 1) * T / 2, cy = tileY(r) + T / 2;
    for (let k = 0; k < 8; k++) part(cx + (Math.random() - 0.5) * 12, cy + 4, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.4, '#c6a272', 60);
    if (st.gold < dc || bldFull(kind)) st.tool = null;
    renderBuild();
    return true;
  }

  // ťuk na radnicu: jej políčka, a strecha nad ňou len keď nie je vybraná stavba a políčko nad radnicou je voľné
  // (inak by sa tesne nad radnicu nedalo stavať ani vybrať stavbu, ktorá tam stojí)
  function hallHit(x, y) {
    const c = Math.floor((x - G.gx0) / T), r = Math.floor((y - G.gy0) / T), hr = hallRect();
    if (inHall(c, r)) return true;
    return !st.tool && x >= hr.x0 && x < hr.x1 && y >= hr.y0 - 8 && y < hr.y0 && !occAt(c, r);
  }
  // ťuk mimo stavebnej zóny so zvolenou stavbou: bez hlášky, stavba sa len odznačí
  const dropTool = () => { st.tool = null; st.sel = null; st.moving = null; AUDIO.play('click'); renderBuild(); };
  function tapBuild(x, y) {
    const c = Math.floor((x - G.gx0) / T), r = Math.floor((y - G.gy0) / T);
    if (c < 0 || c >= G.cols || r < 0 || r >= G.rows) { if (st.tool) dropTool(); return; }
    if (isPave(st.tool) && inZone(c, r)) { placeAt(st.tool, c, r); return; } // dlažba ide aj pod budovy a radnicu
    if (hallHit(x, y)) { st.sel = HALL; st.tool = null; renderBuild(); return; }
    const o = occAt(c, r);
    if (o && o !== HALL) { st.sel = o; st.tool = null; renderBuild(); return; }
    if (st.tool) { placeAt(st.tool, c, r); return; }
    st.sel = null; renderBuild();
  }

  const evPos = ev => {
    const r = screen.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H + Math.round(camY) };
  };
  const evTile = p => ({ c: Math.floor((p.x - G.gx0) / T), r: Math.floor((p.y - G.gy0) / T) });

  // hradby: ťuk = jedna, ťahanie = náhľad radu s cenou, pustením prsta sa postaví (kým stačí zlato)
  let drag = null;                        // {path: [{c, r}], last}
  const wallFree = (c, r, kind) => placeOk(kind || 'wall', c, r) && !inHall(c, r) && !occAt(c, r) && !siegeOn(c, r); // hradby a koly v zóne, plot a bahno do 10. radu
  const paveFree = (c, r) => inZone(c, r) && !st.paving[c + ',' + r]; // dlažba ide aj pod budovy a radnicu
  const dragFree = (c, r) => drag && isPave(drag.kind) ? paveFree(c, r) : wallFree(c, r, drag && drag.kind);
  const dragAfford = () => Math.floor(st.gold / costOf(drag ? drag.kind : 'wall'));
  const wallsAfford = () => Math.floor(st.gold / costOf('wall'));
  function placeWall(c, r, kind) { // hradba alebo koly
    kind = kind || 'wall';
    st.gold -= costOf(kind);
    addBuilding(kind, c, r); stats.builds++;
    for (let k = 0; k < 5; k++) part(tileX(c) + 8 + (Math.random() - 0.5) * 12, tileY(r) + 12, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.4, '#c6a272', 60);
  }
  // ---- presúvanie stavieb (podržať prst na stavbe a potiahnuť) ----
  let bdrag = null;                       // ťahaná stavba {b, start, hover, moved, armed}
  const HOLD_MS = 350;                    // po takomto podržaní prsta sa stavba chytí na presun
  let pdrag = null;                       // ťahanie novej stavby na miesto {kind, t: políčko pod prstom alebo null}
  let vscroll = null;                     // posúvanie bojiska prstom pri budovaní {y0, v0, moved, p}
  let cardPress = null, suppressCardClick = false; // stlačená karta v paneli (ťah začne po pohnutí prstom)
  let lastTap = null;                     // posledný ťuk na stavbu – pre dvojťuk na hradbu
  // celý súvislý rad hradieb (susedia hore/dole/vľavo/vpravo, vrátane brán)
  function wallRow(start) {
    const seen = new Set([start]), q = [start];
    while (q.length) {
      const w = q.pop();
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = occAt(w.c + dc, w.r + dr);
        if (o && o !== HALL && o.kind === 'wall' && !seen.has(o)) { seen.add(o); q.push(o); }
      }
    }
    return [...seen];
  }
  const canMoveTo = (b, c, r) => { for (let k = 0; k < bW(b); k++) if (!placeOk(b.kind, c + k, r) || inHall(c + k, r) || (occAt(c + k, r) && occAt(c + k, r) !== b)) return false; return true; };
  function moveBuilding(b, c, r) {
    if (b.c === c && b.r === r) return true;
    if (!canMoveTo(b, c, r)) { AUDIO.play('deny'); return false; } // sem sa stavba presunúť nedá
    snapshot();
    const ox = bCenter(b).x, oy = tileY(b.r) + T / 2;
    b.c = c; b.r = r;
    rebuildOcc();
    for (let k = 0; k < 6; k++) part(ox + (Math.random() - 0.5) * 12, oy + 4, (Math.random() - 0.5) * 20, -Math.random() * 15, 0.4, '#c6a272', 60);
    for (let k = 0; k < 8; k++) part(tileX(c) + 8 + (Math.random() - 0.5) * 12, tileY(r) + 12, (Math.random() - 0.5) * 30, -Math.random() * 20, 0.4, '#c6a272', 60);
    AUDIO.play('build');
    st.sel = b; st.selGroup = null; st.tool = null; st.moving = null;
    renderBuild();
    return true;
  }

  screen.addEventListener('pointerdown', ev => {
    const p = evPos(ev);
    if (st.phase === 'battle') { // ťah = posúvanie (aj nad vrch bojiska, spod horného panela), ťuk = salva
      vscroll = { y0: ev.clientY, v0: st.viewUp || 0, moved: false, p };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    if (st.phase === 'battle' && p.y > 4) { tapBattle(p.x, p.y); return; }
    if (st.phase === 'map') {
      mapDrag = { y0: ev.clientY, x0: ev.clientX, cam0: mapCam, camX0: mapCamX, moved: false, p };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    if (st.phase !== 'build') return;
    if (isAssault()) { // útok na hrad: ťah = posúvanie bojiska (pohľad na hrad), ťuk = rozostavenie vojska
      vscroll = { y0: ev.clientY, v0: st.viewUp || 0, moved: false, p, deploy: true };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    if (st.siegePick || (!st.tool && siegeAt(p.x, p.y))) { tapSiege(p.x, p.y); return; } // štartové miesto obliehacieho stroja
    const t = evTile(p);
    if (isPave(st.tool) && inZone(t.c, t.r)) { // dlažba: ťuk = jedna (alebo zobrať), ťah = celá plocha (aj pod radnicou)
      drag = { kind: st.tool, path: paveFree(t.c, t.r) ? [t] : [], last: t, start: t, moved: false };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    const o = occAt(t.c, t.r);
    if (o && o !== HALL) { // stavba: ťuk = výber, podržanie prsta = chytí sa a ťahom sa presunie, skorý ťah = posúvanie bojiska
      const bd = bdrag = { b: o, start: t, hover: t, moved: false, armed: false, y0: ev.clientY, x0: ev.clientX, v0: st.viewUp || 0, p };
      bd.timer = setTimeout(() => {
        if (bdrag !== bd || st.phase !== 'build') return;
        bd.armed = true;
        st.sel = o; st.selGroup = null; st.tool = null;
        AUDIO.play('click'); renderBuild();
        try { navigator.vibrate && navigator.vibrate(15); } catch (e) { }
      }, HOLD_MS);
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    if ((st.tool === 'wall' || st.tool === 'stake' || st.tool === 'hedge' || st.tool === 'mud') && wallFree(t.c, t.r, st.tool)) {
      drag = { kind: st.tool, path: [t], last: t };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    const onHall = hallHit(p.x, p.y);
    if (st.tool && st.tool !== 'wall' && !onHall) { // prst po mape: náhľad, postaví sa po pustení
      pdrag = { kind: st.tool, t };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    if (!st.tool && !onHall) { // bez zvolenej stavby: ťah = posúvanie bojiska, ťuk = výber
      vscroll = { y0: ev.clientY, v0: st.viewUp || 0, moved: false, p };
      try { screen.setPointerCapture(ev.pointerId); } catch (e) { }
      return;
    }
    tapBuild(p.x, p.y);
  });
  // políčko pod prstom pri ťahaní novej stavby (null, keď je prst nad panelom alebo mimo mapy)
  function pdragTile(ev) {
    const sr = screen.getBoundingClientRect(), br = $('build').getBoundingClientRect();
    if (ev.clientX < sr.left || ev.clientX > sr.right || ev.clientY < sr.top || ev.clientY > sr.bottom) return null;
    if (!$('build').hidden && ev.clientY >= br.top) return null;
    const t = evTile(evPos(ev));
    return t.c >= 0 && t.c < G.cols && t.r >= 0 && t.r < G.rows ? t : null;
  }
  window.addEventListener('pointermove', ev => {
    const cdx = cardPress ? ev.clientX - cardPress.x : 0, cdy = cardPress ? ev.clientY - cardPress.y : 0;
    if (cardPress && !pdrag && cdy < -10 && -cdy > Math.abs(cdx)) { // karta ťahaná hore k mape (do strany = posúvanie palety)
      pdrag = { kind: cardPress.kind, t: null };
      st.tool = cardPress.kind; st.sel = null; st.moving = null; suppressCardClick = true;
      renderBuild();
    }
    if (pdrag && st.phase === 'build') pdrag.t = pdragTile(ev);
  });
  window.addEventListener('pointerup', ev => {
    cardPress = null;
    setTimeout(() => { suppressCardClick = false; }, 0); // prípadný klik po ťahu príde ešte pred týmto
    if (!pdrag) return;
    const pd = pdrag; pdrag = null;
    if (st.phase !== 'build') return;
    const t = pdragTile(ev);
    if (!t) { // pustené nad panelom – nič sa nestavia; vedľa mriežky na bojisku sa stavba odznačí
      const sr = screen.getBoundingClientRect(), br = $('build').getBoundingClientRect();
      if (ev.clientX >= sr.left && ev.clientX <= sr.right && ev.clientY >= sr.top && ev.clientY < (!$('build').hidden ? br.top : sr.bottom)) { dropTool(); return; }
      renderBuild(); return;
    }
    placeAt(pd.kind, t.c, t.r);
  });
  window.addEventListener('pointercancel', () => { cardPress = null; pdrag = null; });
  // keď už prst ťahá stavbu z karty, prehliadač nesmie pohyb do strany zobrať ako posúvanie palety (zrušil by ťah)
  // (ani v prvých pixeloch ťahu hore, kým sa ťah ešte nezačal – inak by prehliadač mohol posúvanie rozbehnúť skôr)
  // len na palete: sledovanie dotyku, ktoré smie zakázať posúvanie, by na celom okne brzdilo každé posúvanie prstom v hre aj v menu
  $('palette').addEventListener('touchmove', ev => {
    if (!ev.cancelable || (!pdrag && !cardPress)) return;
    const t = ev.touches[0], dx = cardPress && t ? t.clientX - cardPress.x : 0, dy = cardPress && t ? t.clientY - cardPress.y : 0;
    if (pdrag || (dy < -3 && -dy > Math.abs(dx))) ev.preventDefault();
  }, { passive: false });
  screen.addEventListener('pointermove', ev => {
    if (pdrag) return;
    if (vscroll && (st.phase === 'build' || st.phase === 'battle')) {
      const r = screen.getBoundingClientRect(), dy = (ev.clientY - vscroll.y0) / r.height * H;
      if (Math.abs(dy) > 4) vscroll.moved = true;
      if (vscroll.moved) st.viewUp = vscroll.v0 + dy;
      return;
    }
    if (mapDrag && st.phase === 'map') {
      const r = screen.getBoundingClientRect();
      const dy = (ev.clientY - mapDrag.y0) / r.height * H, dx = (ev.clientX - mapDrag.x0) / r.width * W;
      if (Math.hypot(ev.clientX - mapDrag.x0, ev.clientY - mapDrag.y0) > 10) mapDrag.moved = true; // prst sa pri ťuku trochu pohne – to ešte nie je posun
      if (mapDrag.moved) { mapCam = clampMap(mapDrag.cam0 - dy); mapCamTarget = mapCam; mapCamX = clampMapX(mapDrag.camX0 - dx); mapCamXTarget = mapCamX; }
      return;
    }
    if (bdrag && st.phase === 'build') {
      if (!bdrag.armed) { // prst sa pohol skôr, než stavbu chytil: posúva sa bojisko
        if (Math.hypot(ev.clientX - bdrag.x0, ev.clientY - bdrag.y0) < 8) return;
        clearTimeout(bdrag.timer);
        vscroll = { y0: bdrag.y0, v0: bdrag.v0, moved: true, p: bdrag.p }; bdrag = null;
        const r = screen.getBoundingClientRect();
        st.viewUp = vscroll.v0 + (ev.clientY - vscroll.y0) / r.height * H;
        return;
      }
      const t = evTile(evPos(ev));
      if (t.c !== bdrag.start.c || t.r !== bdrag.start.r) bdrag.moved = true;
      bdrag.hover = t;
      return;
    }
    if (!drag || st.phase !== 'build') return;
    const t = evTile(evPos(ev));
    if (t.c === drag.last.c && t.r === drag.last.r) return;
    drag.moved = true;
    // prejdi všetky políčka medzi poslednou a aktuálnou pozíciou (aby rýchly ťah nič nepreskočil)
    let { c, r } = drag.last;
    while (c !== t.c || r !== t.r) {
      const dc = t.c - c, dr = t.r - r;
      if (Math.abs(dc) >= Math.abs(dr)) c += Math.sign(dc); else r += Math.sign(dr);
      const back = drag.path.findIndex(q => q.c === c && q.r === r);
      if (back >= 0) drag.path.length = back + 1;          // návrat prstom späť skráti rad
      else if (dragFree(c, r)) drag.path.push({ c, r });
    }
    drag.last = t;
  });
  const endDrag = ev => {
    if (vscroll) {
      const v = vscroll; vscroll = null;
      if (!v.moved && st.phase === 'build') { if (!v.deploy) tapBuild(v.p.x, v.p.y); else if (ev && ev.type === 'pointerup') tapDeploy(v.p); }
      if (!v.moved && st.phase === 'battle' && ev && ev.type === 'pointerup') tapBattle(v.p.x, v.p.y);
      return;
    }
    if (mapDrag) { // krátky ťuk bez posunu = výber misie
      const md = mapDrag; mapDrag = null;
      if (!md.moved && st.phase === 'map') tapMap(md.p.x, md.p.y);
      return;
    }
    if (bdrag) {
      const bd = bdrag; bdrag = null; clearTimeout(bd.timer);
      if (st.phase !== 'build') return;
      if (bd.armed && !bd.moved) return; // podržal a pustil na mieste: stavba zostáva označená
      if (!bd.moved) {
        const now = performance.now(), dbl = lastTap && lastTap.b === bd.b && now - lastTap.t < 400;
        lastTap = dbl ? null : { b: bd.b, t: now };
        st.sel = bd.b; st.selGroup = dbl ? (bd.b.kind === 'wall' ? wallRow(bd.b) : st.blds.filter(x => x.kind === bd.b.kind)) : null; st.tool = null; st.moving = null;
        AUDIO.play('click'); renderBuild();
      }
      else moveBuilding(bd.b, bd.hover.c, bd.hover.r);
      return;
    }
    if (drag) {
      const dr = drag, path = dr.path, n = Math.min(path.length, dragAfford()); drag = null;
      if (st.phase !== 'build') return;
      if (isPave(dr.kind) && !dr.moved && !path.length) { placePaving(dr.start.c, dr.start.r, dr.kind); return; } // ťuk na dlažbu ju zoberie
      if (n < path.length) { toast('Nedostatok zlata'); AUDIO.play('deny'); }
      if (n > 0) {
        snapshot();
        for (const q of path.slice(0, n)) {
          if (isPave(dr.kind)) { st.paving[q.c + ',' + q.r] = PAVE[dr.kind]; st.gold -= costOf(dr.kind); }
          else placeWall(q.c, q.r, dr.kind);
        }
        AUDIO.play('build');
      }
      if (st.gold < costOf(dr.kind)) st.tool = null;
      renderBuild();
    }
  };
  screen.addEventListener('pointerup', endDrag);
  screen.addEventListener('pointercancel', endDrag);

  $('nextWave').addEventListener('click', startWave);
  // prepínač armády útok / obrana (vidno ho v boji, keď má hráč vojsko)
  function syncStance() {
    const b = $('stanceBtn'), atk = armyAttacks();
    b.hidden = !st.blds.some(q => homeUnit(q) || q.kind === 'range'); // obliehacie stroje sa ním neriadia
    b.className = atk ? 'attack' : 'defend';
    b.querySelector('img').src = atk ? UI_ICONS.swords : UI_ICONS.shieldDefend;
    b.querySelector('span').textContent = atk ? 'ÚTOK' : 'OBRANA';
  }
  // ovládač hrdinu (kruh vľavo dole): vychýlenie gombíka = smer a rýchlosť chôdze; po pustení hrdina ostane stáť a bráni miesto (ako po dvojťuku)
  const JOY_R = 33; // o koľko px sa gombík môže vychýliť
  let joyId = null;
  function joyMove(ev) {
    const el = $('joy'), r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = ev.clientX - cx, dy = ev.clientY - cy; const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
    el.style.setProperty('--jx', dx + 'px'); el.style.setProperty('--jy', dy + 'px');
    st.joy = { x: dx / JOY_R, y: dy / JOY_R };
  }
  function joyEnd() {
    const el = $('joy'); joyId = null; el.classList.remove('on'); el.style.setProperty('--jx', '0px'); el.style.setProperty('--jy', '0px');
    const k = st.king, was = st.joy && st.joy.moved; st.joy = null;
    if (was && k && !k.dead && st.phase === 'battle') { k.post = { x: k.x, y: k.y }; k.tgt = null; k.next = null; syncHeroHome(); } // ostane, kde ho hráč doviedol
  }
  $('joy').addEventListener('pointerdown', ev => {
    ev.stopPropagation(); ev.preventDefault();
    if (!kingUp()) { AUDIO.play('deny'); hint(heroFell()); return; }
    joyId = ev.pointerId; try { $('joy').setPointerCapture(ev.pointerId); } catch (e) { } $('joy').classList.add('on'); joyMove(ev);
  });
  $('joy').addEventListener('pointermove', ev => { if (ev.pointerId === joyId) { ev.stopPropagation(); joyMove(ev); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('joy').addEventListener(t, ev => { if (ev.pointerId === joyId) { ev.stopPropagation(); joyEnd(); } });
  // ovládač je vidieť len v boji, kým hrdina stojí na nohách
  let joyVis = null;
  function syncJoy() {
    const v = st.phase === 'battle' && !!st.king && !st.king.dead && !isAssault();
    if (v === joyVis) return; joyVis = v; $('joy').hidden = !v;
    if (!v && joyId != null) joyEnd();
  }
  // chôdza podľa ovládača: rovno daným smerom, hradby a radnica ju zastavia (skúsi sa aj kĺzanie pozdĺž nich), nie mimo bojiska
  function heroJoy(k, dt) {
    const j = st.joy, m = Math.min(1, Math.hypot(j.x, j.y));
    if (m < 0.18) return false; // mŕtva zóna v strede: hrdina bojuje sám
    j.moved = true; k.tgt = null; k.aim = null; k.next = null;
    if (dropHits(k)) k.cd = Math.min(k.cd, 0.2); // nedokončený úder nepadol – udrie hneď, ako zastane
    k.swing = 0; // rozbehnutý úder sa zruší – inak by švih (odpočítava ho len boj) zamrzol a hrdina by sa v snímke útoku šmýkal
    const s = (k.spd || 26) * waterMul(k) * (0.35 + 0.65 * m) * dt, ux = j.x / Math.hypot(j.x, j.y), uy = j.y / Math.hypot(j.x, j.y);
    const hr = hallRect();
    const ok = (x, y) => { if (x < G.gx0 + 4 || x > G.gx0 + G.cols * T - 4 || y < G.gy0 + 6 || y > tileY(G.rows) - 2) return false; const t = tileAt(x, y); return knightPass(t.c, t.r) && occAt(t.c, t.r) !== HALL && !(x > hr.x0 && x < hr.x1 && y > hr.y0 && y < hr.y1); };
    const nx = k.x + ux * s, ny = k.y + uy * s;
    if (ok(nx, ny)) { k.x = nx; k.y = ny; }
    else if (Math.abs(ux) > 0.2 && ok(nx, k.y)) k.x = nx;
    else if (Math.abs(uy) > 0.2 && ok(k.x, ny)) k.y = ny;
    if (hero8(heroDef().spr)) k.face8 = dir8(ux, uy);
    k.anim += s / 9; k._walkT = performance.now();
    k.okX = k.x; k.okY = k.y;
    const had = !!k.post; k.post = { x: k.x, y: k.y }; if (!had) syncHeroHome(); // stanovište ide s ním: kde ho hráč nechá, tam ostane a odtiaľ bojuje
    return true;
  }
  $('heroHome').addEventListener('click', ev => {
    ev.stopPropagation();
    const k = st.king; if (!k || !k.post) return;
    k.post = null; k.tgt = null; k.next = null; AUDIO.play('click'); syncHeroHome();
  });
  $('stanceBtn').addEventListener('click', ev => {
    ev.stopPropagation();
    st.stance = armyAttacks() ? 'defend' : 'attack';
    AUDIO.play('click'); syncStance();
  });
  $('undoBtn').addEventListener('click', doUndo);
  $('icoUndo').src = FINE_ICONS.undo; $('icoRepair').src = FINE_ICONS.hammer;
  $('warcryBtn').addEventListener('click', () => ability('warcry'));
  { // malá zlatá šípka na ikonke schopnosti, ktorá čaká na výber vylepšenia (2 px na bod kresby = jemná mriežka hry)
    const ROWS = ['....kk....', '...kwwk...', '..kwyyyk..', '.kwyyyygk.', 'kwyyyyyggk', 'kkkkyygkkk', '...kyygk..', '...kyygk..', '...kyggk..', '...kkkkk..'], C = { k: '#1c140e', w: '#fff7c8', y: '#f8d048', g: '#d89a24' };
    const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = cv.height = 10;
    ROWS.forEach((r, j) => [...r].forEach((c, i) => { if (C[c]) { x.fillStyle = C[c]; x.fillRect(i, j, 1, 1); } }));
    const url = cv.toDataURL();
    document.querySelectorAll('.spell').forEach(b => { const im = document.createElement('img'); im.className = 'pendUp'; im.alt = ''; im.src = url; b.appendChild(im); });
  }
  document.querySelectorAll('.spell').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); selectSpell(b.dataset.spell); }));
  $('repairBtn').addEventListener('click', () => {
    const rc = repairCost();
    if (!rc || st.gold < rc) return;
    undoStack = []; // opravu nemožno vrátiť (ani skoršie kroky – vrátili by poškodenie aj zlato)
    st.gold -= rc;
    for (const b of st.blds) if (BUILD[b.kind].hp) b.hp = bMaxHp(b);
    rebuildOcc(); renderBuild();
  });
  // obliehacie stroje: kupujú sa počas stavby v záložke Stroje, čakajú pri radnici
  // a vyrazia so začiatkom vlny; naraz najviac 2 z každého druhu (aj s tými, čo už sú na bojisku)
  const BUY = {
    ram:   { cost: 90,  siege: 'siegeRam',   get name() { return isUndead() ? 'Kostený baran' : isDesert() ? 'Amonov baran' : isElf() ? 'Jelení baran' : isNordic() ? 'Parné baranidlo' : 'Baranidlo'; }, get plural() { return isUndead() ? 'kostené barany' : isDesert() ? 'Amonove barany' : isElf() ? 'jelenie barany' : isNordic() ? 'parné baranidlá' : 'baranidlá'; } }, // nemŕtvi: kostený baran ide sám (undead-ram-art.js)
    cat:   { cost: 120, siege: 'siegeCat',   get name() { return isUndead() ? 'Lebkomet' : isDesert() ? 'Slnečný vrhač' : isOrc() ? 'Orkský vrhač' : isElf() ? 'Semenomet' : isNordic() ? 'Poľné delo' : 'Voz. katapult'; }, get plural() { return isUndead() ? 'lebkomety' : isOrc() ? 'orkské vrhače' : isDesert() ? 'slnečné vrhače' : isElf() ? 'semenomety' : isNordic() ? 'poľné delá' : 'katapulty'; } }, // nemŕtvi: lebkomet hádže horiace lebky (undead-catapult-art.js)
  };
  const SIEGE_MAX = 2;
  // ---- útok na hrad: posledná misia ostrova (za ľudí aj za orkov) ----
  // hráč nestavia: zlatkami z truhlice rozostaví vojsko do zóny radnice 1. úrovne a vyrazí na hrad;
  // radnicu hráč nemá; vyhrá, keď padne srdce hradu, prehrá, keď padne posledný vojak
  function isAssault() { return isAssaultM(st.mission) && !st.endless; }
  // oddiel na jedno políčko: n jednotiek za cenu cost (jednotky majú úroveň najlepších budov, ktoré hráč pozná)
  const ARMY = {
    knight: { home: 'barracks', n: 3, cost: 75 },
    gob:    { home: 'barracks', n: 6, cost: 60, orc: true }, // len orkovia: goblini s nožíkom (z baraku, treba ich vyskúmať)
    spear:  { home: 'armory',   n: 3, cost: 90 },
    rider:  { home: 'stables',  n: 2, cost: 90 },
    archer: { home: 'range',    n: 3, cost: 75 },
    falcon: { home: 'falconry', n: 2, cost: 70 },
    monk:   { home: 'chapel',   n: 1, cost: 60 },
    ram:    { siege: 'ram',   n: 1, cost: 120 },
    cat:    { siege: 'cat',   n: 1, cost: 150 },
  };
  const ASSAULT_BACK = 0.5; // pri prehre sa vráti polovica minutých zlatiek
  // na útok treba v truhlici aspoň 70 % sumy, za ktorú automatický hráč hrad spoľahlivo dobyl (dev/assault-sim.js: ~3000 za ľudí, ~2500 za orkov);
  // s menším vojskom by útok nemal zmysel, s minimom sa dá ešte vyhrať aj prehrať
  const GUARD_R = 100, GUARD_PER = 2; // obranca vyrazí na vojsko bližšie než GUARD_R; strážcov na jednu liaheň
  const armyNear = (e, rad) => (st.king && !st.king.dead && Math.hypot(st.king.x - e.x, st.king.y - e.y) < rad) ||
    st.soldiers.some(u => !u.dead && Math.hypot(u.x - e.x, u.y - e.y) < rad);
  const armyName = k => ARMY[k].siege ? BUY[k].name : KTYPES[k] ? KTYPES[k].name
    : { archer: isOrc() ? 'Goblin strelec' : isDesert() ? 'Puškár' : isNordic() ? 'Kušostrelec' : 'Lukostrelec', falcon: isOrc() ? 'Netopier' : isUndead() ? 'Duch' : isDesert() ? 'Pavúk' : isElf() ? 'Roj svetlušiek' : isNordic() ? 'Vrtuľník' : 'Sokol', monk: isOrc() ? 'Šaman' : isUndead() ? 'Nekromant' : isDesert() ? 'Kňaz slnka' : isElf() ? 'Druidka' : isNordic() ? 'Kuchár' : 'Mních' }[k];
  const armyN = k => k === 'falcon' && isDesert() ? 3 : ARMY[k].n; // pavúkov je v oddiele viac (sú slabší ako sokoly)
  const armyIcon = k => ARMY[k].siege ? ICONS['u_' + BUY[k].siege] : ICONS['u_' + k];
  const armyTech = k => ARMY[k].siege ? BUY[k].siege : k === 'gob' ? 'gobknife' : isOrc() ? ARMY[k].home : { spear: 'armory' }[k] || ARMY[k].home; // ľudia: kopijníci z kasární
  const armyOpen = k => ARMY[k].siege ? has(BUY[k].siege) : has(armyTech(k));
  const armyUnlock = k => unlockMissionOf(armyTech(k));
  const depAt = (c, r) => st.deps.find(d => d.c === c && d.r === r);
  const depSiege = k => st.deps.filter(d => d.key === k).length;
  // oddiel na políčku (c, r): jednotky stoja v zóne a vyrazia, keď hráč ťukne Do útoku
  function deployArmy(k, c, r) {
    const a = ARMY[k];
    if (!inZone(c, r) || (occAt(c, r) && occAt(c, r) !== HALL) || depAt(c, r)) { AUDIO.play('deny'); return false; } // radnica tu nie je – aj jej políčka sú voľné
    if (a.siege && depSiege(k) >= SIEGE_MAX) { toast('Najviac ' + SIEGE_MAX + '× ' + armyName(k).toLowerCase()); AUDIO.play('deny'); return false; }
    if (st.gold < a.cost) { toast('V truhlici nie je dosť zlatiek'); AUDIO.play('deny'); return false; }
    const id = ++st.depN, lvl = Math.max(1, resLvl(a.home || 'barracks')), b = { // oddiel má úroveň, akú má hráč vyskúmanú pre jeho budovu
      kind: a.home || 'barracks', lvl, c, r, army: true, mode: k === 'spear' ? 'spear' : k === 'gob' ? 'gob' : null }, n0 = st.soldiers.length;
    if (a.siege) { const p = siegeCellPos(c, r); spawnSiege(a.siege, p.x, p.y); }
    else for (let i = 0; i < armyN(k); i++) {
      if (k === 'archer') spawnArcher(b, true);
      else if (k === 'falcon' && isDesert()) spawnKnight(b, true); // púštni: pavúky (pozemní, prelezú hradby)
      else if (k === 'falcon') { const hp = falconHp(b); st.soldiers.push({ home: b, fly: true, rage5: bloodRage(b), x: 0, y: 0, hp, max: hp, dmg: falconDmg(b) * topMul(b), spd: isNordic() ? HELI.spd : 52, gold: goldArmor(b), cd: 0.3, tgt: null, anim: Math.random() * 2, flash: 0, dead: false, slot: st.soldierN++ }); }
      else if (k === 'monk') { if (isElf()) grassPx(); const h = HELPERS.chapel, hp = h.hp * lvlMul(b, 0.3); st.soldiers.push({ home: b, helper: 'chapel', x: 0, y: 0, hp, max: hp, spd: h.spd, spr: h.spr, rate: h.rate(b), cd: 0, tgt: null, anim: 0, flash: 0, swing: 0, dead: false }); }
      else spawnKnight(b, true);
    }
    const us = st.soldiers.slice(n0), cx = tileX(c) + T / 2, cy = tileY(r) + T / 2 + 3;
    us.forEach((u, i) => { // oddiel stojí na svojom políčku vedľa seba
      u.dep = id; u.val = a.cost / us.length;
      if (k === 'monk') u.face8 = 6; // mních / šaman stojí otočený na sever, k hradu (inak by sa pozeral k nám)
      if (!a.siege) { u.x = cx + (i - (us.length - 1) / 2) * 4; u.y = cy - (u.fly ? 10 : 0) + (i % 2) * 2; }
    });
    st.deps.push({ id, key: k, c, r, cost: a.cost });
    st.gold -= a.cost;
    AUDIO.play('build');
    for (let q = 0; q < 8; q++) part(cx + (Math.random() - 0.5) * 12, cy, (Math.random() - 0.5) * 30, -Math.random() * 16, 0.4, '#c6a272', 50);
    return true;
  }
  function undeploy(d) {
    st.soldiers = st.soldiers.filter(u => u.dep !== d.id);
    st.deps = st.deps.filter(q => q !== d);
    st.gold += d.cost;
    AUDIO.play('sell');
  }
  // ťuk do zóny počas rozostavovania: na oddiel = vráti ho do truhlice, na voľné políčko = postaví zvolený oddiel
  function tapDeploy(p) {
    const t = evTile(p), d = depAt(t.c, t.r);
    if (d) undeploy(d);
    else if (st.armyPick) { const k = st.armyPick; if (deployArmy(k, t.c, t.r) && (st.gold < ARMY[k].cost || (ARMY[k].siege && depSiege(k) >= SIEGE_MAX))) st.armyPick = null; }
    else { toast('Vyber oddiel a ťukni do zóny'); return; }
    renderBuild(); updateHud();
  }
  // zlatky zo živých jednotiek (pri výhre sa vrátia do truhlice)
  const armyLeft = () => Math.round(st.soldiers.reduce((t, u) => t + (!u.dead && u.val ? u.val : 0), 0));
  // obrancovia hradu: liahne priebežne vypúšťajú svoje jednotky, srdce pod polovicou zdravia privolá veľkráľa
  function updateAssault(dt) {
    const C = st.camp;
    if (!C) return;
    // poistka: obranca na zemi nikdy neostane v hradbe (postrčenie, odhodenie) – vráti sa na posledné voľné miesto
    const cb = campBlocks();
    for (const e of st.enemies) {
      if (e.dead || e.d.fly || !e.guard || e.unstuck > 0 || foeClimbs(e)) continue;
      const t = tileAt(e.x, e.y);
      if (!cb[t.r * G.cols + t.c]) { e.okX = e.x; e.okY = e.y; }
      else if (e.okX != null) { e.x = e.okX; e.y = e.okY; e.kb = null; }
    }
    const live = st.enemies.filter(e => !e.dead && !e.d.mends).length, spawns = C.parts.filter(o => o.role === 'spawn' && o.hp > 0);
    for (const o of spawns) { // každá liaheň drží pri sebe najviac GUARD_PER strážcov, padlých dopĺňa
      o.spT = (o.spT == null ? 1 + Math.random() * 3 : o.spT) - dt;
      if (o.spT > 0) continue;
      o.spT = 10 + Math.random() * 4;
      if (live >= 4 * GUARD_PER + spawns.length || st.enemies.filter(e => !e.dead && e.from === o).length >= GUARD_PER) continue;
      const types = o.units || [].concat(o.skin.unit), e = spawnEnemy({ type: foeKind(types[Math.floor(Math.random() * types.length)], campRace()), hpMul: st.assaultHp });
      e.x = o.x + (Math.random() - 0.5) * 6; e.y = o.y - 2; e.from = o; e.look = campRace(); // vyjde v liahni (rasy tábora) (pod ňou môže byť hradba)
      e.guard = { x: Math.max(G.gx0 + 6, Math.min(G.gx0 + G.cols * T - 6, o.x + (Math.random() - 0.5) * 20)), y: o.y + 8 + Math.random() * 14 };
      { const gt = tileAt(e.guard.x, e.guard.y), cb = campBlocks(); if (cb[gt.r * G.cols + gt.c]) e.guard = { x: o.x, y: o.y + 3 }; } // strážne miesto nie v hradbe
      for (let k = 0; k < 6; k++) part(o.x, o.y, (Math.random() - 0.5) * 24, -Math.random() * 12, 0.4, '#c6a272', 40);
    }
    const keep = C.parts.find(o => o.role === 'keep');
    if (keep && keep.hp > 0 && keep.hp < keep.max * 0.5 && !st.assaultKing) { // srdce pod polovicou: z hradu vyrazí veľkráľ
      st.assaultKing = true;
      const e = spawnEnemy({ type: 'orcKing', hpMul: TIERS[st.tier || 0].hp * 0.75 });
      e.x = keep.x; e.y = keep.y + 4; e.look = campRace(); e.guard = { x: keep.x, y: keep.y + 14 }; banner((foeRace() === 'human' ? 'Veliteľ jazdy' : ENEMY.orcKing.name) + ' vyrazil z hradu!');
    }
    if (!C.parts.some(o => o.role === 'keep' && o.hp > 0)) { missionWon(); return; }
    if (!st.soldiers.some(u => !u.dead && !u.helper)) gameOver(); // padol posledný vojak (hrdina sám hrad nedobyje)
  }
  // obranca hradu: ide na najbližšiu jednotku vojska pri svojom strážnom mieste a bije sa s ňou (strelec strieľa),
  // inak sa vráti na stráž; po zemi obchádza hradby tábora a chodí bránou, netopier letí ponad
  function assaultFoe(e, dt, sp, attack) {
    let tg = e.foe && !e.foe.dead && !(e.foe.down > 0) ? e.foe : null, td = tg ? Math.hypot(tg.x - e.x, tg.y - e.y) : 1e9;
    if (!tg) {
      const us = st.king && !st.king.dead ? st.soldiers.concat([st.king]) : st.soldiers;
      for (const u of us) {
        if (u.dead || (u.fly && !e.d.fly && !foeRange(e)) || Math.hypot(u.x - e.guard.x, u.y - e.guard.y) > GUARD_R * 1.4) continue;
        const d = Math.hypot(u.x - e.x, u.y - e.y);
        if (d < td) { td = d; tg = u; }
      }
    }
    if (!tg) { e.foe = null; if (e.d.fly) moveTo(e, e.guard.x, e.guard.y, sp, dt); else campStep(e, e.guard.x, e.guard.y, sp, dt); return; }
    e.aimP = { x: tg.x, y: tg.y };
    if (foeRange(e) && td <= foeRange(e)) { attack(() => foeShoot(e, tg, tg.x, tg.y - (tg.fly ? 16 : 6))); return; }
    if (td < foeReach(e, tg)) { e.foe = tg; attack(() => foeStrike(e, tg, e.d.atk * 0.7)); return; }
    if (e.d.fly || tg.fly || foeClimbs(e)) { e.anim += dt * 8; moveTo(e, tg.x, tg.y, sp, dt); return; }
    campStep(e, tg.x, tg.y, sp, dt);
  }
  // krok obrancu k bodu (tx, ty) po zemi: obchádza stojace hradby tábora a chodí bránou
  function campStep(e, tx, ty, sp, dt) {
    const a = tileAt(e.x, e.y), b = tileAt(tx, ty);
    if (a.c === b.c && a.r === b.r) { moveTo(e, tx, ty, sp, dt); return; }
    const P = st.ePaths && st.ePaths.v === st.campV ? st.ePaths : (st.ePaths = { v: st.campV, m: new Map(), pass: null });
    if (!P.pass) { const cb = campBlocks(); P.pass = cb.map(v => v ? 0 : 1); }
    const goal = b.r * G.cols + b.c;
    let dist = P.m.get(goal);
    if (!dist) { if (P.m.size > 60) P.m.clear(); dist = distField(goal, P.pass); P.m.set(goal, dist); }
    let best = null, bd = dist[a.r * G.cols + a.c];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = a.c + dc, nr = a.r + dr;
      if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
      const v = dist[nr * G.cols + nc];
      if (v < bd) { bd = v; best = { c: nc, r: nr }; }
    }
    if (!best) { moveTo(e, tx, ty, sp, dt); return; }
    moveTo(e, tileX(best.c) + T / 2 + e.jx * 0.4, tileY(best.r) + T / 2 + 3, sp, dt);
  }
  // ---- vojsko pri útoku na hrad: bez šíku. Pešiak sa bije s obrancom pri sebe, inak búra najbližšiu stavbu hradu,
  // ku ktorej vedie cesta (najprv hradby a brány, za nimi to, čo sa otvorí); lukostrelec podíde na dostrel ----
  // políčka, kam sa vojsko dostane zo zóny (hradby a brány tábora neprejde); pamätá sa, kým sa nezbúra hradba
  function armyReach() {
    if (st.aReach && st.aReach.v === st.campV && st.aReach.camp === st.camp) return st.aReach.r;
    const n = G.cols * G.rows, r = new Uint8Array(n), q = [];
    for (let row = zoneTopRow(); row < G.rows; row++) for (let c = zoneCol0(); c < zoneCol1(); c++) if (knightPass(c, row)) { r[row * G.cols + c] = 1; q.push(row * G.cols + c); }
    while (q.length) {
      const i = q.pop(), c = i % G.cols, row = (i / G.cols) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = row + dr, ni = nr * G.cols + nc;
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows || r[ni] || !knightPass(nc, nr)) continue;
        r[ni] = 1; q.push(ni);
      }
    }
    st.aReach = { v: st.campV, camp: st.camp, r };
    return r;
  }
  // stavba hradu, na ktorú vojak dosiahne: miesto vedľa nej (najradšej pod ňou), kam sa dá dôjsť; null = je za hradbou
  function campSpot(o, u) {
    const R = armyReach(), [w, h] = campSize(o.skin);
    let best = null, bd = 1e9;
    for (let r = o.r - 1; r <= o.r + h; r++) for (let c = o.c - 1; c <= o.c + w; c++) {
      const inside = c >= o.c && c < o.c + w && r >= o.r && r < o.r + h, edge = !inside && (c === o.c - 1 || c === o.c + w) !== (r === o.r - 1 || r === o.r + h);
      if ((!inside && !edge) || c < 0 || r < 0 || c >= G.cols || r >= G.rows || !R[r * G.cols + c]) continue;
      const x = tileX(c) + T / 2, y = tileY(r) + T / 2 + 3, d = Math.hypot(x - u.x, y - u.y) + (inside ? 12 : 0); // radšej vedľa než na stavbe
      if (d < bd) { bd = d; best = { x, y, d }; }
    }
    return best;
  }
  function nearestReachablePart(u, dt) { // cieľ sa prepočíta dvakrát za sekundu alebo keď padne
    u.ptT = (u.ptT || 0) - (dt || 0);
    if (u.pt && u.pt.o.hp > 0 && u.ptT > 0 && u.pt.v === st.campV) return u.pt;
    u.ptT = 0.5;
    let best = null, bd = 1e9;
    for (const o of campLive()) { if (Math.hypot(o.x - u.x, o.y - u.y) > bd + 40) continue; const sp = campSpot(o, u); if (sp && sp.d < bd) { bd = sp.d; best = { o, sp, v: st.campV }; } }
    return (u.pt = best);
  }
  // obranca, ku ktorému vojak dôjde (nestojí za hradbou ani na nej) – za ostatnými by sa motal okolo hradieb
  const reachFoe = e => { const t = tileAt(e.x, e.y); return !!armyReach()[t.r * G.cols + t.c]; };
  function assaultKnight(u, dt) {
    skipTick(u, dt);
    const reach = e => u.climb || u.gun || reachFoe(e); // pavúk prelezie hradby, puškár strieľa ponad ne // pavúk prelezie hradby tábora: dôjde ku každému obrancovi
    if (u.tgt && (u.tgt.dead || Math.hypot(u.tgt.x - u.x, u.tgt.y - u.y) > 70 || skipped(u, u.tgt) || !reach(u.tgt))) u.tgt = null;
    if (!u.tgt) u.tgt = u.ktype === 'rider' ? priorityEnemy(u.x, u.y, 60, e => (RIDER_PRIO(e) || (u.gun && e.d.fly)) && !skipped(u, e) && reach(e), u.gun) || nearestEnemy(u.x, u.y, ENGAGE + 10, true, e => !skipped(u, e) && reach(e), u.gun) : nearestEnemy(u.x, u.y, ENGAGE + 10, true, e => !skipped(u, e) && reach(e));
    if (u.tgt) { updateFighter(u, dt, u.x, u.y, 60, u.dmg, false, moveKnight); return; }
    const t = nearestReachablePart(u, dt);
    if (!t) { u.flash = Math.max(0, u.flash - dt); return; } // nič na dosah (všetko zbúrané)
    u.campT = t.o;
    strikeAt(u, t.o, t.sp, dt);
  }
  // úder do stavby hradu z miesta vedľa nej
  function strikeAt(u, o, sp, dt) {
    skipTick(u, dt); // vynechaní nepriatelia (bez cesty) sa po chvíli znova zvážia
    u.flash = Math.max(0, u.flash - dt); u.cd = Math.max(0, u.cd - dt); u.swing = Math.max(0, (u.swing || 0) - dt);
    const cry = st.cryT > 0, spd = (u.spd || 26) * (cry ? CRY_SPD : 1) * waterMul(u);
    const jx = ((u.slot || 0) % 3 - 1) * 4, jy = ((u.slot || 0) % 2) * 2; // viacerí pri jednej stavbe sa rozostúpia
    if (u.gun && Math.hypot(o.x - u.x, o.y - u.y) <= GUN.reach) { // puškár strieľa do stavby z dostrelu
      u.aimP = { x: o.x, y: o.y - 6 };
      if (u.cd > 0) return;
      u.cd = GUN.cd; u.swing = GUN.swing; u.run = 0;
      st.proj.push({ k: 'bullet', x: u.x, y: u.y - 12, tgt: null, tx: o.x + (Math.random() - 0.5) * 6, ty: o.y - 6, dmg: u.dmg * (cry ? cryDmg() : 1), spd: 380, splash: 0, vx: 0, vy: -1, campT: o });
      muzzleSmoke(u, st.proj[st.proj.length - 1]); AUDIO.play('bullet');
      return;
    }
    if (Math.hypot(sp.x + jx - u.x, sp.y + jy - u.y) > 3) { moveKnight(u, sp.x + jx, sp.y + jy, spd, dt); u.run = (u.run || 0) + spd * dt; return; }
    u.aimP = { x: o.x, y: o.y - 6 };
    if (u.cd > 0) return;
    u.cd = 0.8; u.swing = STRIKE.swing; u.run = 0;
    strikeLater(u, STRIKE.lag, () => { AUDIO.play('clang'); hitCamp(o, u.dmg * (cry ? cryDmg() : 1)); });
  }
  // lukostrelec: keď nemá na dostrel nikoho ani žiadnu stavbu, podíde k najbližšej stavbe, na ktorú vedie cesta
  function assaultArcherSpot(u) {
    const near = st.enemies.some(e => !e.dead && e.y > G.gy0 + 4 && Math.hypot(e.x - u.x, e.y - u.y) <= archReach());
    const part = nearestCampPart(u.x, u.y);
    if (near || (part && Math.hypot(part.x - u.x, part.y - u.y) <= archReach() - 6)) { u.fslot = { x: u.x, y: u.y }; return; }
    const t = nearestReachablePart(u, DT);
    u.fslot = t ? { x: t.sp.x, y: t.sp.y } : { x: u.x, y: u.y };
  }
  // odchod z rozbehnutého útoku (pauza → Ukončiť či Reštart) sa ráta ako prehra: vráti sa polovica minutých zlatiek
  function assaultForfeit() {
    if (!isAssault() || st.phase !== 'battle' || st.assaultDone) return;
    st.assaultDone = true; addChest(st.assaultSpent * ASSAULT_BACK);
  }
  // odchod z nekonečnej obrany (pauza → Ukončiť či Reštart): 10 % zarobeného zlata ide do truhlice ako pri páde radnice
  const LOSS_SHARE = 0.1;
  function endlessCashOut() {
    if (!st.endless || !(st.chestRun > 0)) return;
    const n = addChest(st.chestRun * LOSS_SHARE); st.chestRun = 0;
    if (n) toast('+' + n + ' zlatiek do truhlice');
  }
  const siegeCount = kind => st.soldiers.filter(s => s.siege === kind && !s.dead).length + st.siegeOrder.filter(o => o.key === kind).length;
  const canSiege = key => open(BUY[key].siege) && !campGone() && !st.endless; // v každej misii, keď je stroj raz odomknutý, kým stojí tábor hordy
  const campGone = () => !!st.camp && !isAssault() && campLive().length === 0; // celý tábor hordy zbúraný
  // kúpa stroja na miesto (x, y); bez miesta postaví stroj vedľa radnice (simulácia)
  function orderSiege(key, x, y) {
    const u = BUY[key];
    if (st.phase !== 'build' || !canSiege(key) || st.gold < u.cost || siegeCount(key) >= SIEGE_MAX) return false;
    if (x == null) { const p = freeSiegeSpot(G.hallCx); if (!p) return false; ({ x, y } = p); } // bez určeného miesta: voľné políčko pred zónou

    st.gold -= u.cost; st.siegeOrder.push({ key, x, y });
    return true;
  }
  // stroje kúpené počas stavby vyrazia so začiatkom vlny z miesta, ktoré im hráč určil
  function launchSiege() {
    for (const o of st.siegeOrder) spawnSiege(o.key, o.x, o.y);
    st.siegeOrder = []; st.siegePick = null;
  }
  // ---- štartové miesto strojov: ťuk na kartu stroja ho vyberie, ťuk na bojisko ho tam postaví;
  // ťuk na stroj na bojisku (kúpený alebo ten, čo prežil vlnu) ho zdvihne a ďalší ťuk ho presunie ----
  // stroj začína vždy za stavebnou plochou: v dvoch radoch políčok tesne pred zónou (smerom k nepriateľovi), nikdy v nej
  const SIEGE_ROWS = 2;
  const siegeRow0 = () => freeRow0(); // stroj sa dá postaviť kdekoľvek do FREE_ROWS radov odspodu (aj v zóne)
  // stroje stoja v mriežke ako budovy: jeden stroj na políčko, kotva (stred stroja na zemi) mierne pod stredom políčka
  const siegeCell = (x, y) => ({ c: Math.floor((x - G.gx0) / T), r: Math.floor((y - G.gy0) / T) });
  const siegeCellPos = (c, r) => ({ x: tileX(c) + T / 2, y: tileY(r) + T / 2 + 3 });
  function siegeSpotOk(c, r, self) {
    if (c < 0 || c >= G.cols || r < 0 || r >= G.rows) return false;
    if (r < siegeRow0() || hallTile(c, r)) return false;
    if (occAt(c, r)) return false;
    const taken = o => o !== self && (o.siege ? !o.dead : true) && (q => Math.abs(q.c - c) + Math.abs(q.r - r) <= 1)(siegeCell(o.hx != null ? o.hx : o.x, o.hy != null ? o.hy : o.y)); // ani tesne vedľa iného stroja (kresby by sa prekrývali); stroj na ceste domov už má miesto svoje
    return !st.siegeOrder.some(taken) && !st.soldiers.some(u => u.siege && taken(u));
  }
  // voľné štartové miesto najbližšie k x (najprv rad tesne pri zóne)
  function freeSiegeSpot(x, self) {
    const c0 = siegeCell(x, 0).c;
    for (let r = zoneTopRow() - 1; r >= siegeRow0(); r--) for (let k = 0; k < G.cols; k++) for (const c of k ? [c0 - k, c0 + k] : [c0]) if (siegeSpotOk(c, r, self)) return siegeCellPos(c, r);
    for (let r = zoneTopRow(); r < G.rows; r++) for (let k = 0; k < G.cols; k++) for (const c of k ? [c0 - k, c0 + k] : [c0]) if (siegeSpotOk(c, r, self)) return siegeCellPos(c, r); // pred zónou plno – v zóne
    return null;
  }
  // po vlne sa stroje vrátia na štartové miesto (ak už nie je voľné – napr. zóna sa po vylepšení radnice zväčšila –, na najbližšie voľné)
  function siegeGoHome() {
    for (const u of st.soldiers) {
      if (!u.siege || u.dead) continue;
      const hx = u.hx != null ? u.hx : u.x, hy = u.hy != null ? u.hy : u.y, cell = siegeCell(hx, hy);
      const p = siegeSpotOk(cell.c, cell.r, u) ? siegeCellPos(cell.c, cell.r) : freeSiegeSpot(hx, u);
      if (!p) continue;
      u.hx = p.x; u.hy = p.y; u.tgt = null; u.aimP = null; u.fslot = null; u.ramSlot = null; // domov dôjde sám (siegeWalkHome), ako hrdina
    }
  }
  // stroj na bojisku pod prstom (čakajúca objednávka alebo stroj, čo prežil vlnu)
  function siegeAt(x, y) {
    const hit = (ox, oy, key) => { const sp = SPR[raceSpr(BUY[key].siege) + '8'][6].idle; return Math.abs(x - ox) <= T / 2 + 2 && y <= oy + 4 && y >= oy - (sp.ay - 2); };
    for (const o of st.siegeOrder) if (hit(o.x, o.y, o.key)) return { order: o };
    for (const u of st.soldiers) if (u.siege && !u.dead && hit(u.x, u.y, u.siege)) return { unit: u };
    return null;
  }
  function tapSiege(x, y) {
    const pk = st.siegePick, on = siegeAt(x, y);
    if (on && (!pk || !pk.key)) { // zdvihne (alebo pustí) stroj na bojisku
      const same = pk && (pk.order === on.order && on.order || pk.unit === on.unit && on.unit);
      st.siegePick = same ? null : on; AUDIO.play('click'); renderBuild(); return;
    }
    if (!pk) return;
    const cell = siegeCell(x, y);
    if (!siegeSpotOk(cell.c, cell.r, pk.order || pk.unit)) { // len voľné políčko pri vlastnom území; zdvihnutý stroj ťuk vedľa pustí (výber sa zruší)
      if (!pk.key) { st.siegePick = null; AUDIO.play('click'); renderBuild(); return; }
      AUDIO.play('deny'); return;
    }
    ({ x, y } = siegeCellPos(cell.c, cell.r));
    if (pk.key) {
      if (siegeCount(pk.key) >= SIEGE_MAX || st.gold < BUY[pk.key].cost) { st.siegePick = null; AUDIO.play('deny'); renderBuild(); return; }
      snapshot(); orderSiege(pk.key, x, y);
      if (siegeCount(pk.key) >= SIEGE_MAX || st.gold < BUY[pk.key].cost) st.siegePick = null;
    } else {
      const o = pk.order || pk.unit; o.x = x; o.y = y;
      if (pk.unit) { o.hx = x; o.hy = y; } // nové štartové miesto stroja
      st.siegePick = null;
    }
    AUDIO.play('build');
    for (let k = 0; k < 8; k++) part(x + (Math.random() - 0.5) * 12, y, (Math.random() - 0.5) * 30, -Math.random() * 16, 0.4, '#c6a272', 50);
    renderBuild(); updateHud();
  }
  $('speedBtn').addEventListener('click', () => {
    st.speed = st.speed >= 3 ? 1 : st.speed + 1;
    $('speedBtn').textContent = 'x' + st.speed;
  });
  // ---- pauza: hra stojí, ponuka Pokračovať / Reštart (misia od 1. vlny) / Ukončiť (späť na mapu) ----
  const canPause = () => !st.paused && !$('hud').hidden && (st.phase === 'battle' || st.phase === 'build' || st.phase === 'pause');
  function setPaused(on) {
    st.paused = on; $('pauseBox').hidden = !on;
  }
  $('pauseBtn').addEventListener('click', ev => { ev.stopPropagation(); if (canPause()) { AUDIO.play('click'); setPaused(true); } });
  $('pauseGo').addEventListener('click', () => { AUDIO.play('click'); setPaused(false); });
  $('pauseRestart').addEventListener('click', () => { AUDIO.play('click'); setPaused(false); assaultForfeit(); endlessCashOut(); startMission(st.mission, st.tier, st.endless); });
  $('pauseQuit').addEventListener('click', () => { AUDIO.play('click'); setPaused(false); assaultForfeit(); endlessCashOut(); showMap(); });
  // keď hráč odíde z aplikácie (iné okno, zamknutý mobil), hra sa sama pozastaví
  document.addEventListener('visibilitychange', () => { if (document.hidden && canPause()) setPaused(true); });
  function clearBattle() {
    st.enemies = []; st.burrows = []; st.proj = []; st.eproj = []; st.drops = []; st.soldiers = []; st.form = null; st.parts = []; st.texts = []; st.marks = []; st.spawnQ = [];
    $('over').hidden = true; $('hud').hidden = true; $('bottom').hidden = true; $('build').hidden = true; $('hud-boss').hidden = true;
  }

  function showMap() {
    st.run = (st.run || 0) + 1; // časovače rozohranej misie sa zrušia
    if (island) island.baseKey = island.borderKey = island.paperKey = island.paperNextKey = null; // pozícia môže byť za inú rasu – farby provincií a chodník sa prekreslia
    clearBattle();
    st.phase = 'map';
    if (isNordic()) setSnow(LANDS[0]); // na mape a vo výskume ikony ako doma (sneh)
    AUDIO.music('map');
    $('title').hidden = true;
    $('map').hidden = false;
    const cl = curLand(); if (!st.mapAnim) st.mapSel = Math.max(cl.first, Math.min(st.unlocked, landLast(cl)));
    setTab('map', true);
    renderMapPanel(); updateChest(); renderMapStyleBtn(); renderMapBar(); // výkričníky na kartách (hrdina mohol získať úroveň v poslednej vlne)
    focusMapNode(st.mapAnim ? st.mapAnim.seg + 2 : st.mapSel, true);
    if (st.sailTo) { const to = st.sailTo; st.sailTo = null; setTimeout(() => { if (st.phase === 'map') startSail(to); }, st.provAnim ? 2100 : 300); } // územie dobyté: plavba k ďalšiemu
    updateMapUi();
    setTimeout(() => { if (st.phase === 'map' && !st.world && !st.sail) worldPaint(); }, 1500); // mapa sveta sa pripraví vopred, ťuk na zemeguľu je potom okamžitý
    saveStats(); checkAch();
    if (st.unlocked === 1 && !loadJSON(sk('introSeen'), false)) { // úplne nová hra
      saveJSON(sk('introSeen'), true);
      setTimeout(() => { if (st.phase === 'map') banner(isOrc() ? 'Roj ovládol orkské kmene!' : 'Roj ovládol ľudí na ostrove!'); }, 400);
    }
  }

  // náhľad hradu na mape (okno poslednej misie): krajina misie a stavby hradu z editora, orezané pod hrad
  const castlePrev = {};
  function castlePreview(m) {
    const race = campRace(m), lay = castleLay(m);
    if (!lay || !lay.some(q => CAMP_PIECES[race][q.k])) return null;
    const key = landRace() + ':' + race + ':' + m + ':' + W; // poradie území (aj krajina misie m) závisí od rasy hráča
    if (castlePrev[key]) return castlePrev[key];
    const { g2 } = fieldGeom(m), sc = sceneFor(m), pieces = CAMP_PIECES[race];
    const parts = lay.filter(q => pieces[q.k]).map(q => {
      const pc = pieces[q.k], [w, h] = campSize(pc);
      return { kind: q.k, skin: pc, lvl: pc.fixed ? 1 : q.l || 1, fired: 0, x: g2.gx0 + q.c * T + w * T / 2, y: g2.gy0 + (q.r + h) * T, mask: CAMP_WALLS[q.k] ? campWallMask(lay, q) : null, bld: CAMP_WALLS[q.k] ? campWallBld(lay, q) : 0 };
    }).sort((a, b) => a.y - b.y);
    // výrez od vrchu najvyššej stavby (nad mriežkou je pás krajiny TOP_PAD – ten do náhľadu nepatrí, inak by sa hrad dole odrezal)
    const y0 = Math.max(0, Math.floor(Math.min(...parts.map(o => o.y - o.skin.spr(o, 0).h + (o.skin.dy || 0))) - 4));
    const c = document.createElement('canvas'); c.width = W; c.height = Math.min(sc.bg.height / sc.R, Math.max(...parts.map(o => o.y)) + 10) - y0;
    const x = c.getContext('2d'); x.translate(0, -y0); x.drawImage(sc.bg, 0, 0, sc.bg.width / sc.R, sc.bg.height / sc.R);
    drawCampPaving(x, race, campPaving(lay), lay.filter(q => pieces[q.k]), g2.gx0, g2.gy0);
    for (const o of parts) { const sp = o.skin.spr(o, 0); campWallSlices(x, o, o.bld, o.x - T / 2, o.y, pieces.wall); x.drawImage(sp.c, Math.round(o.x - sp.w / 2), o.y - sp.h + (o.skin.dy || 0), sp.w, sp.h); }
    return (castlePrev[key] = c.toDataURL());
  }
  function renderMapPanel() {
    const m = st.mapSel, def = missionDef(m);
    prepareScene(m); // terén misie sa pripraví vopred
    const done = m < st.unlocked;
    $('mNum').textContent = dispNum(m);
    $('mNum').className = 'mnum' + (done ? ' done' : '');
    $('mName').textContent = def.name;
    const diff = Math.min(5, Math.ceil(m / 2));
    $('mMeta').innerHTML = missionWaves(m) + ' vĺn · obtiažnosť <span class="stars">' + '●'.repeat(diff) + '<i>' + '●'.repeat(5 - diff) + '</i></span>' + (done ? ' · <span class="ok">splnená ✓</span>' : '');
    const foes = [].concat(enemyIntro(m) || []);
    $('mNew').innerHTML = (foes.length ? '<span>' + (foes.length > 1 ? 'Nepriatelia:' : 'Nepriateľ:') + '</span>' + foes.map(foe => '<em class="foe"><img src="' + ICONS['e_' + foe.id] + '">' + foe.name + '</em>').join('') : '') +
      (m === landLast(landOfMission(m)) && landOfMission(m).reward ? '<span>Odmena za územie:</span><em>' + landOfMission(m).reward.txt + '</em>' : ''); // stavby a vylepšenia sa odomykajú výskumom, posledná misia územia dá odmenu
    // úroveň misie: predvolene prvá otvorená bez plných 3 hviezd
    if (st.mapTierFor !== m) {
      st.mapTierFor = m; st.mapTier = 0;
      while (st.mapTier < 2 && tierOpen(m, st.mapTier + 1)) st.mapTier++;
    }
    const tb = $('mTiers'); tb.innerHTML = '';
    TIERS.forEach((tr, t) => {
      const open = tierOpen(m, t), b = document.createElement('button');
      b.className = 'tierBtn' + (t === st.mapTier ? ' sel' : '') + (open ? '' : ' locked');
      b.style.setProperty('--tc', tr.col);
      b.innerHTML = '<b>' + tr.name + '</b><span class="st">' + (open ? starSpan(starsOf(m, t), t) : '🔒') + '</span>';
      b.addEventListener('click', () => {
        if (!open) { toast(t === 0 ? 'Najprv dobyj predošlý hrad' : 'Najprv získaj 3 hviezdy na úrovni ' + TIERS[t - 1].name.toLowerCase()); AUDIO.play('deny'); return; }
        st.mapTier = t; AUDIO.play('click'); renderMapPanel();
      });
      tb.appendChild(b);
    });
    $('mapPlay').textContent = starsOf(m, st.mapTier) ? 'Hrať znova' : 'Hrať';
    // posledná misia ostrova: útok na hrad – náhľad hradu a zlatky v truhlici namiesto vĺn a noviniek
    const atk = isAssaultM(m), prev = atk ? castlePreview(m) : null;
    $('mCastle').hidden = !prev; if (prev) $('mCastle').src = prev;
    if (atk) {
      $('mMeta').innerHTML = 'Útok na hrad · v truhlici ' + chestTxt(st.chest || 0) + (done ? ' · <span class="ok">dobytý ✓</span>' : '');
      $('mNew').innerHTML = '<span>Postav vojsko zo zlatiek v truhlici a zbúraj srdce hradu.</span>';
      $('mapPlay').textContent = 'Zaútočiť';
    }
    $('mStars').innerHTML = '';
  }
  // spodné ikonky mapy: na Sieni počet voľných hviezd, na Trofejach počet získaných
  function renderMapBar() {
    const free = starsFree(), fresh = ACH.filter(a => ach[a.id] > achSeen).length;
    // čakajúca akcia (voľné hviezdy, nová trofej, voľný slot schopnosti): všade len malý výkričník v červenom krúžku
    $('hallBtnTxt').textContent = '!'; $('hallBtnTxt').hidden = !free;
    $('trophyTxt').textContent = '!'; $('trophyTxt').hidden = !fresh;
    $('heroTxt').textContent = '!'; $('heroTxt').hidden = !heroTodo(); // nový bonus z úrovne (aj z poslednej vlny misie), voľný slot či voľné body – ako žiara hrdinu v boji
    $('heroBtn').classList.toggle('shine', heroIds().some(heroIsNew));
    renderMapHead();
  }
  $('heroHome').querySelector('img').src = UI_ICONS.homeTab;
  $('icoHome').src = FINE_ICONS.home; $('icoTrophy').src = FINE_ICONS.trophySmall; $('icoResearch').src = FINE_ICONS.research; $('icoSwords').src = FINE_ICONS.swords; $('icoShop').src = FINE_ICONS.chest; $('icoWorld').src = FINE_ICONS.globe; // ikonky menu v jemnej kresbe (icons-fine.js)
  let boxDown = false; // položil sa prst/myš do okna misie od jeho otvorenia?
  const openMission = () => { renderMapPanel(); boxDown = false; $('missionBox').hidden = false; };
  const closeMission = () => { $('missionBox').hidden = true; };
  $('mapClose').addEventListener('click', () => { AUDIO.play('click'); closeMission(); });
  // na dotykovej obrazovke príde po ťuku na hrad ešte oneskorený „click“ na to isté miesto – trafil by práve otvorené okno
  // (pozadie ho zavrelo, tlačidlo Hrať spustilo misiu); okno preto prijme klik, až keď sa doň prst naozaj položí
  $('missionBox').addEventListener('pointerdown', () => { boxDown = true; }, true);
  $('missionBox').addEventListener('click', ev => { if (!boxDown) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  $('missionBox').addEventListener('click', ev => { if (ev.target === $('missionBox')) closeMission(); });

  function kingSummary() {
    const xp = kingMeta.lvl >= KING_MAX_LVL ? 'najvyššia úroveň' : 'XP ' + kingMeta.xp + ' / ' + kingXpNeed(kingMeta.lvl);
    const taken = ATTRS.filter(a => attr(a.id)).map(a => a.name + ' +' + attr(a.id));
    return xp + ' · ' + (taken.length ? taken.join(', ') : 'XP získava za každú vlnu, v ktorej bojuje');
  }
  function renderPerks() {
    $('perkStars').innerHTML = [0, 1, 2].map(t => '<span style="color:' + TIERS[t].col + '">★ ' + Math.max(0, tierFree(t)) + '</span>').join('');
    const list = $('perkList'); list.innerHTML = '';
    for (const pk of PERKS) {
      const lvl = perk(pk.id), max = lvl >= PERK_MAX, tier = Math.min(2, Math.floor(lvl / PERK_STEP)), can = !max && tierFree(tier) >= 1;
      const b = document.createElement('button');
      b.className = 'perkCard' + (max ? ' max' : can ? ' can' : '');
      let stars = '';
      for (let t = 0; t < 3; t++) {
        stars += '<span class="pgroup">';
        for (let k = 0; k < PERK_STEP; k++) stars += '<img class="' + (t * PERK_STEP + k < lvl ? 'on' : 'off') + '" src="' + UI_ICONS.tierStars[t] + '" alt="">';
        stars += '</span>';
      }
      const now = pk.sign + pk.per * lvl + ' %', next = pk.sign + pk.per * (lvl + 1) + ' %';
      b.innerHTML = (max ? '' : '<span class="price" style="color:' + (can ? TIERS[tier].col : '') + '">★ 1</span>') +
        '<img class="pic" src="' + (ICONS[pk.icon] || ICONS.coin) + '" alt=""><b>' + pk.name + '</b><small>' + pk.what + '</small>' +
        '<span class="pval">' + (lvl ? now : '0 %') + (max ? '' : ' → <em>' + next + '</em>') + '</span><span class="pstars">' + stars + '</span>';
      b.addEventListener('click', () => {
        if (max) return;
        if (!can) { // chýbajú hviezdy daného druhu
          AUDIO.play('deny'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
          toast('Ďalšia úroveň stojí ' + ['medenú', 'striebornú', 'zlatú'][tier] + ' hviezdu – ' + ['medené', 'strieborné', 'zlaté'][tier] + ' hviezdy získaš na ' + ['medenej', 'striebornej', 'zlatej'][tier] + ' úrovni misií');
          return;
        }
        meta.perks[pk.id] = lvl + 1; saveJSON(sk('perks9'), meta.perks);
        AUDIO.play('upgrade'); renderPerks(); renderMapBar();
      });
      list.appendChild(b);
    }
  }

  // ---- Hrdinovia: zatiaľ len kráľ, ďalší hrdinovia prídu neskôr ----
  // karta Hrdinovia: kúpení hrdinovia s úrovňou a schopnosťami (nasadený má zlatý rámik), ostatní s cenou v gemoch
  function renderHeroes() {
    const list = $('heroList'), scr = $('heroes'), keep = scr.scrollTop; list.innerHTML = '';
    for (const id of heroIds()) {
      const h = HEROES[id];
      if (!ownsHero(id)) {
        const c = document.createElement('div'); c.className = 'hero locked';
        c.innerHTML = '<img src="' + heroIcon(id) + '" alt=""><b>' + h.name + '</b><small>' + h.desc + '</small>';
        const bb = document.createElement('button'); bb.className = 'btn up buy';
        bb.textContent = 'Odomknúť';
        bb.addEventListener('click', () => buyHero(id));
        c.appendChild(bb); list.appendChild(c);
        continue;
      }
      list.appendChild(heroCardEl(id));
    }
    scr.scrollTop = keep; // po vylepšení ostane zoznam na tom istom mieste
  }

  // ---- karta hrdinu: na mape v ponuke hrdinov aj v boji (ťuk na portrét pri stavaní). Nasadený hrdina má na karte atribúty
  // (bod z úrovne + zlatky) a schopnosti s postupom používania a výberom rozšírenia; ostatní len portrét a sloty ----
  const ATTR_COST = n => 30 + 30 * n; // cena ďalšieho vylepšenia atribútu v zlatkách (n = body v ňom)
  const ABX_COST = n => 40 + 25 * n, ABX_SPEC_COST = n => 150 + 150 * n; // ceny vylepšení schopnosti: obnova a sila podľa počtu, špeciál 150 / 300 / 450
  const heroViews = () => { if (!$('heroes').hidden) renderHeroes(); if (!$('heroUp').hidden) renderHeroUp(); if (!$('map').hidden) renderMapBar(); updateHud(); };
  // na chvíľu dosadí hrdinu id za nasadeného (hodnoty atribútov, vylepšenia), potom vráti nasadeného; zmeny hrdinu id uloží
  function withHero(id, fn) {
    if (id === st.hero) return fn();
    const h0 = st.hero, m0 = Object.assign({}, kingMeta), m = loadHeroMeta(id);
    for (const k in kingMeta) delete kingMeta[k];
    Object.assign(kingMeta, m); st.hero = id;
    try { return fn(); } finally {
      saveMetaOf(id, kingMeta);
      for (const k in kingMeta) delete kingMeta[k];
      Object.assign(kingMeta, m0); st.hero = h0;
    }
  }
  let heroCardActive = null; // naozaj nasadený hrdina počas kreslenia kariet
  let heroJust = null; // práve kúpené vylepšenie { hero, key, pop, t } – okno prebleskne ako vo výskume a vyskočí hodnota
  const heroPowerSeen = {}; // posledná ukázaná moc hrdinu (pri raste vyskočí +N)
  // celková moc hrdinu (jedno číslo na porovnanie): zdravie, poškodenie za sekundu, pohyb, regenerácia, učenlivosť a schopnosti (úroveň, špeciály)
  function heroPower() {
    const hd = heroDef(), hp = 120 * hd.hp * attrMul('hp'), dps = 12 * hd.dmg * attrMul('str') / (hd.cd * attrMul('aspd'));
    let p = hp * 0.6 + dps * 8 + hd.spd * HERO_SPD * attrMul('move') * 0.5 + heroRegen() * 25 + heroXpMul() * 20;
    for (const sid of kingMeta.slots) if (sid) { const x = abx(sid); p += abilLvl(sid) * 6 + x.sp * 30; }
    return Math.round(p);
  }
  // o koľko sa hodnota zlepšila (z textu „teraz → potom“ okna): +12, +0.05/s, −4%
  function heroDelta(sub) {
    const t = String(sub).replace(/<[^>]+>/g, ''), parts = t.split('→');
    if (parts.length < 2) return null;
    const num = x => parseFloat(x.replace('−', '-').replace(/[^\d.\-]/g, '')), a = num(parts[0]), b = num(parts[1]);
    if (!isFinite(a) || !isFinite(b)) return null;
    const unit = parts[1].trim().replace(/^[−+\-]?[\d.]+/, ''), d = Math.round((b - a) * 100) / 100;
    return (d >= 0 ? '+' : '−') + Math.abs(d) + unit;
  }
  function heroCardEl(id) { heroCardActive = st.hero; return withHero(id, () => heroCardIn(id)); }
  function heroCardIn(id) {
    const h = HEROES[id], m = kingMeta; // kingMeta = údaje hrdinu tejto karty (withHero)
    const need = kingXpNeed(m.lvl), pct = m.lvl >= KING_MAX_LVL ? 100 : Math.round(m.xp / need * 100);
    const active = heroCardActive === id;
    const pw = heroPower(), pwUp = heroPowerSeen[id] != null ? pw - heroPowerSeen[id] : 0; heroPowerSeen[id] = pw; // moc hrdinu, pri raste vyskočí +N
    const c = document.createElement('div'); c.className = 'hero sel full' + (active ? ' cur' : ' off');
    shineIf(c, heroIsNew(id), () => { markHeroSeen(id); c.classList.remove('shine'); renderMapBar(); });
    c.innerHTML = '<div class="heroMain"><span class="tag">' + (active ? 'Nasadený' : 'Ťukni a nasaď') + '</span><img src="' + heroIcon(id) + '" alt=""><b>' + h.name + ' · úroveň ' + m.lvl + '</b>' +
      '<span class="xpBar"><i style="width:' + pct + '%"></i></span><small>' + (m.lvl >= KING_MAX_LVL ? 'najvyššia úroveň' : 'XP ' + m.xp + ' / ' + need) + (active ? '' : ' · ' + h.desc) + '</small>' +
      '<span class="hPower"><img src="' + FINE_ICONS.swords + '" alt="">Moc hrdinu <b>' + pw + '</b>' + (pwUp > 0 ? '<i class="hPop">+' + pwUp + '</i>' : '') + '</span></div>';
    if (!active) c.querySelector('.heroMain').addEventListener('click', () => { setActiveHero(id); AUDIO.play('upgrade'); heroViews(); });
    const free = attrFree(), hd = heroDef();
    const val = (aid, add) => { const a0 = kingMeta.attr[aid] || 0; kingMeta.attr[aid] = a0 + add; // hodnota pri +add bodoch
      const v = aid === 'hp' ? Math.round(kingMax()) : aid === 'str' ? (kingDmg() < 50 ? (Math.round(kingDmg() * 10) / 10) : Math.round(kingDmg())) : aid === 'aspd' ? (1 / (hd.cd * attrMul('aspd'))).toFixed(2) + '/s'
        : aid === 'move' ? Math.round(hd.spd * HERO_SPD * attrMul('move')) : aid === 'regen' ? heroRegen().toFixed(1) : Math.round(heroXpMul() * 100) + '%'; // regenerácia: jednotka %/s raz za oboma číslami
      kingMeta.attr[aid] = a0; if (!a0) delete kingMeta.attr[aid]; return v; };
    const sec = (t, e) => { const h2 = document.createElement('div'); h2.className = 'hSec'; h2.innerHTML = '<span>' + t + '</span>' + (e ? '<em>' + e + '</em>' : ''); c.appendChild(h2); };
    sec('Atribúty', free ? 'voľné body: ' + free : '2 body za každú úroveň');
    // okno ako vo výskume: obrázok na podstavci, názov, hodnota teraz → potom, dieliky a pod ním zelené tlačidlo s cenou
    // krátky dôvod priamo na sivom tlačidle (celé vysvetlenie povie ťuk)
    const shortWhy = w => /nasadený/.test(w) ? 'nenasadený' : /^Bod/.test(w) ? 'chýba bod' : /na úrovni (\d+)/.test(w) ? 'od úr. ' + w.match(/na úrovni (\d+)/)[1] : 'ďalšia úroveň';
    let scope = ''; // okná schopností majú rovnaké názvy (Obnova, Sila) – efekt kúpy patrí len oknu tej schopnosti, ktorú hráč vylepšil
    const shop = (cls, pic, name, sub, pips, cost, ok, why, buy, badge) => { // badge = štítok nad oknom (napr. od úrovne 10)
      const key = scope + ':' + name;
      if (!active) { ok = false; why = 'Vylepšovať sa dá len nasadený hrdina – ťukni na jeho meno a nasaď ho'; } // nenasadený hrdina: len na pozretie
      const b = document.createElement('div'), rich = (st.chest || 0) >= cost;
      const just = heroJust && heroJust.hero === id && heroJust.key === key && performance.now() - heroJust.t < 1500;
      b.className = 'resItem hItem ' + cls + (cost == null ? ' rDone' : ok && rich ? ' rBuy' : ok ? ' rPoor' : ' rLock') + (just ? ' rJust' : '');
      b.innerHTML = (badge ? '<em class="opt lvlReq">' + badge + '</em>' : '') + '<div class="win"><div class="side front"><span class="pic"><img src="' + pic + '" alt=""></span><b>' + name + '</b>' + (sub ? '<span class="hv">' + sub + '</span>' : '') + (pips || '') + '</div></div>' +
        (cost == null ? '' : ok ? '<button class="buyBtn' + (rich ? '' : ' off') + '"><img src="' + UI_ICONS.coinsFine + '" alt="">' + cost + '</button>' // chýbajú len peniaze: sivá cena
          : '<button class="buyBtn off why">' + shortWhy(why) + '</button>') + // vylepšenie nedostupné: na tlačidle priamo dôvod
        (just ? '<span class="burst"><i></i><i></i>' + '<b></b>'.repeat(8) + '</span>' + (heroJust.pop ? '<i class="hPop">' + heroJust.pop + '</i>' : '') : ''); // efekt kúpy ako vo výskume
      const bt = b.querySelector('.buyBtn');
      if (bt) bt.addEventListener('click', () => {
        const no = msg => { AUDIO.play('deny'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); toast(msg); };
        if (!ok) { no(why); return; }
        if (!rich) { no('Chýba ' + (cost - (st.chest || 0)) + ' zlatiek – zlatky získaš v misiách'); return; }
        st.chest -= cost; saveJSON(sk('chest'), st.chest); updateChest();
        heroJust = { hero: id, key, pop: cls === 'spc' ? 'Špeciál!' : heroDelta(sub), t: performance.now() };
        withHero(id, buy); AUDIO.play('upgrade'); heroViews(); // vylepšenie patrí hrdinovi tejto karty
      });
      return b;
    };
    const pipsOf = (n, max) => '<span class="apips">' + Array.from({ length: max }, (_, k) => '<i' + (k < n ? ' class="on"' : '') + '></i>').join('') + '</span>';
    const grid = document.createElement('div'); grid.className = 'resGrid hGrid';
    for (const a of ATTRS) {
      const n = attr(a.id), max = n >= ATTR_MAX;
      grid.appendChild(shop('', FINE_ICONS.attr[a.id], a.name, val(a.id, 0) + (max ? '' : ' → <em>' + val(a.id, 1) + '</em>') + (a.id === 'regen' ? '%/s' : ''), pipsOf(n, ATTR_MAX), max ? null : ATTR_COST(n), free > 0,
        'Bod na vylepšenie získa hrdina za každú novú úroveň (2 body)', () => {
          const hpOld = kingMax();
          kingMeta.attr[a.id] = n + 1; saveKing();
          if (id === heroCardActive && st.king && !st.king.dead) { st.king.hp = Math.min(kingMax(), st.king.hp + Math.max(0, kingMax() - hpOld)); if (a.id === 'move') st.king.spd = hd.spd * HERO_SPD * attrMul('move'); }
        }));
    }
    c.appendChild(grid);
    sec('Schopnosti', 'rastú používaním v boji');
    const sl = document.createElement('div'); sl.className = 'hSkills';
    m.slots.forEach((sid, i) => {
      const r = document.createElement('div');
      if (m.lvl < KING_SLOT_LVL[i]) { r.className = 'hSkill lock'; r.innerHTML = '<img src="' + UI_ICONS.plus + '" alt=""><span class="i"><b>Slot ' + (i + 1) + '</b><small>odomkne sa na úrovni ' + KING_SLOT_LVL[i] + '</small></span>'; sl.appendChild(r); return; }
      if (!sid) {
        r.className = 'hSkill empty'; r.innerHTML = '<img src="' + UI_ICONS.plus + '" alt=""><span class="i"><b>Voľný slot</b><small>vyber schopnosť – výber je natrvalo</small></span><button class="huPlus pick' + (active ? ' shine' : '') + '">Vybrať</button>'; // nasadený hrdina: tlačidlo sa leskne, kým si schopnosť nevyberie
        r.querySelector('button').addEventListener('click', () => { if (!active) { AUDIO.play('deny'); toast('Schopnosť vyberieš, keď hrdinu nasadíš'); return; } openSkillPick(i, id); });
        sl.appendChild(r); return;
      }
      const inf = POWER_INFO[sid], l = abilLvl(sid, m), maxed = l >= ABIL_MAX, used = Math.max(m.use[sid] || 0, abilUsesTo(l)), left = maxed ? 0 : abilUsesTo(l + 1) - used;
      const p = maxed ? 100 : Math.round((used - abilUsesTo(l)) / abilNeed(l) * 100), pend = abilPending(sid, m);
      r.className = 'hSkill' + (pend ? ' pend' : '');
      r.innerHTML = '<img src="' + ICONS[inf.icon] + '" alt=""><span class="i"><b>' + inf.name + ' <em>úr. ' + l + '</em></b>' +
        '<span class="useBar"><i style="width:' + p + '%"></i></span><small>' + (maxed ? 'najvyššia úroveň' : 'úroveň ' + (l + 1) + ' po ' + left + ' ' + (left === 1 ? 'použití' : 'použitiach')) +
        (pend ? ' · <span class="pendTxt">' + pend + '× vylepšenie</span>' : '') + '</small></span>';
      sl.appendChild(r);
      // pod schopnosťou tri bublinky vylepšení: rýchlosť obnovy, sila (či trvanie), špeciál (sprístupní sa na úrovni 10, 20, 30)
      scope = sid;
      const x = abx(sid, m), fxk = ABIL_FX[sid] || 'pow', ug = document.createElement('div'); ug.className = 'resGrid hGrid abxGrid';
      const add = kind => () => { m.abx[sid] = Object.assign({ cd: 0, pow: 0, sp: 0 }, m.abx[sid]); m.abx[sid][kind]++; saveKing(); };
      const noPend = 'Vylepšenie schopnosti sa sprístupní s jej ďalšou úrovňou – schopnosť rastie používaním v boji';
      const cdMax = abilCd(sid) <= 0.45 + 1e-6;
      ug.appendChild(shop('', FINE_ICONS.abCd, 'Obnova', '−' + Math.round(ABX_CD * x.cd * 100) + '%' + (cdMax ? '' : ' → <em>−' + Math.round(ABX_CD * (x.cd + 1) * 100) + '%</em>'), '',
        cdMax ? null : ABX_COST(x.cd), pend > 0, noPend, add('cd')));
      const powTxt = k => fxk.includes('pow') ? '+' + Math.round(ABX_POW * k * 100) + '%' : '+' + Math.round(ABX_DUR * k * 100) + '%';
      ug.appendChild(shop('', fxk.includes('pow') ? FINE_ICONS.attr.str : FINE_ICONS.abCd, abilPowName(sid), powTxt(x.pow) + ' → <em>' + powTxt(x.pow + 1) + '</em>', '', ABX_COST(x.pow), pend > 0, noPend, add('pow')));
      if (SPEC[sid]) {
        const spMax = x.sp >= ABIL_SPEC.length, nextAt = ABIL_SPEC[x.sp];
        ug.appendChild(shop('spc', ICONS[inf.icon], SPEC[sid].name, SPEC[sid].txt(spMax ? x.sp : x.sp + 1), pipsOf(x.sp, ABIL_SPEC.length), spMax ? null : ABX_SPEC_COST(x.sp),
          pend > 0 && specAvail(sid, m) > 0, specAvail(sid, m) > 0 ? noPend : 'Špeciál sa sprístupní na úrovni ' + nextAt + ' schopnosti', add('sp'),
          !spMax && specAvail(sid, m) <= 0 ? 'od úrovne ' + nextAt : null)); // kým nie je sprístupnený, štítok ukáže, od ktorej úrovne
      }
      sl.appendChild(ug);
    });
    c.appendChild(sl);
    return c;
  }
  // výber schopnosti do slotu (schopnosť z iného slotu sa vymení)
  function openSkillPick(i, id) {
    id = id || st.hero;
    const m = metaOf(id);
    AUDIO.play('click');
    if (m.slots[i]) return;
    $('skillPickHead').textContent = 'Schopnosť ' + (i + 1);
    const box = $('skillOpts'); box.innerHTML = '';
    for (const pid of HEROES[id].powers) {
      const inf = POWER_INFO[pid], taken = m.slots.includes(pid);
      const b = document.createElement('button');
      b.className = 'skillOpt'; b.disabled = taken;
      b.innerHTML = '<img src="' + ICONS[inf.icon] + '" alt=""><span><b>' + inf.name + '</b><small>' + (taken ? 'Hrdina ju už má' : inf.desc) + '</small></span>';
      b.addEventListener('click', () => {
        if (taken || m.slots[i]) return;
        m.slots[i] = pid; saveMetaOf(id, m);
        AUDIO.play('upgrade'); $('skillPick').hidden = true; heroViews();
      });
      box.appendChild(b);
    }
    $('skillPick').hidden = false;
  }
  $('skillBack').addEventListener('click', () => { AUDIO.play('click'); $('skillPick').hidden = true; });
  // pred vlnou: výber, koho nasadiť (tlačidlo Vymeniť hrdinu v okne hrdinu)
  function openHeroPick() {
    if (st.phase !== 'build' || ownedHeroes().length < 2) return;
    AUDIO.play('click');
    const box = $('heroOpts'); box.innerHTML = '';
    for (const id of ownedHeroes()) {
      const h = HEROES[id], m = metaOf(id), dead = id === st.hero ? !!(st.king && st.king.dead) : !!st.heroDead[id];
      const b = document.createElement('button');
      b.className = 'skillOpt' + (id === st.hero ? ' cur' : '') + (dead ? ' dead' : '');
      b.innerHTML = '<img class="hp" src="' + heroIcon(id) + '" alt=""><span><b>' + h.name + ' · úr. ' + m.lvl + '</b><small>' +
        (id === st.hero ? 'Nasadený' + (dead ? ' – ' + (h.fem ? 'padla' : 'padol') + ', oživ v ' + (isDesert() ? 'chráme' : isElf() ? 'kráľovskom strome' : isNordic() ? 'kráľovskej sieni' : 'radnici') : '') : dead ? (h.fem ? 'Padla' : 'Padol') + ' – po nasadení ho oživ v ' + (isDesert() ? 'chráme' : isElf() ? 'kráľovskom strome' : isNordic() ? 'kráľovskej sieni' : 'radnici') : h.desc) + '</small></span>';
      b.addEventListener('click', () => { $('heroPick').hidden = true; if (id !== st.hero) switchHero(id); });
      box.appendChild(b);
    }
    $('heroPick').hidden = false;
  }
  // ťuk na portrét hrdinu v hre: len výmena hrdinu (vylepšovanie je v ponuke hrdinov na mape)
  $('hud-king').addEventListener('click', () => {
    if (st.phase !== 'build' || isAssault()) return;
    if (ownedHeroes().length < 2) { AUDIO.play('deny'); toast('Hrdinu vylepšíš na mape v ponuke hrdinov'); return; }
    openHeroPick();
  });
  $('heroBack').addEventListener('click', () => { AUDIO.play('click'); $('heroPick').hidden = true; });
  $('heroPick').addEventListener('click', ev => { if (ev.target === $('heroPick')) $('heroPick').hidden = true; });
  $('skillPick').addEventListener('click', ev => { if (ev.target === $('skillPick')) $('skillPick').hidden = true; });

  // ---- Trofeje (na začiatku nekonečná obrana: rekord pozície a po dobytí hradu ostrova tlačidlo Hrať) ----
  function renderTrophies() {
    const list = $('trophyList'); list.innerHTML = '';
    { // nekonečná obrana: rekord prežitých vĺn tejto pozície
      const c = document.createElement('div'), best = endlessBest(), open = endlessOpen();
      c.className = 'trophy record' + (best ? ' got' : '');
      c.innerHTML = '<span class="pic"><img src="' + UI_ICONS.endless + '" alt=""></span><b>Nekonečná obrana</b><small>' +
        (!open ? 'Odomkne sa po dobytí hradu ostrova' : best ? 'Rekord: <b>' + best + '</b> ' + (best === 1 ? 'vlna' : best < 5 ? 'vlny' : 'vĺn') : 'Zatiaľ bez rekordu – koľko vĺn vydržíš?') + '</small>';
      if (open) {
        const b = document.createElement('button'); b.className = 'primary'; b.textContent = 'Hrať';
        b.addEventListener('click', () => { AUDIO.play('click'); afterPress(b, () => { setTab('map', true); startEndless(); }); });
        c.appendChild(b);
      }
      list.appendChild(c);
    }
    for (const a of ACH) {
      const c = document.createElement('div'); c.className = 'trophy' + (ach[a.id] ? ' got' : '') + (ach[a.id] > achSeen ? ' fresh' : '');
      c.innerHTML = '<span class="pic"><img src="' + achIcon(a) + '" alt=""></span><b>' + a.name + '</b><small>' + a.desc + '</small>' + (ach[a.id] > achSeen ? '<em class="newTag">Nové</em>' : '');
      list.appendChild(c);
    }
    $('trophyCount').textContent = ACH.filter(a => ach[a.id]).length + ' / ' + ACH.length;
  }

  // ---- karty pod mapou: Boj (mapa), Sieň, Hrdinovia, Trofeje – prepína sa len medzi nimi ----
  let mapTab = 'map';
  function setTab(t, quiet) {
    if (t === 'world' && (st.mapAnim || st.provAnim)) return; // počas animácie na mape sa svet neotvára
    mapTab = t;
    document.querySelectorAll('.tabCard').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $('heroBtn').classList.toggle('on', t === 'heroes'); // Hrdinovia sa otvárajú okienkom hrdinu vľavo hore
    $('trophyBtn').classList.toggle('on', t === 'trophies'); // Trofeje tlačidlom vpravo hore pod hlavným menu
    $('research').hidden = t !== 'research';
    if (t === 'research') renderResearch(true);
    if (t === 'world' && !st.world) openWorld(); // karta Mapa = mapa sveta, karta Boj = mapa územia
    if (t === 'map' && st.world && !st.sail && st.phase === 'map') enterLand(st.land);
    $('perks').hidden = t !== 'hall'; $('heroes').hidden = t !== 'heroes'; $('trophies').hidden = t !== 'trophies'; $('shop').hidden = t !== 'shop';
    if (t === 'shop') renderShop();
    if (t === 'hall') renderPerks();
    if (t === 'heroes') { renderHeroes(); const cur = document.querySelector('#heroList .hero.cur'); if (cur) { const hd = document.querySelector('#heroes .perkHead'); $('heroes').scrollTop = Math.max(0, cur.offsetTop - (hd ? hd.offsetHeight : 54) - 30); } requestAnimationFrame(() => focusSkillPick($('heroes'))); } // otvorí sa pri nasadenom hrdinovi
    if (t === 'trophies') {
      checkAch(); renderTrophies();
      achSeen = Math.max(achSeen, ...ACH.map(a => ach[a.id] || 0)); saveJSON(sk('achSeen'), achSeen); // po prezretí odznak zmizne
    }
    closeMission(); renderMapBar();
    if (!quiet) AUDIO.play('click');
  }
  // ---- Výskum: 5 veľkých kariet nad sebou (I dole, V hore), posúvajú sa prstom; ťuk na výskum ho označí, druhý ťuk kúpi za zlatky z truhlice ----
  let resPick = null; // označený výskum (čaká na potvrdenie druhým ťukom)
  let resFlash = null; // hrad práve otvorenej karty – po dokončení predošlej karty zabliká
  let resFlip = null;  // otočené okno výskumu (vzadu popis)
  let resJust = null;  // práve vyskúmané okno – prehrá efekt odomknutia
  // popis výskumu na zadnej strane okna
  function resDesc(r) {
    const k = resBuild(r), lv = r.lvl > 1 ? 'Úroveň ' + r.lvl + ': silnejšia a odolnejšia. ' : '';
    if (r.kind === 'hall') return 'Dovolí vylepšiť ' + hallAcc() + ' na úroveň ' + r.lvl + ' – rozšíri stavebnú zónu a otvorí výskumy karty ' + ROMAN[r.lvl] + '.';
    if (r.kind === 'wallArcher') return PLAY_RACE === 'undead' ? 'Na hradbu postavíš kostlivca lukostrelca, ktorý strieľa na hordu ponad hradby.' : isNordic() ? 'Na hradbu postavíš kušostrelca, ktorý strieľa na hordu ponad hradby.' : isDesert() ? 'Na hradbu postavíš puškára, ktorý strieľa na hordu ponad hradby.' : 'Na hradbu postavíš lukostrelca, ktorý strieľa na hordu ponad hradby.';
    if (r.kind === 'spear' && isOrc()) return 'Vysiela surovcov – silných bijcov s kyjom, ktorých úder omráči; sú silní proti jazde.';
    if (r.kind === 'spear' && isElf()) return 'Kasárne prepneš na glejvárov – širokým sekom zasiahnu viacerých nepriateľov naraz a jazde uberú dvojnásobok.';
    if (r.kind === 'spear' && isNordic()) return 'Kasárne prepneš na berserkerov – sekajú zblízka dvoma sekerami a čím sú zranenejší, tým rýchlejšie sekajú.';
    if (r.kind === 'spear') return isDesert() ? 'Kasárne prepneš na dvojčepeľníkov – útočia spoza púštnych bojovníkov a jazdu zastavia aj s trojnásobnou silou.' : 'Kasárne prepneš na kopijníkov – útočia spoza rytierov a jazdu zastavia aj s trojnásobnou silou.';
    if (r.kind === 'gobknife') return 'Orkský barak prepneš na goblinov s nožíkom – sú slabší ako orkovia, no z baraku ich vyjde trikrát viac (úroveň 1 = 3 goblini).';
    if (r.kind === 'ice') return 'Ohnivú vežu prepneš na ľad – ľadové strely spomalia zasiahnutého aj nepriateľov okolo neho.';
    if (r.kind === 'siegeRam') return 'Obliehací stroj zo záložky Stroje – ide na tábor hordy a rozbíja jeho stavby.';
    if (r.kind === 'siegeCat') return 'Obliehací stroj zo záložky Stroje – z diaľky ostreľuje ' + (isOrc() ? 'sudmi horiacej smoly' : isElf() ? 'obrími semenami, z ktorých vyrazia tŕnisté korene,' : isNordic() ? 'výbušnými guľami' : 'balvanmi') + ' stavby tábora.';
    if (r.kind === 'wall') return lv + 'Brána ide spolu s hradbami. ' + BUILD.wall.desc + '.';
    return lv + (BUILD[k] ? BUILD[k].desc + '.' : '');
  }
  const RES_NAME = { hall: () => isOrc() ? 'Pevnosť' : isDesert() ? 'Chrám' : isElf() ? 'Kráľovský strom' : isNordic() ? 'Kráľovská sieň' : 'Hrad', wallArcher: () => isOrc() ? 'Strelec na palisáde' : PLAY_RACE === 'undead' ? 'Kostlivci na hradbách' : isDesert() ? 'Puškári na hradbách' : isNordic() ? 'Kušostrelci na hradbách' : 'Lukostrelci na hradbách', spear: () => isOrc() ? 'Zbrojnica' : isElf() ? 'Glejvári' : isDesert() ? 'Dvojčepeľníci' : isNordic() ? 'Berserkeri' : 'Kopijníci', gobknife: () => 'Goblini s nožíkom',
    ice: () => 'Ľadový plameň', siegeRam: () => BUY.ram.name, siegeCat: () => isUndead() || isDesert() || isOrc() || isElf() || isNordic() ? BUY.cat.name : 'Katapult', hedge: () => BUILD[isOrc() ? 'mud' : 'hedge'].name };
  const resBuild = r => r.kind === 'pitch' && isOrc() ? 'icetower' : r.kind; // za orkov je na mieste smolnej veže jedový kotol
  const resName = r => (RES_NAME[r.kind] ? RES_NAME[r.kind]() : BUILD[resBuild(r)].short) + (r.lvl ? ' ' + dispLvl(r.kind, r.lvl) : '');
  function resIcon(r) {
    try {
      const k = resBuild(r);
      if (r.kind === 'hall') return spriteURL(bsprOf('hall', r.lvl), 2);
      if (r.kind === 'wall') return spriteURL(wallsOf()[r.lvl - 1][10], 3);
      if (r.kind === 'wallArcher') return bPreview({ kind: 'wall', lvl: 1, unit: { type: 'archer', lvl: 1 } }); // hradba s lukostrelcom
      if (r.kind === 'spear') return isOrc() ? ICONS.armory : ICONS.u_spear;
      if (r.kind === 'ice') return ICONS.mageIce;
      if (r.kind === 'gobknife') return ICONS.u_gob;
      if (r.kind === 'paving') return ICONS.paving || spriteURL({ c: paveAt(0, 0), w: T, h: T }, 3);
      if (r.kind === 'siegeRam' || r.kind === 'siegeCat') return ICONS['u_' + r.kind];
      if (r.kind === 'hedge') return ICONS[isOrc() ? 'mud' : 'hedge'] || sprIcon(BSPR.hedge);
      if (TRAPS[k]) return ICONS[k] || sprIcon(BSPR[k]);
      return sprIcon(k === 'ballista' && isNordic() && NSPR.ballistaIcon || bsprOf(k, r.lvl));
    } catch (e) { return ICONS[resBuild(r)] || ICONS.hall; }
  }
  function buyResearch(r) {
    if (resHas(r.id) || resBlock(r) || (st.chest || 0) < r.cost) return;
    const wasOpen = r.c < 5 && resCardOpen(r.c + 1);
    st.chest -= r.cost; saveJSON(sk('chest'), st.chest);
    st.res.add(r.id); saveRes();
    resPick = null; resJust = r.id; resFlip = null;
    setTimeout(() => { if (resJust === r.id) resJust = null; }, 1400);
    AUDIO.play('upgrade'); toast('Vyskúmané: ' + resName(r));
    const next = r.c < 5 && !wasOpen && resCardOpen(r.c + 1) ? r.c + 1 : 0; // karta je hotová – otvorí sa ďalšia
    if (next) { resFlash = 'hall' + next; setTimeout(() => { if (resFlash === 'hall' + next) { resFlash = null; if (mapTab === 'research') renderResearch(); } }, 5600); }
    renderResearch(); renderMapHead();
    if (next) { // obrazovka sa plynulo posunie hore na ďalšiu kartu, jej hrad potom zabliká
      const scr = $('research'), card = $('resList').querySelectorAll('.resCard')[5 - next];
      inputHold('resScroll', true); // kým obrazovka dobehne na novú kartu, hráč ju neposunie (efekt by nevidel)
      setTimeout(() => { // pomalý plynulý posun (1,8 s, rozbeh a dobeh), potom hrad zabliká
        AUDIO.play('unlock');
        const y0 = scr.scrollTop, y1 = Math.max(0, card.offsetTop - 62), t0 = performance.now(), DUR = 1800;
        const step = now => { const p = Math.min(1, (now - t0) / DUR), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; scr.scrollTop = y0 + (y1 - y0) * e; if (p < 1) requestAnimationFrame(step); else inputHold('resScroll', false); };
        requestAnimationFrame(step);
      }, 600);
    }
  }
  function renderResearch(scroll) {
    const list = $('resList'), keep = $('research').scrollTop;
    list.innerHTML = '';
    let cur = 1; while (cur < 5 && resCardOpen(cur + 1)) cur++; // najvyššia otvorená karta
    for (let c = 5; c >= 1; c--) {
      const items = RES.filter(r => r.c === c && resOn(r)), need = items.filter(r => !r.opt), got = need.filter(r => resHas(r.id)).length, opn = resCardOpen(c);
      const card = document.createElement('section');
      card.className = 'resCard' + (opn ? '' : ' locked') + (got === need.length ? ' done' : '') + (c === cur ? ' cur' : '');
      card.innerHTML = '<header><span class="roman">' + ROMAN[c] + '</span><div><b>' + RES_NAME.hall() + ' úrovne ' + c + '</b><small>' +
        (!opn ? '🔒 najprv dokonči kartu ' + ROMAN[c - 1] : got === need.length ? 'povinné výskumy hotové ✓' : 'povinné výskumy ' + got + ' / ' + need.length) + '</small></div></header>';
      const grid = document.createElement('div'); grid.className = 'resGrid';
      for (const r of items) {
        const done = resHas(r.id), why = done ? null : resBlock(r), poor = !done && !why && (st.chest || 0) < r.cost, pick = resPick === r.id && !done && !why && !poor;
        const b = document.createElement('div');
        b.className = 'resItem' + (done ? ' rDone' : why ? ' rLock' : poor ? ' rPoor' : ' rBuy') + (r.kind === 'hall' ? ' hall' : '') + (pick ? ' rSel' : '') + (resFlash === r.id ? ' resNew' : '') + (resJust === r.id ? ' rJust' : '');
        // okno výskumu (rám vo farbe rasy, tieň, podstavec pod obrázkom) a pod ním zelené tlačidlo s cenou
        // okno sa dá otočiť ťukom – vzadu je popis (ako karty stavieb v hre); tlačidlo s cenou výskum hneď kúpi
        b.innerHTML = '<div class="win' + (resFlip === r.id ? ' flipped' : '') + '"><div class="side front">' + (r.opt ? '<em class="opt">nepovinné</em>' : '') +
          '<span class="pic"><img src="' + resIcon(r) + '" alt=""></span><b>' + resName(r) + '</b></div>' +
          '<div class="side back"><b>' + resName(r) + '</b><small>' + resDesc(r) + '</small></div></div>' +
          (done ? '' : '<button class="buyBtn"><img src="' + UI_ICONS.coinsFine + '" alt="">' + r.cost + '</button>') + // tlačidlo s cenou pod oknom (ako pri vylepšovaní hrdinu)
          (resJust === r.id ? '<span class="burst"><i></i><i></i>' + '<b></b>'.repeat(8) + '</span>' : ''); // iskry efektu odomknutia
        b.querySelector('.win').addEventListener('click', ev => {
          const w = ev.currentTarget; w.classList.toggle('flipped'); resFlip = w.classList.contains('flipped') ? r.id : null; AUDIO.play('click');
          clearTimeout(w._back);
          if (resFlip) w._back = setTimeout(() => { w.classList.remove('flipped'); if (resFlip === r.id) resFlip = null; }, 4000); // po chvíli sa otočí späť
        });
        const btn = b.querySelector('.buyBtn');
        if (btn) btn.addEventListener('click', ev => {
          ev.stopPropagation(); // ťuk na tlačidlo okno neotočí
          if (why) { toast(why); AUDIO.play('deny'); return; }
          if (poor) { toast('Chýba ' + (r.cost - (st.chest || 0)) + ' zlatiek – zlatky získaš v misiách'); AUDIO.play('deny'); return; }
          buyResearch(r);
        });
        grid.appendChild(b);
      }
      card.appendChild(grid); list.appendChild(card);
    }
    const scr = $('research');
    if (scroll) { const el = list.querySelector('.resCard.cur'); scr.scrollTop = el ? Math.max(0, el.offsetTop + el.offsetHeight - scr.clientHeight + 72) : scr.scrollHeight; } // spodok karty nad kartami záložiek // otvorí sa pri aktuálnej karte (I je dole)
    else scr.scrollTop = keep;
  }
  // ---- Nákupy: odomknutie rás, hrdinov alebo všetkého naraz (platby cez obchod aplikácií prídu neskôr) ----
  function renderShop() {
    const list = $('shopList'); list.innerHTML = '';
    const sec = t => { const h = document.createElement('div'); h.className = 'shopSec'; h.textContent = t; list.appendChild(h); };
    // počas vývoja: namiesto ceny tlačidlo Odomknúť (zadarmo); rasy okrem ľudí ešte nie sú hrateľné
    const item = (cls, img, name, desc, label, onClick) => {
      const r = document.createElement('div'); r.className = 'shopItem' + (cls ? ' ' + cls : '');
      r.innerHTML = img + '<div class="info"><b>' + name + '</b><small>' + desc + '</small></div>';
      const b = document.createElement('button'); b.className = 'btn up';
      b.textContent = label; b.disabled = !onClick;
      if (onClick) b.addEventListener('click', onClick);
      r.appendChild(b); list.appendChild(r);
    };
    const lockedHeroes = heroIds().filter(x => !ownsHero(x));
    item('bundle shine', '<img src="' + UI_ICONS.chest + '" alt="">', 'Kompletný balík', 'Odomkne všetkých hrdinov naraz (rasy pribudnú, keď budú hrateľné)',
      lockedHeroes.length ? 'Odomknúť' : 'Odomknuté', lockedHeroes.length ? () => lockedHeroes.forEach(buyHero) : null);
    sec('Rasy');
    for (const r of RACES.filter(x => x.state !== 'open'))
      item('', '<img src="' + crestURL(r) + '" alt="">', r.name, r.desc + ' Pripravujeme.', 'Čoskoro', null); // erb národa
    sec('Hrdinovia');
    for (const id of heroIds().filter(x => HEROES[x].price)) {
      const h = HEROES[id], own = ownsHero(id);
      item('', '<img src="' + heroIcon(id) + '" alt="">', h.name, h.desc, own ? (h.fem ? 'Odomknutá' : 'Odomknutý') : 'Odomknúť', own ? null : () => buyHero(id));
    }
  }
  document.querySelectorAll('.tabCard').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== mapTab) setTab(b.dataset.tab); }));
  $('heroBtn').addEventListener('click', () => setTab(mapTab === 'heroes' ? (st.world ? 'world' : 'map') : 'heroes')); // druhé ťuknutie Hrdinov zavrie
  $('trophyBtn').addEventListener('click', () => setTab(mapTab === 'trophies' ? (st.world ? 'world' : 'map') : 'trophies')); // druhé ťuknutie Trofeje zavrie
  $('icoStar').src = UI_ICONS.starFine; $('icoCoins').src = UI_ICONS.coinsFine;
  $('starBox').addEventListener('click', () => toast('Hviezdy získané v misiách – míňajú sa v Kráľovskej sieni'));
  $('pctBox').addEventListener('click', () => toast('Dobyté územia v celom svete'));

  function tapMap(x, y) {
    if (st.world) { tapWorld(x, y); return; }
    if (st.mapAnim) return;
    x -= mapOX(); // súradnice ostrova (je vycentrovaný)
    // ťuk na hrad alebo kamkoľvek do jeho regiónu otvorí misiu toho regiónu (hrad má prednosť pred susedným regiónom)
    const IW = island.w || MW, px = Math.round(x), py = Math.round(y), reg = px >= 0 && py >= 0 && px < IW && py < MH ? island.prov[py * IW + px] : 255;
    let i = island.nodes.findIndex(n => Math.hypot(n.x - x, n.y - 5 - y) <= 14);
    if (i < 0) i = reg === 255 ? -1 : reg;
    if (i < 0) return;
    const num = missionAt(i);
    if (num > st.unlocked) { toast('Najprv dobi misiu ' + dispNum(num - 1)); AUDIO.play('deny'); return; }
    st.mapSel = num; AUDIO.play('click'); openMission();
  }

  // animácia cestičky k novoodomknutej misii
  let mapFocusHold = null; // po víťazstve: čaká sa na kartičky noviniek ('deck') alebo na dobeh kamery k novému hradu ('cam')
  function mapTick(dt) {
    sailTick(dt);
    // po vyhratej misii sa mapa prekresľuje (prefarbenie provincie, plavba, posun k novému hradu) – ovládanie stojí, kým
    // sa neukážu kartičky noviniek, alebo (bez noviniek) kým kamera nedobehne
    if (mapFocusHold === 'cam' && Math.abs(mapCamTarget - mapCam) < 0.5 && Math.abs(mapCamXTarget - mapCamX) < 0.5) mapFocusHold = null;
    inputHold('mapAnim', st.phase === 'map' && !!(st.provAnim || st.mapAnim || st.sail || mapFocusHold));
    if (st.provAnim && st.phase === 'map') { st.provAnim.t += dt / 2; if (st.provAnim.t >= 1) st.provAnim = null; return; } // chodník a kartičky až po prefarbení
    const a = st.mapAnim;
    if (!a || st.phase !== 'map') return;
    a.t = 1; // chodník je nakreslený vopred, hneď sa prejde na ďalší hrad
    if (a.t >= 1) {
      st.mapAnim = null;
      const n = island.nodes[nodeOf(a.seg + 2)];
      if (n) {
        st.mapSel = a.seg + 2; renderMapPanel();
        focusMapNode(st.mapSel);
        AUDIO.play('unlock');
        const nm = st.mapSel;
        mapFocusHold = unlockItems(nm).length ? 'deck' : 'cam';
        setTimeout(() => { if (mapFocusHold === 'deck') mapFocusHold = null; if (st.phase === 'map') showUnlockDeck(nm); }, 400); // kartičky nových nepriateľov hneď po prefarbení provincie (nečaká sa, kým nový región dobliká)
      }
    }
  }

  // ---- kartičky s novinkami: po rozsvietení ďalšieho hradu, hráč ich odťuká jednu po druhej ----
  function unlockItems(m) {
    const items = []; // stavby a vylepšenia sa odomykajú výskumom – kartičky po misii oznamujú už len nových nepriateľov
    for (const foe of [].concat(enemyIntro(m) || [])) items.push({ icon: ICONS['e_' + foe.id], name: foe.name, tag: ENEMY[foe.id].giant ? (foeRace(m) === 'human' ? 'Pozor – obor ľudí' : 'Pozor – obor hordy') : 'Pozor – nový nepriateľ', desc: foe.desc.charAt(0).toUpperCase() + foe.desc.slice(1) + '.', foe: true });
    return items;
  }
  function showUnlockDeck(m) {
    const items = unlockItems(m);
    if (!items.length) return;
    const deck = $('unlockDeck'), stack = $('udStack');
    stack.innerHTML = '';
    const cards = items.map((it, i) => {
      const c = document.createElement('div');
      c.className = 'uCard deal' + (it.foe ? ' foe' : '');
      c.style.setProperty('--d', (0.15 + i * 0.12) + 's');
      c.innerHTML = '<span class="cnt">' + (i + 1) + ' / ' + items.length + '</span><span class="tag">' + it.tag + '</span>' +
        '<span class="pic"><img src="' + it.icon + '"></span><b>' + it.name + '</b><p>' + it.desc + '</p>';
      return c;
    });
    for (const c of cards.slice().reverse()) stack.appendChild(c); // prvá karta navrchu
    let top = 0;
    const layout = () => cards.forEach((c, i) => {
      const k = i - top;
      if (k < 0) return;
      c.style.zIndex = 50 - k;
      c.style.transform = 'translate(' + k * 6 + 'px,' + k * 6 + 'px) rotate(' + k * 2.5 + 'deg)';
      c.style.opacity = k > 3 ? 0 : 1;
    });
    layout();
    deck.classList.remove('out');
    deck.hidden = false;
    stack.onclick = () => {
      if (top >= cards.length) return;
      const c = cards[top++];
      c.classList.add('gone');
      AUDIO.play('click');
      setTimeout(() => c.remove(), 400);
      if (top < cards.length) { layout(); return; }
      setTimeout(() => { deck.classList.add('out'); setTimeout(() => { deck.hidden = true; deck.classList.remove('out'); }, 300); }, 250);
    };
  }

  // ---- okno hrdinu (ťuk na panel hrdinu pri stavaní): bonus za novú úroveň (1 z 3), schopnosti do slotov
  // a ich úrovne – za každú úroveň hrdinu 1 bod, schopnosť sa dá vylepšiť až po úroveň 10 ----

  const abilPowName = id => { const fx = ABIL_FX[id] || 'pow'; return fx.includes('pow') && fx.includes('dur') ? 'Sila a trvanie' : fx.includes('dur') ? 'Trvanie' : 'Sila'; };
  const abilFxTxt = (id, m) => { // čo už rozšírenia schopnosti dávajú
    const x = abx(id, m), fx = ABIL_FX[id] || 'pow', out = [];
    if (x.cd) out.push('dobíjanie −' + Math.round(ABX_CD * x.cd * 100) + ' %');
    if (x.pow && fx.includes('pow')) out.push('sila +' + Math.round(ABX_POW * x.pow * 100) + ' %');
    if (x.pow && fx.includes('dur')) out.push('trvanie +' + Math.round(ABX_DUR * x.pow * 100) + ' %');
    if (SPEC[id]) out.push(SPEC[id].txt(x.sp));
    return out.join(' · ');
  };
  // po otvorení karty hrdinu: ak čaká výber novej schopnosti, obraz sa plynule posunie na tlačidlo Vybrať (to sa leskne)
  function focusSkillPick(scroller) {
    const b = scroller && scroller.querySelector('.hero.cur .hSkill.empty .pick');
    if (!b) return;
    const top = b.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - scroller.clientHeight / 2 + b.offsetHeight / 2;
    lockInput(700); // počas posunu hráč obraz neposúva (inak by tlačidlo minul)
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }
  function renderHeroUp() { // okno hrdinu v boji: tá istá karta ako v ponuke hrdinov na mape
    const box = $('huBonus'); box.innerHTML = ''; box.appendChild(heroCardEl(st.hero));
    $('huSwap').hidden = ownedHeroes().length < 2 || st.phase === 'map';
  }
  function openHeroUp() {
    if (st.phase !== 'map' && (st.phase !== 'build' || isAssault())) return; // počas stavby a na mape (ponuka hrdinov)
    AUDIO.play('click');
    renderHeroUp();
    $('heroUp').hidden = false;
    requestAnimationFrame(() => focusSkillPick($('heroUp')));
  }
  const closeHeroUp = () => { $('heroUp').hidden = true; updateHud(); if (st.phase === 'build') renderBuild(); if (!$('map').hidden) { renderMapBar(); if (mapTab === 'heroes') renderHeroes(); } };
  $('huClose').addEventListener('click', () => { AUDIO.play('click'); closeHeroUp(); });
  $('huSwap').addEventListener('click', () => { closeHeroUp(); openHeroPick(); });
  $('heroUp').addEventListener('click', ev => { if (ev.target === $('heroUp')) closeHeroUp(); });

  $('overMap').addEventListener('click', showMap);
  $('overRetry').addEventListener('click', () => startMission(st.mission, st.tier, st.endless));
  // ikonka vzhľadu mapy
  function renderMapStyleBtn() {
    $('icoMapStyle').src = mapStyle === 'paper' ? FINE_ICONS.mapOn : FINE_ICONS.map; // zapnutá námornícka mapa: zelená ikonka
  }
  $('icoMapStyle').src = FINE_ICONS.map;
  $('mapStyleBtn').addEventListener('click', () => { // pohyblivá farebná mapa ↔ papierová námornícka mapa
    mapStyle = mapStyle === 'paper' ? 'live' : 'paper';
    AUDIO.play('click'); renderMapStyleBtn();
  });
  $('mapPlay').addEventListener('click', () => {
    if (!st.mapAnim && tierOpen(st.mapSel, st.mapTier || 0)) { AUDIO.play('click'); afterPress($('mapPlay'), () => startMission(st.mapSel, st.mapTier || 0)); } });
  // Menu na mape aj Späť z pozícií vedú na úvodný obrázok (Hrať / Nastavenia)
  function showMenu() {
    setTab('map', true);
    st.phase = 'title';
    // obrazovky pod úvodným obrázkom sa skryjú až po jeho zjavení, inak by cez prelínanie prebliklo bojisko/ostrov
    SPLASH.show(() => { $('map').hidden = true; $('slots').hidden = true; $('title').hidden = true; });
    AUDIO.play('click');
  }
  $('mapHome').addEventListener('click', showMenu);
  // štítok na zvitku: zvitok sa zvinie nahor a ukáže sa úvodná obrazovka
  document.querySelectorAll('.scrollTag img').forEach(i => { i.src = UI_ICONS.scrollTag; });
  function rollUp(screen, done) {
    const p = $(screen).querySelector('.paper');
    if (p.dataset.rolling) return;
    p.dataset.rolling = '1';
    // zvinutie ako rozvinutie naopak: orez papiera a posun spodnej tyče, bez zmeny výšky (plynulé aj na slabých zariadeniach)
    const h = p.offsetHeight, opt = { duration: 600, easing: 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' };
    p.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], opt);
    for (const el of scrollFollowers(p)) el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + (-h) + 'px)' }], opt);
    AUDIO.play('paper');
    // zvinutie ostane (fill forwards), kým ho nezruší ďalšie rozvinutie (unrollScroll to robí hneď na začiatku) – keby sa zrušilo tu,
    // zvitok by pri návrate do menu na okamih preblikol celý, kým ho úvodná obrazovka po prelínaní neskryje
    setTimeout(() => { delete p.dataset.rolling; done(); }, 650);
  }
  $('slotsTag').addEventListener('click', () => rollUp('slots', showMenu));
  $('raceBack').addEventListener('click', () => { AUDIO.play('click'); showSlots(); });
  // Nastavenia na úvodnom obrázku: jediné miesto pre hudbu, zvuky a jazyk
  function syncSound() {
    document.querySelectorAll('.setIc.snd').forEach(b => {
      const on = AUDIO.prefs[b.dataset.kind];
      b.classList.toggle('off', !on);
      b.title = (b.dataset.kind === 'music' ? 'Hudba' : 'Zvuky') + (on ? ' zapnuté' : ' vypnuté');
    });
  }
  document.querySelectorAll('.setIc.snd').forEach(b => b.addEventListener('click', () => {
    AUDIO.setPref(b.dataset.kind, !AUDIO.prefs[b.dataset.kind]);
    syncSound(); AUDIO.play('click');
  }));
  document.querySelectorAll('.icoMusic').forEach(i => { i.src = UI_ICONS.music; }); document.querySelectorAll('.icoSound').forEach(i => { i.src = UI_ICONS.sound; }); $('icoLang').src = UI_ICONS.flags.sk;
  // jazyky: zatiaľ len slovenčina, ostatné sú pripravené miesta s vlajkou (preklad príde, keď budú texty hotové)
  UI_ICONS.langs.forEach(l => {
    const b = document.createElement('button');
    b.className = 'lang' + (l.ready ? ' cur' : ' soon');
    b.innerHTML = '<img src="' + UI_ICONS.flags[l.id] + '" alt=""><span>' + l.name + (l.ready ? '' : '<small>čoskoro</small>') + '</span>';
    b.addEventListener('click', () => { if (l.ready) AUDIO.play('click'); else AUDIO.play('deny'); });
    $('langList').appendChild(b);
  });
  let setView = 'closed';
  function setSettings(v) {
    setView = v;
    $('setPanel').hidden = v === 'closed'; $('splashBtns').classList.toggle('hide', v !== 'closed');
    $('setMain').hidden = v !== 'main'; $('langList').hidden = v !== 'lang';
    $('setHead').textContent = v === 'lang' ? 'Jazyk' : 'Nastavenia';
    AUDIO.play('click');
  }
  $('splashSet').addEventListener('click', () => setSettings('main'));
  $('langBtn').addEventListener('click', () => setSettings('lang'));
  $('setBack').addEventListener('click', () => setSettings(setView === 'lang' ? 'main' : 'closed'));
  syncSound();
  $('gemBox').addEventListener('click', () => toast('Obchod s gemami pripravujeme'));
  $('chestBox').addEventListener('click', () => toast('Truhlica: zlatky na útok na hrad v poslednej misii'));

  // 6 hrateľných národov (Roj je len príbehový nepriateľ); erb = img/erby/<key>.png, zavesí sa na podstavec na miesto CREST_AT (tools/menu_crests.py)
  const RACES = [
    { name: 'Ľudia',      key: 'ludia',     state: 'open',            desc: 'Rytieri, kamenné hradby a odvážni hrdinovia.',  perks: ['hradby', 'rytieri', 'hrdinovia'] },
    { name: 'Orkovia',    key: 'orkovia',   state: 'open',            desc: 'Surová sila a nekonečné hordy.',                 perks: ['sila', 'hordy', 'besnenie'] },
    { name: 'Púštny ľud', key: 'pustny',    state: 'open',                  desc: 'Kočovníci púšte a chrámy starých bohov slnka.',  perks: ['slnko', 'piesok', 'oázy'] },
    { name: 'Elfovia',    key: 'elfovia',   state: 'open',            desc: 'Presní lukostrelci a lesná mágia.',              perks: ['lukostrelci', 'mágia', 'lesy'] },
    { name: 'Nemŕtvi',    key: 'nemrtvi',   state: 'open',            desc: 'Padlí kostlivci vstávajú znova do boja.',        perks: ['oživovanie', 'kliatby', 'strach'] },
    { name: 'Trpaslíci',  key: 'severania', state: 'open',            desc: 'Severskí baníci a kováči, čo vládnu pod horou.',  perks: ['runy', 'vyhne', 'mráz'] },
  ];
  const CREST_AT = {"ludia": [27, 23], "orkovia": [24, 23], "nemrtvi": [24, 23], "elfovia": [27, 23], "pustny": [27, 23], "severania": [27, 23]}; // ľavý horný roh erbu na podstavci 122x132 (tools/menu_crests.py, stand.json)
  const crestURL = r => 'img/erby/' + r.key + '.png';
  // ---- menu: 4 pozície na uloženie ----
  // červený pixelový kôš na vymazanie pozície (14×16 bodov)
  const TRASH = (() => {
    const R = (x, y, w, h, c) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
    const K = '#2a0a06', svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 16" shape-rendering="crispEdges">' +
      R(4, 0, 6, 1, K) + R(4, 1, 1, 1, K) + R(9, 1, 1, 1, K) + R(5, 1, 4, 1, '#e84838') +
      R(0, 2, 14, 4, K) + R(1, 3, 12, 1, '#ff9a80') + R(1, 4, 12, 1, '#e84838') +
      R(1, 6, 12, 10, K) + R(2, 6, 10, 9, '#d8402c') + R(2, 6, 1, 8, '#ff7a60') + R(11, 6, 1, 9, '#a8261c') + R(2, 14, 10, 1, '#a8261c') +
      R(4, 8, 1, 5, '#7c1810') + R(7, 8, 1, 5, '#7c1810') + R(9, 8, 1, 5, '#7c1810') + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  })();
  // vlastné potvrdenie v štýle hry (okno prehliadača confirm() nevyzerá dobre)
  function ask(title, text, onOk) {
    $('askImg').src = TRASH; $('askTitle').textContent = title; $('askText').textContent = text;
    const box = $('askBox'), close = () => { box.hidden = true; };
    box.hidden = false;
    $('askNo').onclick = () => { AUDIO.play('click'); close(); };
    $('askOk').onclick = () => { close(); AUDIO.play('sell'); onOk(); };
    box.onclick = ev => { if (ev.target === box) close(); };
  }
  // rozvinutie zvitku s pozíciami (výška pergamenu z 0 na plnú, spodná tyč ide s ním)
  // spodná tyč a štítok Späť idú pri rozvíjaní a zvíjaní s okrajom papiera
  const scrollFollowers = p => { const sc = p.parentElement, rods = sc.querySelectorAll('.rod'); return [rods[rods.length - 1], sc.querySelector('.scrollTag')].filter(Boolean); };
  const scrollAnims = p => [p, ...scrollFollowers(p)].flatMap(el => el.getAnimations().filter(a => a.effect && a.effect.getKeyframes().some(k => k.clipPath || (k.transform && k.transform.includes('translateY')))));
  const stopScrollAnims = p => scrollAnims(p).forEach(a => a.cancel());
  function unrollScroll(anim, screen, quick) { // quick: rozvinutie hneď po zvinutí (listovanie pozícií) – bez čakania a o niečo rýchlejšie
    screen = screen || 'slots';
    const p = $(screen).querySelector('.paper');
    stopScrollAnims(p); // zruší dobehnuté zvinutie, ktoré by papier nechalo orezaný
    p.style.transition = 'none'; p.style.height = 'auto'; // papier má hneď plnú výšku (rozloženie sa počíta raz)
    const h = p.scrollHeight, PXS = UI_ICONS.scrollArt && UI_ICONS.scrollArt() ? 2 : 3; // zvitok z PixelLabu v jemnej kresbe (2 body obrazovky na bod)
    const aw = Math.ceil(p.clientWidth / PXS), ah = Math.ceil(h / PXS);
    if (!aw || !h) { requestAnimationFrame(() => unrollScroll(anim, screen)); return; } // ešte nemá rozmery (papier s nulovou šírkou sa nedá nakresliť)
    p.style.backgroundImage = 'url(' + UI_ICONS.scrollPaper(aw, ah) + ')'; p.style.backgroundSize = aw * PXS + 'px ' + ah * PXS + 'px';
    $(screen).querySelectorAll('.rod').forEach((r, i) => {
      const rw = Math.ceil(r.offsetWidth / PXS), art = !!(UI_ICONS.scrollArt && UI_ICONS.scrollArt());
      r.classList.toggle('art', art);
      r.style.backgroundImage = 'url(' + UI_ICONS.scrollRod(rw, i > 0) + ')'; r.style.backgroundSize = rw * PXS + 'px ' + (art ? 38 : 27) + 'px';
    });
    if (!anim) return;
    // rozvinutie: papier sa odkrýva orezom zhora nadol a spodná tyč (aj so štítkom Späť) ide posunom s ním;
    // nemení sa výška, takže prehliadač počas animácie neprepočítava rozloženie menu (predtým to na slabších zariadeniach sekalo)
    const opt = { duration: quick ? 650 : 900, delay: quick ? 0 : 300, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' };
    p.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], opt);
    for (const el of scrollFollowers(p)) el.animate([{ transform: 'translateY(' + (-h) + 'px)' }, { transform: 'translateY(0)' }], opt);
    setTimeout(() => AUDIO.play('paper'), quick ? 0 : 300); // zvuk spolu s rozvíjaním
  }
  // papier a tyče sa kreslia na presnú šírku zvitku – keď sa zvitok rozšíri či zúži (zmena okna, otočenie mobilu),
  // prekreslia sa nanovo; sleduje sa samotný papier, takže sa zmeria až nová šírka (nie stará pred úpravou hry)
  const scrollRO = new ResizeObserver(entries => {
    for (const en of entries) {
      const p = en.target, w = Math.round(en.contentRect.width), sc = p.closest('.screenOverlay');
      if (p._w === w) continue;
      const had = p._w != null; p._w = w;
      if (had && w && sc && !sc.hidden && !p.dataset.rolling && !scrollAnims(p).some(a => a.playState === 'running')) unrollScroll(false, sc.id); // počas rozvíjania nie (zrušilo by ho)
    }
  });
  scrollRO.observe($('slots').querySelector('.paper')); // výber národa už zvitok nemá (erby na podstavcoch)
  // ťuk na tlačidlo menu: tlačidlo sa hneď zatlačí a zaznie zvuk; ťažšia práca (načítanie pozície, mapa, terén misie)
  // sa spustí až po vykreslení tejto odozvy, takže aj na pomalom zariadení je hneď vidieť, že ťuk zabral
  let pressBusy = false;
  function afterPress(el, fn) {
    if (pressBusy) return;
    pressBusy = true;
    if (el) el.classList.add('pressed');
    let started = false;
    const run = () => { if (started) return; started = true; setTimeout(() => { try { fn(); } finally { pressBusy = false; if (el) el.classList.remove('pressed'); } }, 0); };
    requestAnimationFrame(run); setTimeout(run, 120); // poistka: keď prehliadač práve nekreslí (skrytá karta), nečaká sa na snímku
  }
  function showSlots(opts) {
    st.phase = 'title';
    $('title').hidden = true; $('map').hidden = true;
    $('slots').hidden = false;
    AUDIO.music('map');
    if (!(opts && opts.still)) slotPage = Math.floor((Math.min(SLOTS, Math.max(1, SLOT)) - 1) / SLOT_PAGE); // otvorí sa strana s naposledy hranou pozíciou
    renderSlotPage();
    unrollScroll(!(opts && opts.still));
  }
  let slotPage = 0;
  const SLOT_PAGES = Math.ceil(SLOTS / SLOT_PAGE);
  // šípka na boku zvitku: zlatá s tmavým obrysom, v jemnej mriežke (7×11 bodov, kreslí sa 3×)
  const slotArrowImg = right => {
    const rows = ['.....KK', '....KYK', '...KYYK', '..KYYYK', '.KYYYYK', 'KYYYYOK', '.KYYYOK', '..KYYOK', '...KYOK', '....KOK', '.....KK'];
    let r = '';
    rows.forEach((row, y) => [...row].forEach((ch, x) => { const c = { K: '#1c140e', Y: '#f8d048', O: '#b88420' }[ch]; if (c) r += '<rect x="' + (right ? 6 - x : x) + '" y="' + y + '" width="1" height="1" fill="' + c + '"/>'; }));
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="21" height="33" viewBox="0 0 7 11" shape-rendering="crispEdges">' + r + '</svg>');
  };
  function setSlotPage(p) {
    p = Math.max(0, Math.min(SLOT_PAGES - 1, p));
    const paper = $('slots').querySelector('.paper');
    if (p === slotPage || paper.dataset.rolling) return;
    slotPage = p;
    rollUp('slots', () => { renderSlotPage(); unrollScroll(true, 'slots', true); }); // zvitok sa zvinie a rozvinie s ďalšími pozíciami
  }
  (() => { // šípky a potiahnutie prstom do strany
    const prev = $('slotPrev'), next = $('slotNext'), list = $('slotList');
    prev.querySelector('img').src = slotArrowImg(false); next.querySelector('img').src = slotArrowImg(true);
    prev.addEventListener('click', () => setSlotPage(slotPage - 1));
    next.addEventListener('click', () => setSlotPage(slotPage + 1));
    let sx = null, sy = 0;
    list.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
    list.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { list.dataset.swiped = '1'; setSlotPage(slotPage + (dx < 0 ? 1 : -1)); } });
    list.addEventListener('click', e => { if (list.dataset.swiped) { e.stopPropagation(); delete list.dataset.swiped; } }, true); // potiahnutie nie je ťuk na pozíciu
  })();
  function renderSlotPage() {
    const box = $('slotList'); box.innerHTML = '';
    $('slotPrev').disabled = slotPage <= 0; $('slotNext').disabled = slotPage >= SLOT_PAGES - 1;
    $('slotDots').innerHTML = Array.from({ length: SLOT_PAGES }, (_, i) => '<i' + (i === slotPage ? ' class="on"' : '') + '></i>').join('');
    for (let n = slotPage * SLOT_PAGE + 1; n <= Math.min(SLOTS, (slotPage + 1) * SLOT_PAGE); n++) {
      const info = slotInfo(n), c = document.createElement('div');
      c.className = 'slot' + (info ? '' : ' empty');
      const rc = info && RACES.find(r => r.name === info.race); // rozohraná pozícia: erb národa, jeho názov a koľko percent hry je prejdených
      c.innerHTML = (info ? '<span class="slotCrest">' + (rc ? '<img src="' + crestURL(rc) + '" alt="">' : '') + '</span><div class="slotInfo"><b class="raceN">' + info.race + '</b></div><span class="slotPct">' + Math.round(info.won / MAX_MISSION * 100) + ' %</span>'
        : '<span class="slotNum">' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n - 1] + '</span><div class="slotInfo"><b>Nová hra</b><small>Prázdna pozícia</small></div>') + (info ? '<button class="slotDel" title="Vymazať"><img src="' + TRASH + '" alt="Vymazať"></button>' : '<span class="slotGo"><img src="' + UI_ICONS.plus + '" alt="Nová hra"></span>');
      c.addEventListener('click', () => { // rozohraná pozícia rovno na ostrov, nová na výber rasy
        AUDIO.play('build');
        afterPress(c, () => {
          if (!info) clearSlot(n); // nová hra začína úplne načisto: kráľ, žiadne skúsenosti ani schopnosti (aj po starých zvyškoch)
          loadSlot(n);
          if (info) { $('slots').hidden = true; showMap(); } else showTitle();
        });
      });
      const del = c.querySelector('.slotDel');
      if (del) del.addEventListener('click', ev => {
        ev.stopPropagation();
        AUDIO.play('click');
        ask('Vymazať pozíciu ' + n + '?', 'Postup sa stratí natrvalo.', () => { clearSlot(n); showSlots({ still: true }); });
      });
      box.appendChild(c);
    }
  }
  // ---- menu: výber rasy (po výbere sa otvorí mapa) ----
  function showTitle() {
    $('slots').hidden = true;
    $('title').hidden = false;
    AUDIO.music('map');
    renderRaceCar(Math.max(0, RACES.findIndex(r => r.name === (st.race || 'Ľudia'))));
  }
  // výber národa: jeden drevený podstavec stojí na mieste, erby sa okolo neho točia v kruhu (susedné visia vedľa, menšie a stmavené); ťuk na stredný erb spustí hru
  let raceCur = 0, raceStand = null, raceCrests = null;
  function renderRaceCar(start) {
    if (!raceStand) {
      raceStand = document.createElement('div'); raceStand.className = 'rStand';
      raceStand.innerHTML = '<img class="rBase" src="img/erby/stand.png" alt="">' +
        '<img class="rChain" src="' + FINE_ICONS.lock + '" alt="" style="left:106px;top:113px;width:32px;height:32px"><div class="rName"></div>';
      raceCrests = RACES.map((r, i) => {
        const c = document.createElement('img'); c.className = 'rCrest' + (r.state === 'open' ? '' : ' lk'); c.alt = '';
        const [cx, cy] = CREST_AT[r.key];
        c.style.left = cx * 2 + 'px'; c.style.top = cy * 2 + 'px';
        c.onload = () => { c.style.width = c.naturalWidth * 2 + 'px'; c.style.height = c.naturalHeight * 2 + 'px'; };
        c.src = crestURL(r);
        c.addEventListener('click', ev => { ev.stopPropagation(); if (i === raceCur) pickRace(); else { AUDIO.play('click'); raceGo(i); } });
        raceStand.insertBefore(c, raceStand.querySelector('.rChain'));
        return c;
      });
      $('raceCar').appendChild(raceStand);
      $('raceDots').innerHTML = RACES.map(() => '<i></i>').join('');
    }
    raceGo(start);
  }
  function raceGo(i) {
    raceCur = (i + RACES.length) % RACES.length;
    const r = RACES[raceCur];
    raceCrests.forEach((c, j) => {
      let o = j - raceCur; if (o > 3) o -= RACES.length; if (o < -3) o += RACES.length;
      const far = Math.abs(o) > 1;
      c.style.transform = 'translateX(' + (o * 172) + 'px) scale(' + (o ? 0.6 : 1) + ')';
      c.style.opacity = far ? 0 : 1;
      c.style.zIndex = o ? 1 : 5;
      c.style.pointerEvents = far ? 'none' : '';
      c.classList.toggle('side', !!o); c.classList.toggle('mid', !o); c.classList.toggle('lk', RACES[j].state !== 'open');
    });
    if (raceGo.ready) { // pri prepínaní zámok zhasne a znova sa ukáže, až keď erb dorazí na podstavec
      raceStand.classList.add('swap'); clearTimeout(raceGo.t);
      raceGo.t = setTimeout(() => { raceStand.classList.toggle('lockd', RACES[raceCur].state !== 'open'); raceStand.classList.remove('swap'); }, 300);
    } else { raceStand.classList.toggle('lockd', r.state !== 'open'); raceGo.ready = true; }
    raceStand.querySelector('.rName').textContent = r.name;
    [...$('raceDots').children].forEach((d, j) => d.classList.toggle('on', j === raceCur));
    const pk = $('racePick');
    pk.className = r.state === 'open' ? '' : r.state;
    pk.innerHTML = r.state === 'open' ? 'Vybrať' : r.state === 'soon' ? 'Čoskoro' : '<img src="' + ICONS.gem + '" alt="">' + r.price;
  }
  function pickRace() {
    const r = RACES[raceCur];
    if (r.state === 'soon') { toast(r.name + ': čoskoro, prídu v aktualizácii'); AUDIO.play('deny'); return; }
    if (r.state === 'gem') { toast('Odomykanie za gemy pripravujeme'); AUDIO.play('deny'); return; }
    AUDIO.play('click');
    raceStand.classList.add('chosen'); // erb sa rozžiari
    afterPress($('racePick'), () => { raceStand.classList.remove('chosen'); saveJSON(sk('race'), r.name); st.race = r.name; applyRace(); saveProgress(); showMap(); });
  }
  $('racePrev').addEventListener('click', () => { AUDIO.play('click'); raceGo(raceCur - 1); });
  $('raceNext').addEventListener('click', () => { AUDIO.play('click'); raceGo(raceCur + 1); });
  { let sx = null; // potiahnutie prstom do strany prepne národ
    $('raceCar').addEventListener('pointerdown', e => { sx = e.clientX; });
    $('raceCar').addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 30) { const d = e.clientX < sx ? 1 : -1; AUDIO.play('click'); raceGo(raceCur + d); } sx = null; });
  }
  $('racePick').addEventListener('click', pickRace);

  // odpočet budovania počas obliehania (stojí, kým kráľ vyberá talent)


  // po vlne (aj počas stavania) sa hrdina pokojne prejde späť k radnici, namiesto skoku na miesto
  // hrdina vychádza z hradby postavenej priamo pod neho: kráča rovno na voľné políčko (aj cez hradbu, z ktorej vychádza), potom pokračuje ako zvyčajne
  function heroEscape(k, dt) {
    const e = k.escape, dx = e.x - k.x, dy = e.y - k.y;
    if (Math.hypot(dx, dy) > 0.5 && hero8(heroDef().spr)) k.face8 = dir8(dx, dy);
    if (moveTo(k, e.x, e.y, (k.spd || 26) * 1.15, dt)) { k.okX = k.x; k.okY = k.y; k.escape = null; k.next = null; k.repath = 0; }
  }
  function heroWalkHome(dt) {
    const k = st.king;
    if (!k || k.dead || !(st.phase === 'pause' || st.phase === 'build')) return;
    k.tgt = null; k.aim = null; k.flash = Math.max(0, (k.flash || 0) - dt); k.swing = Math.max(0, (k.swing || 0) - dt); // aim: po búraní tábora by mieril na stavbu a kĺzal v postoji útoku
    if (k.escape) { heroEscape(k, dt); return; }
    const h = heroPos(k); // na stanovište, kde ho hráč nechal (inak k radnici)
    if (Math.hypot(h.x - k.x, h.y - k.y) <= 1) return;
    moveKnight(k, h.x, h.y, (k.spd || 26) * 1.15, dt); // len po ceste ako vojaci – cez hradby neprejde
  }
  // obliehacie stroje po vlne dôjdu samy na svoje štartové miesto (updateSiege mimo boja ide domov a doma sa otočí k horde)
  function siegeWalkHome(dt) {
    if (!(st.phase === 'pause' || st.phase === 'build')) return;
    for (const u of st.soldiers) if (u.siege && !u.dead) updateSiege(u, dt);
  }
  // ---- strážca plátien: prehliadač môže v karte na pozadí uspať plátna (šetrí grafickú pamäť) a pri návrate ich vrátiť
  // prázdne – ostrov, hrady, budovy a jednotky sa potom nevykreslia a ostane len to, čo sa kreslí priamo (čísla, hviezdy).
  // Strážne plátno s farebným bodom a obrázok ostrova sa občas skontrolujú; keď obsah zmizol, hra sa načíta znova.
  const guardCv = document.createElement('canvas'); guardCv.width = guardCv.height = 4;
  const guardCx = guardCv.getContext('2d'); guardCx.fillStyle = '#ff00ff'; guardCx.fillRect(0, 0, 4, 4);
  const lostCtx = (c, x, y) => (c.isContextLost && c.isContextLost()) || c.getImageData(x, y, 1, 1).data[3] === 0;
  function canvasesLost() {
    try {
      if (lostCtx(guardCx, 1, 1)) return true;
      if (island && island.bg && lostCtx(island.bg.getContext('2d'), island.bg.width >> 1, island.bg.height >> 1)) return true; // stred ostrova je vždy súš
      const coin = SPR.coin && SPR.coin[0]; // malý sprite (minca má plný stred) – aj malé obrázky stavieb a jednotiek
      if (coin && lostCtx(coin.c.getContext('2d'), coin.w >> 1, coin.h >> 1)) return true;
    } catch (e) { }
    return false;
  }
  let reloading = false;
  const reloadIfLost = () => { if (!reloading && !document.hidden && canvasesLost()) { reloading = true; location.reload(); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(reloadIfLost, 300); });
  screen.addEventListener('contextrestored', () => { if (!reloading) { reloading = true; location.reload(); } }); // hlavné plátno prišlo o obsah

  // ---------------- Slučka ----------------
  let last = performance.now(), acc = 0;
  const DT = 1 / 60;
  // ---- šetrenie batérie: obraz sa nekreslí pri každej obnove displeja (120 Hz telefóny by kreslili 120× za sekundu
  // celé plátno v plnom rozlíšení) – v boji najviac 60 snímok, pri stavaní a na mape 30 (pri dotyku prstom krátko 60),
  // keď obrazovku zakrýva menu (výskum, hrdinovia, obchod, pozície, úvod), len 5; herná logika beží ďalej normálne ----
  let lastDraw = 0, touchT = 0;
  const COVERS = ['heroes', 'research', 'perks', 'shop', 'trophies', 'slots', 'title'].map(id => document.getElementById(id)).filter(Boolean);
  ['pointerdown', 'pointermove', 'wheel'].forEach(ev => window.addEventListener(ev, () => { touchT = performance.now(); }, { passive: true }));
  function drawFps(now) {
    if (st.phase === 'title' || COVERS.some(el => !el.hidden)) return 5;
    if (st.phase === 'battle' && !st.paused) return 60;
    return now - touchT < 600 ? 60 : 30; // ťahanie stavby, posúvanie mapy – plynulo
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const draw = now - lastDraw >= 1000 / drawFps(now) - 3; // 3 ms rezerva: pri 60 Hz displeji sa 30 snímok trafí na každú druhú obnovu
    if (draw) lastDraw = now;
    if (!scene) { resize(); requestAnimationFrame(frame); return; }
    if (st.paused) { acc = 0; if (draw) render(now / 1000); requestAnimationFrame(frame); return; } // pauza: všetko stojí, len sa kreslí
    if (st.phase === 'battle') {
      // spomalenie na tretinu, posledných 0,3 s sa plynulo vráti na plnú rýchlosť
      const slow = slowmoT <= 0 ? 1 : slowmoT > 0.3 ? 0.33 : 0.33 + 0.67 * (1 - slowmoT / 0.3);
      slowmoT = Math.max(0, slowmoT - dt);
      acc += dt * st.speed * slow;
      while (acc >= DT && st.phase === 'battle') { update(DT); acc -= DT; }
    } else { acc = 0; updateFx(dt); mapTick(dt); heroWalkHome(dt); siegeWalkHome(dt); }
    camTick(dt);
    syncJoy(); // ovládač hrdinu len v boji, kým hrdina žije
    if (!draw) { requestAnimationFrame(frame); return; }
    render(now / 1000);
    if (st.phase !== 'title') hudTick(); // na úvodnej obrazovke je HUD skrytý – neprepisovať jeho štýly každú snímku (spomaľovalo ťuky na slabších tabletoch)
    requestAnimationFrame(frame);
  }

  // ---- načítanie: veľké sady snímok (8 smerov) sa vyrábajú po kúskoch medzi snímkami obrazovky, takže úvod beží
  // plynulo a pásik na úvodnom obrázku ukazuje postup; hra sa spustí, až keď je všetko hotové ----
  initSprites();
  initOrcSprites(); // horda orkov v 8 smeroch (js/orcs8.js)
  initBuildingSprites();
  initSiegeSprites(); // obliehacie stroje v 8 smeroch (js/siege.js)
  (async () => {
    const keys = SPR_TASKS.slice();
    for (let i = 0; i < keys.length; i++) {
      void SPR[keys[i]]; // vyrobí sadu, ak ju už niečo nevyrobilo skôr
      SPLASH.progress((i + 1) / keys.length);
      await new Promise(r => setTimeout(r, 0));
    }
    initIcons();
    resize();
    window.addEventListener('resize', resize);
    updateHud();
    requestAnimationFrame(frame);
    SPLASH.done();
  })();
  // predpríprava zásahov na pozadí: biely záblesk (vlastné jednotky) a červený nádych (nepriatelia) sa inak vyrábali
  // až pri prvom zásahu každej snímky a v boji to spôsobovalo drobné zaseknutia; robí sa po malých dávkach (najviac ~5 ms)
  SPLASH.onPlay = () => showSlots(); // zelené tlačidlo Hrať na úvodnom obrázku otvorí pozície

  // ---------------- Ladenie ----------------
  function postPNG(canvas, name) {
    return fetch('/snap?name=' + encodeURIComponent(name), { method: 'POST', body: canvas.toDataURL('image/png') });
  }
  function snap(name, scale) {
    scale = scale || 4;
    const c = document.createElement('canvas'); c.width = W * scale; c.height = bufH() * scale;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(buf, 0, 0, c.width, c.height);
    return postPNG(c, name);
  }
  function sheet(name, scale) {
    scale = scale || 6;
    const list = [];
    for (const k in SPR) SPR[k].forEach(s => list.push(s));
    for (const k in BSPR) [BSPR[k]].flat(2).forEach(s => list.push(s));
    const w = list.reduce((a, s) => a + s.w + 3, 3), h = Math.max(...list.map(s => s.h)) + 6;
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = '#56923a'; x.fillRect(0, 0, c.width, c.height);
    let px = 3;
    for (const s of list) { x.drawImage(s.c, px * scale, (h - 3 - s.h) * scale, s.w * scale, s.h * scale); px += s.w + 3; }
    return postPNG(c, name);
  }
  window.FW = { DIFF, meta, perk, st, G, costOf, moveBuilding, renderBuild, get camY() { return camY; }, get slowmoT() { return slowmoT; }, hudTick, ability, SPECS, KTYPES, BUILD, ENEMY, WUNIT, snap, sheet, update, spawnEnemy, render, addBuilding, startWave, rebuildOcc, showMap, startMission, missionWon, castSpell, selectSpell, SPELLS, KING_SLOT_LVL, HEROES, switchHero, setActiveHero, ownedHeroes, heroDef, heroWalkHome, siegeWalkHome,
    enterBuild, enterLand, openWorld, worldLandAt, reviveKing, reviveCost, TIERS, starsOf, tierOpen, showUnlockDeck, openHeroUp, kingMeta, gainKingXp, volley, has, lvlCap, hallCap, bCap, bUpCost, hallUpCost, repairCost, bRepairCost, bMaxHp, hallMax, zoneTopRow, inZone, inHall, occAt, kingMax, orderSiege, SIEGE_BUY: BUY, knightsBlocked, applyRace, placeAt, bldLimit, deployArmy, ARMY, depAt, get island() { return island; }, mapOX, RES, resHas, kindCap, renderResearch, showTitle, get res() { return st.res; }, get mapView() { return { cam: mapCam, camX: mapCamX, W, H, low: mapBarH() * DPR / S, head: MAP_HEAD }; } };
})();
