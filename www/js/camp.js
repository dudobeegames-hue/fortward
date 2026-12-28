'use strict';
// Fortward – stavby táborov a hradov protivníka (spoločné pre hru aj editor hradov www/dev/castle-editor.html).
// ---- tábor hordy (od misie 6): stavby nepriateľskej rasy na hornom okraji bojiska, mimo dostrelu veží ----
// Každá stavba má všeobecnú úlohu (ostreľovač, veža, liečiteľ, posilňovač, liaheň jednotiek, opevnenie, srdce);
// meno a vzhľad jej dodá rasa protivníka (CAMP_PIECES). Keď bude hráč hrať za inú rasu, tábor sa poskladá
// z budov rasy, proti ktorej hrá.
const CAMP_ROLES = {
  bombard: { hp: 260, gold: 40, what: 'z diaľky ostreľuje tvoje budovy' },
  tower:   { hp: 300, gold: 30, what: 'strieľa na tvoje jednotky v okolí' },
  totem:   { hp: 200, gold: 35, what: 'kým stojí, horda sa pomaly lieči' },
  drum:    { hp: 180, gold: 30, what: 'kým stojí, horda je rýchlejšia' },
  spawn:   { hp: 260, gold: 35, what: 'vychádzajú z nej jednotky jej druhu – keď padne, ten druh už v misii nepríde' },
  wall:    { hp: 220, gold: 8,  what: 'kryje tábor – vojaci ho musia najprv prelomiť' },
  keep:    { hp: 900, gold: 80, what: 'srdce tábora – keď padne, zrúti sa celý tábor' },
  trap:    { hp: 120, gold: 10, what: 'pasca – zraní alebo zastaví vojakov, ktorí cez ňu prejdú; nedá sa zničiť' },
  support: { hp: 200, gold: 30, what: 'pomocná stavba – v tábore nebojuje, len ho dopĺňa' },
};
// stavby hradov podľa rasy protivníka (len budovy, ktoré rasa v hre naozaj stavia): druh → úloha, meno, obrázok, veľkosť v políčkach
// mriežky (size, predvolene 1×1) a pri liahni druh jednotky (unit); opts = liaheň s viacerými druhmi, v editore sa dá zvoliť jeden (q.u). Hrady sa skladajú v editore hradov (www/dev/castle-editor.html)
// a ukladajú do js/castles.js. Ľudské stavby ožijú, keď sa bude dať hrať za orkov.
const CAMP_PIECES = {
  orc: { // všetky stavby, ktoré má hráč za orkov (rovnaké druhy a mená ako v hre)
    // liahne vypúšťajú druhy hordy z vĺn (unit)
    barracks:  { role: 'spawn', unit: ['orc', 'goblin'], opts: { orc: 'orkovia', goblin: 'goblini' }, name: 'Orkský barak', spr: () => OBSPR.barracks || BSPR.orcBarracks }, // ako v hre: sekerníci alebo goblini s nožíkom
    range:     { role: 'spawn', unit: 'garcher',           name: 'Goblinská strelnica', spr: () => OBSPR.range || BSPR.goblinRange },
    stables:   { role: 'spawn', unit: ['wolf'], label: 'vlčí jazdci', name: 'Vlčia ohrada', spr: () => OBSPR.stables || BSPR.wolfPen },
    armory:    { role: 'spawn', unit: 'brute',             name: 'Jama surovcov',       spr: () => OBSPR.armory || BSPR.brutePit },
    falconry:  { role: 'spawn', unit: 'bat',               name: 'Netopierí brloh',     spr: (o, t) => OBSPR.falconry || BSPR.batCave[Math.floor(t * 4) % 2] },
    chapel:    { role: 'spawn', unit: 'shaman',            name: 'Šamanský stan',       spr: (o, t) => OBSPR.chapel || BSPR.shamanHut[Math.floor(t * 3) % 2] },
    workshop:  { role: 'support', name: 'Opravárska chatrč', spr: () => OBSPR.workshop || BSPR.orcTent }, // ako v hre opravuje (goblini vychádzajú z baraku)
    // veže a vrhač: tábor hordy ich má otočené k hráčovi (veža spredu, trebuchet strieľa nadol)
    tower:     { role: 'tower',   name: 'Orkská veža',     spr: o => (OBSPR.tower && OBSPR.tower[campLvl(o)]) || BSPR.orcTower[campLvl(o)], lvlArt: true },
    mage:      { role: 'tower',   name: 'Ohnivý totem',    spr: o => OBSPR.mage[campLvl(o)], lvlArt: true },
    icetower:  { role: 'tower',   name: 'Jedový kotol',    spr: o => OBSPR.icetower[campLvl(o)], lvlArt: true },
    ballista:  { role: 'bombard', name: 'Trebuchet',       spr: o => campTreb(o), fixed: true }, // nevylepšuje sa (ako v hre)
    mine:      { role: 'support', name: 'Zlatá baňa',      spr: () => OBSPR.mine || BSPR.mine }, // orkská baňa z PixelLabu
    pit:       { role: 'trap',    name: 'Jama s ostňami',  spr: () => BSPR.pit },
    firepit:   { role: 'trap',    name: 'Ohnivá jama',     spr: () => BSPR.firepit },
    // hradba, brána a pevnosť ako stavby hráča za orkov: s úrovňou menia vzhľad (OBSPR), hradby sa spájajú
    stake:     { role: 'wall',    name: 'Koly',            spr: () => BSPR.stakes, hp: 0.4, fixed: true }, // koly sa nevylepšujú (ako v hre)
    wall:      { role: 'wall',    name: 'Drevená hradba',  spr: o => OBSPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse: { role: 'wall',    name: 'Brána',           spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o), true), hp: 1.5, dy: 2, lvlArt: true },
    hall:      { role: 'keep',    name: 'Orkská pevnosť',  spr: o => OBSPR.hall[campLvl(o)], size: [3, 3], lvlArt: true },
  },
  human: { // všetky stavby, ktoré má hráč za ľudí
    // liahne vypúšťajú druhy z vĺn (unit), ktoré za orkov vyzerajú ako ľudské jednotky (label)
    barracks: { role: 'spawn', unit: ['goblin', 'orc', 'brute'], opts: { goblin: 'rytieri', orc: 'kopijníci', brute: 'paladini' }, name: 'Kasárne', spr: () => BSPR.barracks }, // ako v hre: rytieri alebo kopijníci (zbrojnicu ľudia nemajú)
    range:    { role: 'spawn', unit: 'garcher', label: 'lukostrelci', name: 'Strelnica', spr: () => BSPR.range },
    stables:  { role: 'spawn', unit: ['wolf', 'bear'], opts: { wolf: 'ľahká jazda', bear: 'ťažká jazda' }, name: 'Stajne', spr: () => BSPR.stables },
    falconry: { role: 'spawn', unit: 'bat', label: 'sokoly', name: 'Sokoliareň', spr: () => BSPR.falconry },
    tower:    { role: 'tower',   name: 'Strážna veža',    spr: o => BSPR.tower[campLvl(o)], lvlArt: true },
    mage:     { role: 'tower',   name: 'Ohnivá veža',       spr: o => BSPR.mage[campLvl(o)], lvlArt: true },
    pitch:    { role: 'tower',   name: 'Smolná veža',     spr: o => (BSPR.pitch || BSPR.tower)[campLvl(o)], lvlArt: true }, // smolná veža z PixelLabu (len ľudia, ako v hre)
    ballista: { role: 'bombard', name: 'Balista',         spr: o => BSPR.ballista[campLvl(o)], lvlArt: true },
    chapel:   { role: 'support', name: 'Kaplnka',         spr: () => BSPR.chapel }, // kaplnka hordu nelieči (len budova dediny)
    workshop: { role: 'support', name: 'Dielňa remeselníka', spr: () => BSPR.workshop }, // remeselníci s prachom zrušení – dielňa nikoho nevysiela
    mine:     { role: 'support', name: 'Zlatá baňa',      spr: () => BSPR.mine },
    pit:      { role: 'trap',    name: 'Jama s ostňami',  spr: () => BSPR.pit },
    firepit:  { role: 'trap',    name: 'Ohnivá jama',     spr: () => BSPR.firepit },
    wall:     { role: 'wall',    name: 'Hradby',          spr: o => BSPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse:{ role: 'wall',    name: 'Brána',           spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o)), hp: 1.5, dy: 2, lvlArt: true },
    hall:     { role: 'keep',    name: 'Radnica',         spr: o => BSPR.hall[campLvl(o)], size: [3, 3], lvlArt: true },
  },
  undead: { // stavby nemŕtvych (Popolavý ostrov): budovy hráča za nemŕtvych z PixelLabu (USPR); liahne vypúšťajú druhy z vĺn vo vzhľade nemŕtvych (UNDEAD_FOE_SPR v hre)
    barracks: { role: 'spawn', unit: ['orc', 'brute'], opts: { orc: 'prízrační rytieri', brute: 'čierni kopijníci' }, name: 'Čierne mauzóleum', spr: () => USPR.barracks || BSPR.barracks },
    range:    { role: 'spawn', unit: 'garcher', label: 'kostení lukostrelci', name: 'Kostená strelnica', spr: () => USPR.range || BSPR.range },
    stables:  { role: 'spawn', unit: 'wolf', label: 'kostení jazdci', name: 'Kostené stajne', spr: () => USPR.stables || BSPR.stables },
    falconry: { role: 'spawn', unit: 'bat', label: 'duchovia', name: 'Kolumbárium', spr: () => USPR.falconry || BSPR.falconry },
    chapel:   { role: 'spawn', unit: 'shaman', label: 'nekromanti', name: 'Krypta nekromanta', spr: () => USPR.chapel || BSPR.chapel },
    workshop: { role: 'support', name: 'Hrobárska dielňa', spr: () => USPR.workshop || BSPR.workshop }, // ako v hre opravuje
    tower:    { role: 'tower',   name: 'Strážna veža',    spr: o => (USPR.tower || BSPR.tower)[campLvl(o)], lvlArt: true },
    mage:     { role: 'tower',   name: 'Duchová veža',    spr: o => (USPR.pitch || BSPR.mage)[campLvl(o)], lvlArt: true },
    icetower: { role: 'tower',   name: 'Zvonica smrti',   spr: o => (USPR.mage || BSPR.mageIce)[Math.max(2, campLvl(o))], lvlArt: true }, // zvonica má kresbu od úrovne 3 (ako u hráča)
    ballista: { role: 'bombard', name: 'Kostnica',        spr: () => (USPR.ballista || BSPR.ballista)[0], fixed: true }, // jedna podoba, nevylepšuje sa (ako v hre)
    mine:     { role: 'support', name: 'Opustená štôlňa', spr: () => USPR.mine || BSPR.mine },
    pit:      { role: 'trap',    name: 'Jama s ostňami',  spr: () => BSPR.pit },
    firepit:  { role: 'trap',    name: 'Ohnivá jama',     spr: () => BSPR.firepit },
    wall:     { role: 'wall',    name: 'Hradby',          spr: o => USPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse:{ role: 'wall',    name: 'Brána',           spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o), 'undead'), hp: 1.5, dy: 2, lvlArt: true },
    hall:     { role: 'keep',    name: 'Citadela nemŕtvych', spr: o => (USPR.hall || BSPR.hall)[campLvl(o)], size: [3, 3], lvlArt: true },
  },
  desert: { // stavby púštnych (Piesočný ostrov): budovy hráča za púštnych z PixelLabu (DSPR); jednotky vo vzhľade DESERT_SPR v hre
    barracks: { role: 'spawn', unit: ['orc', 'goblin'], opts: { orc: 'púštni bojovníci', goblin: 'dvojčepeľníci' }, name: 'Púštne kasárne', spr: () => DSPR.barracks || BSPR.barracks },
    range: { role: 'spawn', unit: 'garcher', label: 'puškári', name: 'Púštna strelnica', spr: () => DSPR.range || BSPR.range },
    stables: { role: 'spawn', unit: 'wolf', label: 'jazdci s puškami', name: 'Púštne stajne', spr: () => DSPR.stables || BSPR.stables },
    falconry: { role: 'spawn', unit: 'brute', label: 'pavúky', name: 'Pavúčie hniezdo', spr: () => DSPR.falconry || BSPR.falconry },
    chapel: { role: 'spawn', unit: 'shaman', label: 'kňazi slnka', name: 'Svätyňa slnka', spr: () => DSPR.chapel || BSPR.chapel },
    workshop: { role: 'support', name: 'Dielňa staviteľa', spr: () => DSPR.workshop || BSPR.workshop },
    tower: { role: 'tower', name: 'Strážna veža', spr: o => (DSPR.tower || BSPR.tower)[campLvl(o)], lvlArt: true },
    pitch: { role: 'tower', name: 'Hadia veža', spr: o => (DSPR.pitch || BSPR.tower)[campLvl(o)], lvlArt: true },
    mage: { role: 'totem', name: 'Obelisk života', spr: o => (DSPR.mage || BSPR.mage)[campLvl(o)], lvlArt: true },
    ballista: { role: 'bombard', name: 'Zrkadlová veža', spr: () => (DSPR.ballista || BSPR.ballista)[0], fixed: true },
    mine: { role: 'support', name: 'Zlatá baňa', spr: () => DSPR.mine || BSPR.mine },
    pit: { role: 'trap', name: 'Jama s ostňami', spr: () => BSPR.pit },
    firepit: { role: 'trap', name: 'Ohnivá jama', spr: () => BSPR.firepit },
    wall: { role: 'wall', name: 'Hradby', spr: o => DSPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse: { role: 'wall', name: 'Brána', spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o), 'desert'), hp: 1.5, dy: 2, lvlArt: true },
    hall: { role: 'keep', name: 'Chrám slnka', spr: o => (DSPR.hall || BSPR.hall)[campLvl(o)], size: [3, 3], lvlArt: true },
  },
  elf: { // stavby elfov (Pralesný ostrov): budovy hráča za elfov z PixelLabu (ESPR); jednotky vo vzhľade ELF_FOE_SPR v hre
    barracks: { role: 'spawn', unit: ['goblin', 'orc'], opts: { goblin: 'listoví strážcovia', orc: 'glejvári' }, name: 'Elfské kasárne', spr: () => ESPR.barracks || BSPR.barracks },
    range: { role: 'spawn', unit: 'garcher', label: 'elfskí lukostrelci', name: 'Elfská strelnica', spr: () => ESPR.range || BSPR.range },
    stables: { role: 'spawn', unit: 'wolf', label: 'jazdci na jeleňoch', name: 'Jelenie stajne', spr: () => ESPR.stables || BSPR.stables },
    falconry: { role: 'spawn', unit: 'bat', label: 'roje svetlušiek', name: 'Hniezdo svetlušiek', spr: () => ESPR.falconry || BSPR.falconry },
    chapel: { role: 'spawn', unit: 'shaman', label: 'druidky', name: 'Kvetinová svätyňa', spr: () => ESPR.chapel || BSPR.chapel },
    workshop: { role: 'support', name: 'Dielňa drevíkov', spr: () => ESPR.workshop || BSPR.workshop },
    tower: { role: 'tower', name: 'Strážna veža', spr: o => (ESPR.tower || BSPR.tower)[campLvl(o)], lvlArt: true },
    pitch: { role: 'tower', name: 'Koreňová veža', spr: o => (ESPR.pitch || BSPR.tower)[campLvl(o)], lvlArt: true },
    mage: { role: 'tower', name: 'Svetlušková veža', spr: o => (ESPR.mage || BSPR.mage)[campLvl(o)], lvlArt: true },
    ballista: { role: 'totem', name: 'Veža jari', spr: () => (ESPR.ballista || BSPR.ballista)[0], fixed: true },
    mine: { role: 'support', name: 'Zlatá baňa', spr: () => ESPR.mine || BSPR.mine },
    pit: { role: 'trap', name: 'Jama s ostňami', spr: () => BSPR.pit },
    firepit: { role: 'trap', name: 'Ohnivá jama', spr: () => BSPR.firepit },
    wall: { role: 'wall', name: 'Hradby', spr: o => ESPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse: { role: 'wall', name: 'Brána', spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o), 'elf'), hp: 1.5, dy: 2, lvlArt: true },
    hall: { role: 'keep', name: 'Kráľovský strom', spr: o => (ESPR.hall || BSPR.hall)[campLvl(o)], size: [3, 3], lvlArt: true },
  },
  nordic: { // stavby trpaslíkov (Severná krajina): budovy hráča za trpaslíkov z PixelLabu (NSPR); jednotky vo vzhľade NORDIC_FOE_SPR v hre
    barracks: { role: 'spawn', unit: ['orc', 'goblin'], opts: { orc: 'štítonoši', goblin: 'berserkeri' }, name: 'Sieň štítonošov', spr: () => NSPR.barracks || BSPR.barracks },
    range: { role: 'spawn', unit: 'garcher', label: 'kušostrelci', name: 'Strelnica kuší', spr: () => NSPR.range || BSPR.range },
    stables: { role: 'spawn', unit: 'wolf', label: 'jazdci na baranoch', name: 'Stajne baranov', spr: () => NSPR.stables || BSPR.stables },
    falconry: { role: 'spawn', unit: 'bat', label: 'vrtuľníky', name: 'Dielňa vrtuľníkov', spr: () => NSPR.falconry || BSPR.falconry },
    chapel: { role: 'spawn', unit: 'shaman', label: 'kuchári', name: 'Kuchyňa', spr: () => NSPR.chapel || BSPR.chapel },
    workshop: { role: 'support', name: 'Kováčska vyhňa', spr: () => NSPR.workshop || BSPR.workshop },
    tower: { role: 'tower', name: 'Kušová veža', spr: o => (NSPR.tower || BSPR.tower)[campLvl(o)], lvlArt: true },
    pitch: { role: 'tower', name: 'Taviaca veža', spr: o => (NSPR.pitch || BSPR.tower)[campLvl(o)], lvlArt: true },
    mage: { role: 'tower', name: 'Runová veža', spr: o => (NSPR.mage || BSPR.mage)[campLvl(o)], lvlArt: true },
    ballista: { role: 'bombard', name: 'Veľké delo', spr: () => NSPR.ballistaIcon || BSPR.ballista[0], fixed: true }, // veža s delom otočeným k hráčovi
    mine: { role: 'support', name: 'Zlatá baňa', spr: () => NSPR.mine || BSPR.mine },
    pit: { role: 'trap', name: 'Jama s ostňami', spr: () => BSPR.pit },
    firepit: { role: 'trap', name: 'Ohnivá jama', spr: () => BSPR.firepit },
    wall: { role: 'wall', name: 'Hradby', spr: o => NSPR.wall[campLvl(o)][o.mask != null ? o.mask : 10], hp: 1.1, dy: 2, lvlArt: true },
    gatehouse: { role: 'wall', name: 'Brána', spr: o => gateSprite(o.mask != null ? o.mask : 10, campLvl(o), 'nordic'), hp: 1.5, dy: 2, lvlArt: true },
    hall: { role: 'keep', name: 'Sieň trpaslíkov', spr: o => (NSPR.hall || BSPR.hall)[campLvl(o)], size: [3, 3], lvlArt: true },
  },
};
const campSize = pc => pc.size || [1, 1];
// trebuchet tábora orkov: kresba z PixelLabu ako u hráča (otočený k hráčovi), pri výstrele (fired 0.8 → 0) protiváha padne a rameno vymrští
function campTreb(o) {
  const F = typeof OBSPR !== 'undefined' && OBSPR.trebFrames;
  if (!F) return BSPR.orcTrebuchet[o.fired > 0 ? 1 : 0]; // stará kresba, keby kresba z PixelLabu chýbala
  if (!(o.fired > 0)) return F[0];
  const e = 0.8 - o.fired;
  return F[e < 0.1 ? 1 : e < 0.2 ? 2 : o.fired > 0.3 ? 3 : o.fired > 0.15 ? 2 : 1];
}
// druhy jednotiek, ktoré liaheň vypúšťa: q.u = zvolený v editore (opts), inak všetky druhy budovy
const campUnits = (pc, q) => q && q.u && pc.opts && pc.opts[q.u] ? [q.u] : [].concat(pc.unit || []);
const campUnitLabel = (pc, q) => pc.opts ? campUnits(pc, q).map(u => pc.opts[u]).join(', ') : pc.label;
// rasa územia misie (hra ju nastaví; editor hradov nie): na území inej rasy je srdcom tábora jej hrad
// (Piesočný ostrov púštny palác, Popolavý ostrov citadela nemŕtvych)
let campLand = () => null;
const LAND_HALL = { nordic: () => [typeof NSPR !== 'undefined' && NSPR.hall, 'Sieň trpaslíkov'], elf: () => [typeof ESPR !== 'undefined' && ESPR.hall, 'Kráľovský strom'], desert: () => [typeof DSPR !== 'undefined' && DSPR.hall, 'Chrám slnka'], undead: () => [typeof USPR !== 'undefined' && USPR.hall, 'Citadela nemŕtvych'] };
const campLandHall = () => { const f = LAND_HALL[campLand()], d = f && f(); return d && d[0] ? { lv: d[0], name: d[1], race: campLand() } : null; };
for (const r of ['orc', 'human']) { const h = CAMP_PIECES[r].hall, spr = h.spr, name = h.name; Object.assign(h, { spr: (o, t) => { const L = campLandHall(); return L ? L.lv[campLvl(o)] : spr(o, t); } }); Object.defineProperty(h, 'name', { get: () => { const L = campLandHall(); return L ? L.name : name; } }); }
// úroveň stavby hradu (1–5, v uložení q.l): ako budovy hráča – viac zdravia a sily; lvlArt = mení aj vzhľad, ostatné majú číslo
const CAMP_MAX_LVL = 5;
const campLvl = o => Math.max(1, Math.min(CAMP_MAX_LVL, (o && o.lvl) || 1)) - 1; // index 0–4 (fixed stavby majú vždy úroveň 1)
const campHpMul = lvl => 1 + 0.35 * ((lvl || 1) - 1);  // zdravie +35 % za úroveň (ako budovy hráča)
const campPowMul = lvl => 1 + 0.4 * ((lvl || 1) - 1);  // sila striel a balvanov +40 % za úroveň
const CAMP_EXTRA = 0.45; // misie s táborom majú bojisko o 45 % vyššie ako obrazovka (miesto na tábor aj na stavanie)
// obdĺžniky pod stavbami hradu (aj kus nad políčkom, kam siaha obrázok) – tam scéna nekreslí stromy ani skaly
function campClearRects(list, G) {
  const out = [];
  for (const q of list || []) {
    if (q.k === 'paving') { out.push([G.gx0 + q.c * G.T - 2, G.gy0 + q.r * G.T - 2, G.gx0 + (q.c + 1) * G.T + 2, G.gy0 + (q.r + 1) * G.T + 2]); continue; }
    const pc = CAMP_PIECES.orc[q.k] || CAMP_PIECES.human[q.k], [w, h] = pc ? campSize(pc) : [1, 1];
    out.push([G.gx0 + q.c * G.T - 3, G.gy0 + (q.r + h) * G.T - 38, G.gx0 + (q.c + w) * G.T + 3, G.gy0 + (q.r + h) * G.T + 3]);
  }
  return out;
}
// hradby a brány sa spájajú ako v hre: so susednými hradbami, bránami a vežami (na radnicu či pevnosť len z boku);
// (obe rasy majú hradbu wall a bránu gatehouse)
const CAMP_JOIN = { wall: 1, gatehouse: 1, tower: 1, mage: 1, icetower: 1, pitch: 1, ballista: 1, hall: 1 };
const CAMP_WALLS = { wall: 1, gatehouse: 1 }; // tieto potrebujú masku spojení
// list = stavby hradu ({k|kind, c, r}); vráti masku spojení 1 hore, 2 vpravo, 4 dole, 8 vľavo
const campKindOf = o => o.k || o.kind;
const campAt = (list, c, r) => list.find(o => { if (o.k === 'paving') return false; const pc = CAMP_PIECES.human[campKindOf(o)] || CAMP_PIECES.orc[campKindOf(o)], [w, h] = pc ? campSize(pc) : [1, 1]; return c >= o.c && c < o.c + w && r >= o.r && r < o.r + h; });
function campWallMask(list, q) {
  const j = (c, r, vert) => { const o = campAt(list, c, r); return !!o && !!CAMP_JOIN[campKindOf(o)] && !(vert && campKindOf(o) === 'hall'); };
  return (j(q.c, q.r - 1, true) ? 1 : 0) | (j(q.c + 1, q.r) ? 2 : 0) | (j(q.c, q.r + 1, true) ? 4 : 0) | (j(q.c - 1, q.r) ? 8 : 0);
}
// dlažba hradu ({k: 'paving', c, r} v zozname stavieb): leží na zemi aj pod stavbami, vzhľad podľa rasy; parts = stojace stavby
const CAMP_PAVE = { human: 'Kamenná dlažba', orc: 'Drevené dosky', undead: 'Popraskané platne', desert: 'Pieskovcová dlažba', elf: 'Machová dlažba', nordic: 'Kamenná dlažba' };
const campPaving = list => (list || []).filter(q => q.k === 'paving');
function drawCampPaving(ctx, race, paves, parts, gx0, gy0) {
  if (!paves.length) return;
  const T = 16, set = new Set(paves.map(q => q.c + ',' + q.r)), pv = (c, r) => set.has(c + ',' + r), hall = parts.find(o => campKindOf(o) === 'hall'), mid = hall ? hall.c + 1 : 5;
  const kind = (c, r) => { const o = campAt(parts, c, r), k = o && campKindOf(o); return !o ? null : CAMP_WALLS[k] ? 'wall' : CAMP_JOIN[k] && k !== 'hall' ? 'join' : 'other'; };
  const arm = (c, r) => { const o = campAt(parts, c, r); return !!o && !!CAMP_JOIN[campKindOf(o)]; };
  for (const q of paves) { const x = gx0 + q.c * T, y = gy0 + q.r * T; drawPaveTile(ctx, paveTile(race, x, y), x, y, q.c, q.r, mid, kind, pv, arm); }
}
// napojenie hradby na susednú vežu či radnicu vľavo/vpravo (2 vpravo, 8 vľavo): tam sa hradba dokreslí prúžkom
// až do susedného políčka, inak by medzi hradbou a užšou vežou ostala medzera (ako pri hradbách hráča v hre)
function campWallBld(list, q) {
  const j = (c, r) => { const o = campAt(list, c, r); return !!o && !!CAMP_JOIN[campKindOf(o)] && !CAMP_WALLS[campKindOf(o)]; };
  return (j(q.c + 1, q.r) ? 2 : 0) | (j(q.c - 1, q.r) ? 8 : 0);
}
// o = stavba hradby {lvl, mask}, left = ľavý okraj jej políčka, bottom = spodok políčka, wallPc = hradba rasy (CAMP_PIECES[rasa].wall)
function campWallSlices(ctx, o, bld, left, bottom, wallPc) {
  if (!bld) return;
  const flat = wallPc.spr({ lvl: o.lvl, fired: 0, mask: (o.mask || 0) | 10 }), y = bottom - flat.h + (wallPc.dy || 0);
  const fr = flat.c.width / flat.w; // 2 pri jemnej kresbe
  if (bld & 2) ctx.drawImage(flat.c, 6 * fr, 0, 4 * fr, flat.c.height, left + 16, y, 4, flat.h);
  if (bld & 8) ctx.drawImage(flat.c, 6 * fr, 0, 4 * fr, flat.c.height, left - 4, y, 4, flat.h);
}
// brána = úsek hradby so strážnicou nad ním (ako v hre), pre každé napojenie raz zložená
const GATE_SPR = {};
function gateSprite(m, l, orc) { // orc: true = orkovia, 'undead' = nemŕtvi, 'desert' = púštni, 'elf' = elfovia, 'nordic' = trpaslíci, inak ľudia
  l = l || 0;
  const RS = { undead: USPR, desert: DSPR, elf: ESPR, nordic: NSPR }[orc], und = RS && RS.gateArt && RS; // stavby rasy s vlastnou bránou z PixelLabu
  const key = m + ',' + l + (und ? orc : orc ? 'o' : '');
  const ga = und ? und.gateArt[l] : orc ? OBSPR.gateArt && OBSPR.gateArt[orcWallArtIdx(l)] : BSPR.gateArt && BSPR.gateArt[l]; // brána z PixelLabu (ľudia G1–G5, orkovia OG1–OG3, nemŕtvi UG1–UG5) – ako u hráča
  const WS = (und ? und : orc ? OBSPR : BSPR).wall; // úsek hradby pod bránou v rase tábora
  if (ga && !(m & 5) && ga.w <= 16) return ga; // vodorovná hradba: celá brána namiesto úseku
  if (ga && !(m & 5) && !GATE_SPR[key]) { // vysoká brána (širšia ako políčko): za ňou úsek hradby, aby medzi hradbou a bránou nesvietila tráva
    const ws = WS[l][m], k = ga.c.width / ga.w, H = Math.ceil(Math.max(ws.h, ga.h));
    const comp = src => { const c = document.createElement('canvas'); c.width = ga.c.width; c.height = H * k;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(ws.c, (ga.w - ws.w) / 2 * k, (H - ws.h) * k, ws.w * k, ws.h * k);
      x.drawImage(src, 0, (H - ga.h) * k); return c; };
    const s = spriteFromCanvas(comp(ga.c)); s.w = ga.w; s.h = H; if (k > 1) s.hd = true;
    if (ga.frames) { s.frames = ga.frames.map(comp); s.fps = ga.fps; } // zástavy na bráne vejú aj v tábore
    GATE_SPR[key] = s;
  }
  if (ga && !GATE_SPR[key]) { // zvislá hradba: úsek hradby a na ňom celá brána v rovnakej výške ako na vodorovnej (ako v hre); brána zboku, ak je
    const gv = ga.v || ga, ws = WS[l][m], k = gv.c.width / gv.w, W = Math.max(16, gv.w), H = Math.ceil(Math.max(ws.h, gv.h));
    const comp = src => { const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(ws.c, (W - ws.w) / 2 * k, (H - ws.h) * k, ws.w * k, ws.h * k);
      x.drawImage(src, (W - gv.w) / 2 * k, (H - gv.h) * k, gv.w * k, gv.h * k); return c; };
    const s = spriteFromCanvas(comp(gv.c)); s.w = W; s.h = H; if (k > 1) s.hd = true;
    if (gv.frames) { s.frames = gv.frames.map(comp); s.fps = gv.fps; }
    GATE_SPR[key] = s;
  }
  if (!GATE_SPR[key]) {
    const S = orc && !und ? OBSPR : BSPR; // brána ľudí alebo orkov (nemŕtvi majú vždy bránu z PixelLabu)
    const c = document.createElement('canvas'); c.width = 16; c.height = 33;
    const ws = (und ? und : S).wall[l][m], x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(ws.c, 0, 33 - ws.h, ws.w, ws.h); x.drawImage(S.gatehouse[l].c, 0, 0); // hradba spodkom dole (jemná palisáda je vyššia)
    GATE_SPR[key] = spriteFromCanvas(c);
  }
  return GATE_SPR[key];
}
