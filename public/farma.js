/* Stancija – igra imanja (farme): katalog i pravila.
 * Isti kod koristi server (sve radnje i vrijeme provjerava samo server) i preglednik (za prikaz: cijene, vremena, razine).
 *
 * Stanje imanja (spremljeno na serveru kao dokument farma:<uid>):
 *  { v, c (novčići), xp, lv, cap (mjesta u spremištu), capLv,
 *    plots: [{} | { c: usjev, t: kad je posađen, w: uid susjeda koji je zalio }],
 *    trees: [null | { k, t: zadnja berba / sadnja }],
 *    pens:  [null | { k, t: kad je nahranjena (0 = gladna) ili zadnje skupljanje za košnicu }],
 *    bld:   { <zgrada>: { q: [{ r: recept, e: kad je gotovo }] } },
 *    inv:   { <stvar>: broj },
 *    ord:   [{ id, need: { stvar: n }, c, xp } | { id, wait: kad stiže nova }],
 *    help:  { d, m: { <uid vlasnika>: koliko puta je danas zalio } },   (pomoć koju sam dao)
 *    gift:  { d, to: [uid], rcv: n },   box: [{ f: ime, it, n }],   (darovi)
 *    log:   [{ t, n: ime, a: 'w'|'g', k }],   st: { h, o, s }   (statistika: berbe, narudžbe, zarada od prodaje)
 *    land:  stranica kupljene zemlje (kvadrat land × land),
 *    pos:   { p: [[x, y]] (uz plots), t: [[x, y]] (uz trees), a: [[x, y]] (uz pens), b: { zgrada: [x, y] }, d: [[ukras, x, y]], h: [x, y] (kuća) }
 *  }
 * Karta: polje, stablo, životinja i ukras zauzimaju 1 × 1, zgrade i kuća 2 × 2.
 */
(function (root) {
  'use strict';
  const NAME = 'Stancija';
  const MIN = 60e3, H = 3600e3;
  // sigurnost: ključ iz preglednika (npr. "constructor", "__proto__") smije biti samo vlastito svojstvo, ne nešto naslijeđeno od Object
  const own = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

  // ---------- stvari u spremištu (p = prodajna cijena) ----------
  const ITEMS = {
    psenica: { n: 'Pšenica', e: '🌾', p: 3 },
    mrkva: { n: 'Mrkva', e: '🥕', p: 7 },
    blitva: { n: 'Blitva', e: '🥬', p: 9 },
    krumpir: { n: 'Krumpir', e: '🥔', p: 12 },
    rajcica: { n: 'Rajčica', e: '🍅', p: 13 },
    kukuruz: { n: 'Kukuruz', e: '🌽', p: 16 },
    paprika: { n: 'Paprika', e: '🫑', p: 21 },
    jagoda: { n: 'Jagode', e: '🍓', p: 19 },
    rastika: { n: 'Broskva', e: '🥦', p: 22 }, // v2.37 (prijedlog #45): raštika, od v2.51.4 se zove Broskva (ključ ostaje rastika jer je spremljen u imanjima)
    buca: { n: 'Buča', e: '🎃', p: 62 },
    lubenica: { n: 'Lubenica', e: '🍉', p: 100 },
    grozde: { n: 'Grožđe', e: '🍇', p: 12 },
    masline: { n: 'Masline', e: '🫒', p: 14 },
    limun: { n: 'Limun', e: '🍋', p: 17 },
    narance: { n: 'Naranče', e: '🍊', p: 20 },
    jaje: { n: 'Jaja', e: '🥚', p: 7 },
    mlijeko: { n: 'Mlijeko', e: '🥛', p: 15 },
    vuna: { n: 'Vuna', e: '🧶', p: 40 },
    med: { n: 'Med', e: '🍯', p: 30 },
    brasno: { n: 'Brašno', e: '🥣', p: 13 },
    kruh: { n: 'Kruh', e: '🍞', p: 52 },
    fritule: { n: 'Fritule', e: '🍩', p: 78 },
    marmelada: { n: 'Pekmez', e: '🫙', p: 105 },
    sir: { n: 'Sir', e: '🧀', p: 72 },
    vino: { n: 'Vino', e: '🍷', p: 105 },
    ulje: { n: 'Maslinovo ulje', e: '🫗', p: 120 },
    dzemper: { n: 'Vuneni džemper', e: '🧥', p: 135 },
    // v2.26: sadržaj za više razine (13–30)
    suncokret: { n: 'Suncokret', e: '🌻', p: 65 },
    patlidzan: { n: 'Patlidžan', e: '🍆', p: 75 },
    dinja: { n: 'Dinja', e: '🍈', p: 150 },
    cesnjak: { n: 'Češnjak', e: '🧄', p: 38 },
    ruzmarin: { n: 'Ružmarin', e: '🌿', p: 40 },
    feferoni: { n: 'Feferoni', e: '🌶️', p: 82 },
    breskve: { n: 'Breskve', e: '🍑', p: 26 },
    tresnje: { n: 'Trešnje', e: '🍒', p: 24 },
    jabuke: { n: 'Jabuke', e: '🍎', p: 22 },
    kruske: { n: 'Kruške', e: '🍐', p: 30 },
    perje: { n: 'Perje', e: '🪶', p: 32 },
    tartufi: { n: 'Tartufi', e: '🍄', p: 120 },
    jastuk: { n: 'Pernati jastuk', e: '🛏️', p: 280 },
    sulje: { n: 'Suncokretovo ulje', e: '🧴', p: 430 },
    torta: { n: 'Torta', e: '🎂', p: 225 },
    manestra: { n: 'Maneštra', e: '🍲', p: 360 },
    fuzi: { n: 'Fuži s tartufima', e: '🍝', p: 270 },
    sladoled: { n: 'Sladoled', e: '🍨', p: 245 },
    maraskino: { n: 'Maraskino', e: '🍶', p: 290 },
    strudla: { n: 'Štrudla od jabuka', e: '🥧', p: 205 },
    medica: { n: 'Medica', e: '🥃', p: 210 },
    ajvar: { n: 'Ajvar', e: '🥫', p: 510 },
    sapun: { n: 'Sapun od ružmarina', e: '🧼', p: 400 },
    svijeca: { n: 'Svijeća od voska', e: '🕯️', p: 220 },
    // v2.52: razine 31–40 i otok Brijun
    artisoka: { n: 'Artičoka', e: '🪴', p: 90 },
    sparoga: { n: 'Šparoge', e: '🎋', p: 118 },
    borovnica: { n: 'Borovnice', e: '🫐', p: 62 },
    safran: { n: 'Šafran', e: '🌸', p: 230 },
    batat: { n: 'Batat', e: '🍠', p: 110 },
    smokve: { n: 'Smokve', e: '🟣', p: 42 },
    bademi: { n: 'Bademi', e: '🥜', p: 50 },
    kesteni: { n: 'Kesteni', e: '🌰', p: 52 },
    mmlijeko: { n: 'Magareće mlijeko', e: '🍼', p: 130 },
    maslac: { n: 'Maslac', e: '🧈', p: 170 },
    artpita: { n: 'Pita od artičoka', e: '🥙', p: 630 },
    smokvenjak: { n: 'Smokvenjak', e: '🍬', p: 420 },
    sparpasta: { n: 'Pljukanci sa šparogama', e: '🥘', p: 680 },
    cokolada: { n: 'Čokolada s bademima', e: '🍫', p: 760 },
    parfem: { n: 'Parfem', e: '💐', p: 720 },
    krema: { n: 'Krema za lice', e: '🧖', p: 560 },
    kolac: { n: 'Kolač od borovnica', e: '🍰', p: 600 },
    haljina: { n: 'Svilena haljina', e: '👗', p: 820 },
    rizoto: { n: 'Rižoto sa šafranom', e: '🍛', p: 1250 },
    pire: { n: 'Kesten pire', e: '🍮', p: 950 },
    odijelo: { n: 'Svečano odijelo', e: '🤵', p: 1350 },
    gulas: { n: 'Gulaš s batatom', e: '🍜', p: 1080 },
    // građa i roba koju dovoze brodovi (ključ m_): ne kradu je susjedi, ne traži se u narudžbama
    m_mramor: { n: 'Mramor', e: '⚪', p: 150 },
    m_svila: { n: 'Svila', e: '🧣', p: 180 },
    m_kamen: { n: 'Kamen', e: '🪨', p: 45 },
    m_zacini: { n: 'Začini', e: '🧂', p: 200 },
    // ribe s pecanja (v2.25): prodaju se u spremištu, ne traže se u narudžbama
    r_srdela: { n: 'Srdela', e: '🐟', p: 9, r: 0 }, r_rak: { n: 'Rak', e: '🦀', p: 11, r: 0 }, r_skoljka: { n: 'Dagnje', e: '🐚', p: 8, r: 0 },
    r_orada: { n: 'Orada', e: '🐠', p: 28, r: 1 }, r_lignja: { n: 'Lignja', e: '🦑', p: 32, r: 1 },
    r_hobotnica: { n: 'Hobotnica', e: '🐙', p: 66, r: 2 }, r_skamp: { n: 'Škamp', e: '🦐', p: 60, r: 2 },
    r_jastog: { n: 'Jastog', e: '🦞', p: 145, r: 3 }, r_skarpina: { n: 'Škarpina', e: '🐡', p: 135, r: 3 },
    r_pas: { n: 'Morski pas', e: '🦈', p: 330, r: 4 }, r_kit: { n: 'Kit', e: '🐋', p: 400, r: 4 },
  };

  // ribu s pecanja i građu s brodova susjedi ne kradu, a ne može ni u seoske zalihe
  const noSteal = it => it.startsWith('r_') || it.startsWith('m_');

  // ---------- usjevi na poljima: lv = od koje razine, c = cijena sjemena, m = minute rasta, y = koliko se ubere ----------
  // v2.22: povrće raste otprilike trećinu brže (prijedlog #36)
  const CROPS = {
    psenica: { lv: 1, c: 4, m: 2, y: 2, xp: 1 },
    mrkva: { lv: 1, c: 8, m: 3, y: 2, xp: 2 },
    blitva: { lv: 2, c: 11, m: 7, y: 2, xp: 2 },
    krumpir: { lv: 3, c: 15, m: 13, y: 2, xp: 3 },
    rajcica: { lv: 4, c: 22, m: 20, y: 3, xp: 4 },
    kukuruz: { lv: 5, c: 28, m: 30, y: 3, xp: 5 },
    paprika: { lv: 6, c: 38, m: 40, y: 3, xp: 6 },
    jagoda: { lv: 7, c: 45, m: 60, y: 4, xp: 7 },
    rastika: { lv: 8, c: 50, m: 90, y: 4, xp: 8 },
    buca: { lv: 9, c: 70, m: 120, y: 2, xp: 10 },
    lubenica: { lv: 11, c: 100, m: 240, y: 2, xp: 14 },
    suncokret: { lv: 13, c: 110, m: 180, y: 3, xp: 15 },
    patlidzan: { lv: 15, c: 130, m: 200, y: 3, xp: 17 },
    dinja: { lv: 18, c: 160, m: 300, y: 2, xp: 22 },
    cesnjak: { lv: 21, c: 90, m: 120, y: 4, xp: 14 },
    ruzmarin: { lv: 24, c: 70, m: 150, y: 4, xp: 16 },
    feferoni: { lv: 27, c: 150, m: 160, y: 3, xp: 18 },
    artisoka: { lv: 31, c: 170, m: 240, y: 3, xp: 24 },
    sparoga: { lv: 33, c: 200, m: 300, y: 3, xp: 30 },
    borovnica: { lv: 35, c: 180, m: 265, y: 5, xp: 28 },
    safran: { lv: 37, c: 250, m: 420, y: 2, xp: 40 },
    batat: { lv: 39, c: 220, m: 230, y: 3, xp: 27 },
  };
  // v2.38 (Ivan, igrači se bune): sjeme oko 40 % jeftinije, da se sadnja opet isplati i uz tržnicu
  for (const k in CROPS) CROPS[k].c = Math.max(2, Math.round(CROPS[k].c * 0.6));
  // ---------- voćnjak: stabla daju plod svakih h sati (i ne propadaju) ----------
  // v2.24: stabla daju plod dvaput češće (prijedlog #40)
  const TREES = {
    loza: { n: 'Vinova loza', e: '🍇', lv: 4, c: 150, h: 1, it: 'grozde', y: 3, xp: 4 },
    maslina: { n: 'Maslina', e: '🫒', lv: 6, c: 300, h: 2, it: 'masline', y: 4, xp: 6 },
    limun: { n: 'Limun', e: '🍋', lv: 8, c: 400, h: 1.5, it: 'limun', y: 3, xp: 6 },
    naranca: { n: 'Naranča', e: '🍊', lv: 12, c: 550, h: 2.5, it: 'narance', y: 4, xp: 7 },
    breskva: { n: 'Breskva', e: '🍑', lv: 14, c: 700, h: 3, it: 'breskve', y: 4, xp: 8 },
    tresnja: { n: 'Trešnja', e: '🍒', lv: 17, c: 850, h: 3, it: 'tresnje', y: 4, xp: 9 },
    jabuka: { n: 'Jabuka', e: '🍎', lv: 20, c: 1000, h: 3, it: 'jabuke', y: 5, xp: 10 },
    kruska: { n: 'Kruška', e: '🍐', lv: 23, c: 1200, h: 3.5, it: 'kruske', y: 5, xp: 11 },
    smokva: { n: 'Smokva', e: '🟣', lv: 32, c: 4000, h: 4, it: 'smokve', y: 5, xp: 14 },
    badem: { n: 'Badem', e: '🥜', lv: 34, c: 7000, h: 4, it: 'bademi', y: 5, xp: 15 },
    kesten: { n: 'Kesten', e: '🌰', lv: 38, c: 12000, h: 4.5, it: 'kesteni', y: 6, xp: 17 },
  };
  // ---------- štala: životinja pojede hranu (f), pa nakon m minuta da proizvod (it × y); košnica ne treba hranu ----------
  const ANIMALS = {
    kokos: { n: 'Kokoš', e: '🐔', lv: 2, c: 60, f: { psenica: 2 }, m: 20, it: 'jaje', y: 2, xp: 2 },
    koza: { n: 'Koza', e: '🐐', lv: 5, c: 250, f: { mrkva: 2 }, m: 60, it: 'mlijeko', y: 2, xp: 4 },
    kosnica: { n: 'Košnica', e: '🐝', lv: 6, c: 350, f: null, m: 180, it: 'med', y: 2, xp: 5 },
    ovca: { n: 'Ovca', e: '🐑', lv: 7, c: 400, f: { kukuruz: 2 }, m: 120, it: 'vuna', y: 1, xp: 6 },
    krava: { n: 'Krava', e: '🐄', lv: 10, c: 700, f: { kukuruz: 3 }, m: 150, it: 'mlijeko', y: 5, xp: 8 },
    patka: { n: 'Patka', e: '🦆', lv: 13, c: 900, f: { psenica: 3 }, m: 90, it: 'perje', y: 2, xp: 8 },
    svinja: { n: 'Istarska svinja', e: '🐖', lv: 16, c: 1500, f: { krumpir: 3 }, m: 180, it: 'tartufi', y: 1, xp: 12 }, // nanjuši tartufe
    magarac: { n: 'Magarac', e: '🐴', lv: 31, c: 5000, f: { mrkva: 4 }, m: 200, it: 'mmlijeko', y: 2, xp: 18 },
    boskarin: { n: 'Boškarin', e: '🐂', lv: 36, c: 12000, f: { kukuruz: 5 }, m: 240, it: 'maslac', y: 2, xp: 24 },
  };
  // ---------- radionice: svaka ima recepte; posao ide u red (najviše QMAX naloga) ----------
  const BUILDINGS = {
    mlin: { n: 'Mlin', e: '🌬️', lv: 3, c: 200 },
    pekara: { n: 'Krušna peć', e: '🔥', lv: 5, c: 500 },
    sirana: { n: 'Sirana', e: '🧀', lv: 6, c: 700 },
    konoba: { n: 'Konoba', e: '🛢️', lv: 7, c: 900 },
    uljara: { n: 'Uljara', e: '🫗', lv: 9, c: 1200 },
    tkalja: { n: 'Tkalački stan', e: '🧵', lv: 10, c: 1400 },
    slasticarna: { n: 'Slastičarna', e: '🧁', lv: 14, c: 2200 },
    kuzina: { n: 'Kužina', e: '🍳', lv: 16, c: 3000 },
    pecara: { n: 'Pecara', e: '⚗️', lv: 19, c: 4000 },
    sapunara: { n: 'Sapunara', e: '🧼', lv: 25, c: 6000 },
    cokoladarnica: { n: 'Čokoladarnica', e: '🍫', lv: 32, c: 25000 },
    parfumerija: { n: 'Parfumerija', e: '💐', lv: 34, c: 40000 },
    krojacnica: { n: 'Krojačnica', e: '👗', lv: 36, c: 60000 },
  };
  const RECIPES = {
    brasno: { b: 'mlin', lv: 3, in: { psenica: 3 }, m: 10, y: 1, xp: 3 },
    kruh: { b: 'pekara', lv: 5, in: { brasno: 2, jaje: 1 }, m: 30, y: 1, xp: 5 },
    marmelada: { b: 'pekara', lv: 7, in: { jagoda: 4 }, m: 40, y: 1, xp: 6 },
    fritule: { b: 'pekara', lv: 8, in: { brasno: 1, jaje: 2, limun: 1 }, m: 45, y: 1, xp: 8 },
    sir: { b: 'sirana', lv: 6, in: { mlijeko: 3 }, m: 60, y: 1, xp: 6 },
    vino: { b: 'konoba', lv: 7, in: { grozde: 5 }, m: 180, y: 1, xp: 10 },
    ulje: { b: 'uljara', lv: 9, in: { masline: 5 }, m: 180, y: 1, xp: 12 },
    dzemper: { b: 'tkalja', lv: 10, in: { vuna: 2 }, m: 120, y: 1, xp: 10 },
    jastuk: { b: 'tkalja', lv: 14, in: { perje: 4, vuna: 1 }, m: 150, y: 1, xp: 14 },
    sulje: { b: 'uljara', lv: 14, in: { suncokret: 4 }, m: 180, y: 1, xp: 18 },
    torta: { b: 'slasticarna', lv: 14, in: { brasno: 2, jaje: 3, mlijeko: 2, jagoda: 3 }, m: 120, y: 1, xp: 14 },
    manestra: { b: 'kuzina', lv: 16, in: { krumpir: 3, kukuruz: 2, patlidzan: 2 }, m: 150, y: 1, xp: 18 },
    fuzi: { b: 'kuzina', lv: 17, in: { brasno: 2, jaje: 2, tartufi: 1 }, m: 120, y: 1, xp: 16 },
    sladoled: { b: 'slasticarna', lv: 18, in: { mlijeko: 3, tresnje: 3, med: 1 }, m: 90, y: 1, xp: 14 },
    maraskino: { b: 'pecara', lv: 19, in: { tresnje: 6, med: 1 }, m: 240, y: 1, xp: 18 },
    strudla: { b: 'pekara', lv: 21, in: { brasno: 2, jabuke: 4, jaje: 1 }, m: 90, y: 1, xp: 14 },
    medica: { b: 'pecara', lv: 21, in: { med: 3, grozde: 3 }, m: 180, y: 1, xp: 15 },
    ajvar: { b: 'kuzina', lv: 22, in: { paprika: 4, patlidzan: 2, cesnjak: 2 }, m: 240, y: 1, xp: 24 },
    sapun: { b: 'sapunara', lv: 25, in: { ulje: 1, ruzmarin: 3 }, m: 180, y: 1, xp: 24 },
    svijeca: { b: 'sapunara', lv: 27, in: { med: 3, ruzmarin: 1 }, m: 120, y: 1, xp: 16 },
    // v2.52 (m najviše 240, da se ostalim receptima ne promijeni trajanje)
    artpita: { b: 'pekara', lv: 31, in: { artisoka: 3, brasno: 2, sir: 1 }, m: 180, y: 1, xp: 30 },
    smokvenjak: { b: 'cokoladarnica', lv: 32, in: { smokve: 5, med: 1 }, m: 160, y: 1, xp: 24 },
    sparpasta: { b: 'kuzina', lv: 33, in: { sparoga: 3, brasno: 2, jaje: 2 }, m: 180, y: 1, xp: 32 },
    cokolada: { b: 'cokoladarnica', lv: 34, in: { bademi: 4, mlijeko: 3, m_zacini: 1 }, m: 200, y: 1, xp: 36 },
    parfem: { b: 'parfumerija', lv: 34, in: { ruzmarin: 6, limun: 3, mmlijeko: 1 }, m: 220, y: 1, xp: 34 },
    krema: { b: 'parfumerija', lv: 35, in: { mmlijeko: 2, med: 2 }, m: 160, y: 1, xp: 28 },
    kolac: { b: 'slasticarna', lv: 35, in: { borovnica: 5, brasno: 2, jaje: 2 }, m: 160, y: 1, xp: 30 },
    haljina: { b: 'krojacnica', lv: 36, in: { m_svila: 2, vuna: 2 }, m: 220, y: 1, xp: 38 },
    rizoto: { b: 'kuzina', lv: 37, in: { safran: 2, maslac: 1, vino: 1 }, m: 240, y: 1, xp: 55 },
    pire: { b: 'slasticarna', lv: 38, in: { kesteni: 6, mlijeko: 3, m_zacini: 1 }, m: 200, y: 1, xp: 42 },
    odijelo: { b: 'krojacnica', lv: 38, in: { m_svila: 3, dzemper: 1, perje: 3 }, m: 240, y: 1, xp: 60 },
    gulas: { b: 'kuzina', lv: 39, in: { batat: 4, paprika: 3, tartufi: 1 }, m: 220, y: 1, xp: 48 },
  };
  // v2.25.3 (Ivan): usjevi rastu ~40 % brže, radionice rade dvostruko brže
  for (const k in CROPS) CROPS[k].m = Math.max(1, Math.round(CROPS[k].m * 0.6));
  for (const k in RECIPES) RECIPES[k].m = Math.max(5, Math.round(RECIPES[k].m * 0.5));
  // v2.32 (prijedlog #41, Ivan): prerada je trajala predugo → sve radionice još dvostruko brže (sirovine ostaju iste)
  // Ivan: najduža prerada najviše 30 min (ostale razmjerno kraće, najmanje 2 min)
  { const mx = Math.max(...Object.values(RECIPES).map(r => r.m)), RECIPE_MAX = 30; for (const k in RECIPES) RECIPES[k].m = Math.max(2, Math.round(RECIPES[k].m * RECIPE_MAX / mx)); }
  // v2.25.4: i životinje i stabla daju ~40 % brže
  for (const k in ANIMALS) ANIMALS[k].m = Math.max(5, Math.round(ANIMALS[k].m * 0.6));
  for (const k in TREES) TREES[k].h = Math.round(TREES[k].h * 0.6 * 4) / 4; // i stabla ~40 % brže (na četvrt sata)
  // v2.32.1 (Ivan): usjevi, stabla i životinje još ~30 % brže (radionice ne)
  for (const k in CROPS) CROPS[k].m = Math.max(1, Math.round(CROPS[k].m * 0.7));
  for (const k in ANIMALS) ANIMALS[k].m = Math.max(5, Math.round(ANIMALS[k].m * 0.7));
  for (const k in TREES) TREES[k].h = Math.max(0.25, Math.round(TREES[k].h * 0.7 * 4) / 4);
  // ---------- ukrasi (samo za ljepotu) ----------
  // v2.24: ukrasi su puno jeftiniji (prijedlog #40)
  const DECOS = {
    staza: { n: 'Kamena staza', e: '🪨', lv: 1, c: 5 },
    cvijece: { n: 'Cvjetna gredica', e: '🌼', lv: 1, c: 6 },
    suhozid: { n: 'Suhozid', e: '🧱', lv: 2, c: 4 },
    lavanda: { n: 'Lavanda', e: '💜', lv: 3, c: 12 },
    cempres: { n: 'Čempres', e: '🌲', lv: 3, c: 16 },
    klupa: { n: 'Kamena klupa', e: '🪑', lv: 4, c: 24 },
    amfora: { n: 'Amfora', e: '🏺', lv: 5, c: 32 },
    fenjer: { n: 'Fenjer', e: '🏮', lv: 6, c: 36 },
    bunar: { n: 'Bunar', e: '⛲', lv: 8, c: 100 },
    palma: { n: 'Palma', e: '🌴', lv: 10, c: 120 },
    suncobran: { n: 'Suncobran', e: '⛱️', lv: 13, c: 150 },
    traktor: { n: 'Traktor', e: '🚜', lv: 15, c: 450 },
    kazun: { n: 'Kažun', e: '🛖', lv: 17, c: 600 },
    kapelica: { n: 'Kapelica', e: '⛪', lv: 20, c: 1200 },
    fontana: { n: 'Fontana', e: '⛲', lv: 31, c: 8000 },
    kip: { n: 'Rimski kip', e: '🗿', lv: 32, c: 12000 },
    svjetionik: { n: 'Svjetionik', e: '🗼', lv: 35, c: 35000 },
    vrtuljak: { n: 'Vrtuljak', e: '🎠', lv: 36, c: 45000 },
    kolo: { n: 'Veliko kolo', e: '🎡', lv: 39, c: 80000 },
    zlatni: { n: 'Zlatni pehar', e: '🏆', lv: 40, c: 150000 },
    // v2.34: kuće za stanovnike sela (st = koliko ljudi stane)
    kucica: { n: 'Kamena kućica', e: '🏠', lv: 9, c: 350, st: 4 },
    kucab: { n: 'Kuća s balkonom', e: '🏡', lv: 13, c: 900, st: 8 },
    palaca: { n: 'Palača', e: '🏛️', lv: 18, c: 2500, st: 16 },
    hotel: { n: 'Hotel', e: '🏨', lv: 34, c: 30000, st: 30 },
    // zaštita od nepodopština susjeda (g = koju nepodopštinu tjera)
    strasilo: { n: 'Strašilo', e: '🎩', lv: 5, c: 120, g: 'vrane' },
    pas: { n: 'Pas čuvar', e: '🐕', lv: 6, c: 300, g: 'vepar' },
    gromobran: { n: 'Gromobran', e: '⚡', lv: 8, c: 400, g: 'oluja' },
    mreza: { n: 'Mreža protiv tuče', e: '🥅', lv: 4, c: 200, g: 'tuca' }, // v2.30: tuča (vrijeme, ne susjed)
    guska: { n: 'Guska čuvarica', e: '🪿', lv: 8, c: 260, g: 'lisica' }, // v2.35
    gnijezdo: { n: 'Kućica za ptice', e: '🐦‍⬛', lv: 11, c: 380, g: 'skakavci' },
    macka: { n: 'Mačka', e: '🐈', lv: 13, c: 420, g: 'stakori' },
    ograda: { n: 'Žičana ograda', e: '🚧', lv: 10, c: 340, g: 'nutrije' }, // v2.37
  };
  // ---------- v2.34 (Ivan): selo – stanovnici, napredak i politika ----------
  // Stanovnici dolaze kad imanje napreduje (napredak) i kad imaju gdje stanovati (kuće). Plaćaju porez u općinsku blagajnu,
  // jedu iz seoskih zaliha (hranu donosi igrač) i biraju u vijeću jedan zakon koji vrijedi za cijelo imanje.
  const SELO = { lv: 9, base: 4, pay: 1.2, bank: 12, eat: 0.5, sMax: 48, grow: 0.06, cd: 12 * H };
  const RANKS = [
    { n: 'Zaselak', e: '🏚️', p: 0 }, { n: 'Selo', e: '🏘️', p: 15 }, { n: 'Mjesto', e: '⛪', p: 40 },
    { n: 'Gradić', e: '🏰', p: 80 }, { n: 'Grad', e: '🏙️', p: 150 },
  ]; // svaki stupanj: narudžbe plaćaju 4 % više
  const TAX = { nizak: { n: 'Nizak', k: 0.6, h: 10 }, srednji: { n: 'Srednji', k: 1, h: 0 }, visok: { n: 'Visok', k: 1.5, h: -15 } };
  const LAWS = {
    festa: { n: 'Fešta', e: '🎉', h: 15, r: 0, tax: 0.75, txt: 'stanovnici su puno sretniji, ali porez je 25 % manji' },
    rad: { n: 'Radna akcija', e: '🛠️', h: -5, r: 0, txt: 'stanovnici pomažu: radionice rade 15 % brže' },
    sajam: { n: 'Sajam', e: '🛒', h: 0, r: 1, txt: 'narudžbe plaćaju 15 % više' },
    priroda: { n: 'Čuvanje prirode', e: '🌿', h: 5, r: 1, txt: 'divljač dolazi češće, a mamci se obnavljaju brže' },
    straza: { n: 'Seoska straža', e: '🛡️', h: -5, r: 2, txt: 'straža otjera još 20 % nepodopština susjeda' },
  };
  const selOf = f => f.sel || { n: 0, t: 0, b: 0, s: 0, x: 'srednji', z: null, zt: 0 };
  const law = (f, k) => !!(f.sel && f.sel.z === k);
  const housing = f => SELO.base + (arHas(f, 3) ? 30 : 0) + f.pos.d.reduce((a, d) => a + (onNovi(d[1], d[2]) ? 0 : (DECOS[d[0]] || {}).st || 0), 0); // kuće preseljene u Novigrad broje se u gradu
  /** napredak imanja: što je više toga izgrađeno i nadograđeno, to više ljudi želi doći */
  function prosperity(f) {
    const beauty = Math.min(60, f.pos.d.filter(d => DECOS[d[0]] && !DECOS[d[0]].st && !DECOS[d[0]].g).length);
    let p = f.lv * 3 + f.plots.length + 2 * f.trees.length + 2 * f.pens.length + beauty + 20 * (f.hl || 0);
    for (const k in f.bld) p += 8 * bLv(f.bld[k]);
    p += 5 * ((f.skl || 0) + (f.zid || 0) + (f.bun || 0) + (f.luk || 0));
    if (f.i2) p += 10 + f.i2;
    if (f.vb) p += 6 * f.vb.l;
    return p;
  }
  const popWant = f => Math.min(housing(f), Math.floor(prosperity(f) / 2));
  const rankOf = n => { let r = 0; RANKS.forEach((R, i) => { if (n >= R.p) r = i; }); return r; };
  /** zadovoljstvo 0–100 i od čega je */
  function happy(f) {
    const S = selOf(f), beauty = Math.min(20, Math.floor(f.pos.d.filter(d => DECOS[d[0]] && !DECOS[d[0]].st && !DECOS[d[0]].g).length / 3));
    const parts = { osnova: 50, ljepota: beauty, porez: TAX[S.x].h, zakon: S.z ? LAWS[S.z].h : 0, hrana: S.n < 1 ? 0 : S.s > 0 ? 15 : -20, guzva: S.n > housing(f) ? -10 : 0 };
    const v = Math.max(0, Math.min(100, Object.values(parts).reduce((a, b) => a + b, 0)));
    return { v, parts };
  }
  const taxRate = f => { const S = selOf(f); return SELO.pay * TAX[S.x].k * (S.z ? LAWS[S.z].tax || 1 : 1) * (arHas(f, 8) ? 1.2 : 1); };
  /** selo živi i kad igrač nije tu: korak po sat (najviše 7 dana unatrag) */
  function selTick(f, now) {
    if (f.lv < SELO.lv) return;
    const S = f.sel || (f.sel = { n: 0, t: now, b: 0, s: 0, x: 'srednji', z: null, zt: 0 });
    if (!S.t || now - S.t > 7 * 24 * H) S.t = now - Math.min(Math.max(0, now - (S.t || now)), 7 * 24 * H);
    while (now - S.t >= 60e3) {
      const dt = Math.min(H, now - S.t) / H; // u satima
      const h = happy(f).v, want = popWant(f);
      // porez u blagajnu (najviše SELO.bank sati), sretniji plaćaju malo više
      S.b = Math.min(Math.round(SELO.bank * S.n * taxRate(f) * 1.2), S.b + S.n * taxRate(f) * (0.7 + h / 200) * dt);
      // jedu iz zaliha
      S.s = Math.max(0, S.s - S.n * SELO.eat * dt);
      // dolaze ili odlaze
      if (h >= 50 && S.n < want) S.n = Math.min(want, S.n + Math.max(0.5, S.n * SELO.grow) * dt * (h / 60));
      else if (h < 35 || S.n > want + 0.5) S.n = Math.max(h < 35 ? 0 : want, S.n - Math.max(0.5, S.n * 0.04) * dt);
      S.t += dt * H;
    }
  }
  /** koliko još hrane stane u seoske zalihe (u "obrocima"; 1 obrok = 1 🪙 vrijednosti) */
  const supplyMax = f => Math.max(200, Math.ceil(selOf(f).n * SELO.eat * SELO.sMax));
  const orderBonus = f => 1 + 0.04 * rankOf(selOf(f).n) + (law(f, 'sajam') ? 0.15 : 0) + (arHas(f, 1) ? 0.05 : 0) + (arHas(f, 6) ? 0.05 : 0) + (arHas(f, 10) ? 0.1 : 0) + (artFull(f, 'novci') ? 0.04 : 0);
  // ---------- nepodopštine: napad na susjedovo imanje za novčiće ----------
  // kill = koliko usjeva uništi; bld = pokvari radionicu (treba je popraviti); zaštita (ukras g) ih otjera s GUARD šansom
  // v2.35 (Ivan: "preslabo, ništa se ne događa"): puno jače, i napadač dobije plijen (u darove 🎁)
  // kill = polja, bld = radionice, run = životinje koje pobjegnu, steal = koliko ukrade iz spremišta, eat = dio spremišta koji pojedu, all = svi usjevi koji rastu (najviše)
  const RAIDS = {
    vrane: { n: 'Jato vrana', e: '🐦', lv: 5, c: 60, kill: 5, loot: 0.5, txt: 'pozoba usjeve, a pola uroda donese tebi' },
    vepar: { n: 'Divlji vepar', e: '🐗', lv: 7, c: 150, kill: 9, run: 2, txt: 'prerije polja i rastjera životinje' },
    lisica: { n: 'Lisica', e: '🦊', lv: 8, c: 200, steal: 8, txt: 'ukrade iz spremišta i donese tebi' },
    oluja: { n: 'Oluja', e: '⛈️', lv: 9, c: 250, bld: 2, kill: 3, txt: 'pokvari radionice i polja' },
    skakavci: { n: 'Skakavci', e: '🦗', lv: 11, c: 350, all: 14, txt: 'pojedu sve što raste' },
    stakori: { n: 'Štakori', e: '🐀', lv: 13, c: 400, eat: 0.15, max: 30, txt: 'pojedu dio spremišta' },
    nutrije: { n: 'Nutrije', e: '🦫', lv: 10, c: 300, kill: 7, ripe: 1, txt: 'izađu iz potoka i pojedu usjeve, najprije zrele' }, // v2.37 (prijedlog #45)
  };
  // ---------- divljač: lov dok usjevi rastu ----------
  // r = prirodna rijetkost vrste (koliko se često javlja i najniža razina koju može imati)
  const WILD = {
    zec: { n: 'Zec', e: '🐇', r: 0 }, jez: { n: 'Jež', e: '🦔', r: 0 }, zaba: { n: 'Žaba', e: '🐸', r: 0 }, leptir: { n: 'Leptir', e: '🦋', r: 0 }, vjeverica: { n: 'Vjeverica', e: '🐿️', r: 0 },
    lisica: { n: 'Lisica', e: '🦊', r: 1 }, kornjaca: { n: 'Kornjača', e: '🐢', r: 1 }, jazavac: { n: 'Jazavac', e: '🦡', r: 1 }, sova: { n: 'Sova', e: '🦉', r: 1 },
    jelen: { n: 'Jelen', e: '🦌', r: 2 }, orao: { n: 'Suri orao', e: '🦅', r: 2 }, dupin: { n: 'Dupin', e: '🐬', r: 2 },
    vuk: { n: 'Vuk', e: '🐺', r: 3 }, medvjed: { n: 'Medvjed', e: '🐻', r: 3 },
  };
  // v2.25: razine (od obične do legendarne) za svaku pojavu divljači i za ribe.
  // w = koliko često se razina izvuče, p = osnovna šansa hvatanja, c = novčići za divljač, xp; sp/zone = težina mini-igre
  const RARITY = [
    { n: 'obična', w: 55, p: 0.75, c: 12, xp: 3, sw: 10 },
    { n: 'neobična', w: 25, p: 0.55, c: 30, xp: 6, sw: 5 },
    { n: 'rijetka', w: 12, p: 0.4, c: 70, xp: 12, sw: 2 },
    { n: 'epska', w: 6, p: 0.28, c: 150, xp: 22, sw: 0.6 },
    { n: 'legendarna', w: 2, p: 0.18, c: 350, xp: 40, sw: 0.2 },
  ];
  const HUNT = { lv: 2, tries: 3, stay: 6 * MIN, gapMin: 4 * MIN, gapMax: 12 * MIN, q: [0, 0.15, 0.3] };
  const pickW = (arr, wf, rnd) => { const tot = arr.reduce((a, k) => a + wf(k), 0); let x = rnd() * tot; for (const k of arr) { x -= wf(k); if (x <= 0) return k; } return arr[arr.length - 1]; };
  // razina pojave: izvuče se po težinama, ali nikad ispod prirodne rijetkosti vrste (kiša malo pomaže rijetkima)
  function rollTier(min, rnd, rain) {
    const ts = [0, 1, 2, 3, 4], l = pickW(ts, i => RARITY[i].w * (rain && i >= 2 ? 1.5 : 1), rnd);
    return Math.max(min, l);
  }
  const wildTier = w => w.l != null ? w.l : WILD[w.k].r;
  // nova divlja životinja na slobodnom mjestu imanja (zove tick)
  function wildTick(f, now, rnd) {
    if (f.lv < HUNT.lv) return;
    if (f.wild && now >= f.wild.u) { f.wild = null; f.wn = now + (HUNT.gapMin + rnd() * (HUNT.gapMax - HUNT.gapMin)) * (f.sel && f.sel.z === 'priroda' ? 0.7 : 1); }
    if (f.wild || (f.wn && now < f.wn)) return;
    const k = pickW(Object.keys(WILD), kk => RARITY[WILD[kk].r].sw, rnd), l = rollTier(WILD[k].r, rnd, weatherAt(now).k === 'kisa');
    for (let i = 0; i < 40; i++) {
      const Ls = lands(f), [lx, ly, ln] = Ls[Math.floor(rnd() * Ls.length) % Ls.length], tx = lx + Math.floor(rnd() * ln), ty = ly + Math.floor(rnd() * ln);
      if (fits(f, tx, ty, 1, 1)) { f.wild = { k, l, x: tx, y: ty, t: now, u: now + HUNT.stay, n: 0 }; return; }
    }
    f.wn = now + HUNT.gapMin;
  }
  /** divljač: novčići za vrstu i razinu (rjeđa vrsta malo više) */
  const wildCoins = (k, l) => Math.round(RARITY[l].c * (1 + 0.2 * WILD[k].r));
  // ---------- 🎣 pecanje (v2.25): mamci se sami obnavljaju, riba ide u spremište ----------
  const FISH = Object.keys(ITEMS).filter(k => k.startsWith('r_'));
  const FISHING = { lv: 3, max: 8, regen: 10 * MIN, stay: 2 * MIN };
  /** koliko mamaca ima sada (i kad stiže sljedeći) */
  // v2.33: lučica daje više mamaca i brže ih obnavlja
  const baitMax = f => FISHING.max + LUKA[f.luk || 0].b, baitRegen = f => Math.round(FISHING.regen * LUKA[f.luk || 0].r * (f.sel && f.sel.z === 'priroda' ? 0.8 : 1));
  function baitOf(f, now) {
    const M = baitMax(f), R = baitRegen(f), b = f.bait || { n: M, t: now };
    if (b.n >= M) return { n: M, max: M, next: 0 };
    const add = Math.floor((now - b.t) / R), n = Math.min(M, b.n + add);
    return { n, max: M, next: n >= M ? 0 : b.t + (add + 1) * R };
  }
  function baitUse(f, now) {
    const M = baitMax(f), R = baitRegen(f), b = f.bait || { n: M, t: now };
    if (b.n >= M) { f.bait = { n: M - 1, t: now }; return; }
    const add = Math.floor((now - b.t) / R), n = Math.min(M, b.n + add);
    f.bait = n >= M ? { n: M - 1, t: now } : { n: n - 1, t: b.t + add * R };
  }
  const RAID = { minLv: 5, perDay: 4, hitDay: 3, shield: 2 * 60 * 60 * 1000, guard: 0.6 }; // v2.35: više nepodopština (prije 3 / 2 / 3 h)
  // v2.31 (Ivan): zaštita nije zauvijek: radi u GUARD dijelu slučajeva, a kad nešto otjera, odmara se (f.gcd = { ukras: do kad })
  const GUARD_REST = { strasilo: 8 * H, pas: 8 * H, gromobran: 12 * H, mreza: 24 * H, guska: 8 * H, gnijezdo: 10 * H, macka: 8 * H, ograda: 10 * H };
  const guardReady = (f, g, now) => !(f.gcd && f.gcd[g] > now);
  const guardRest = (f, g, now) => { (f.gcd || (f.gcd = {}))[g] = now + (GUARD_REST[g] || 8 * H); };
  const repairCost = k => Math.round(BUILDINGS[k].c * 0.2);
  const DECO_MAX = 400; // prijedlog #52: bilo 120; granica ostaje da crtanje na mobitelu i zapis imanja ne narastu previše
  const LAND = { start: 12, step: 2, max: 24 };
  const landCost = n => Math.round(250 * Math.pow(1.55, (n - LAND.start) / LAND.step)); // v2.24 jeftinije (prije 400 · 1.8^n)
  const landLv = n => 2 + 3 * ((n - LAND.start) / LAND.step); // za sljedeće proširenje treba razina
  // v2.33 (prijedlog #43): drugi otok, Školjić, istočno od imanja (preko mosta). f.i2 = stranica kupljene zemlje na njemu (0 = nije kupljen)
  const ISLE = { x: LAND.max + 4, y: 4, max: 16, start: 8, step: 2, lv: 14, c: 6000 };
  const isleCost = n => !n ? ISLE.c : Math.round(1800 * Math.pow(1.5, (n - ISLE.start) / ISLE.step));
  const isleLv = n => !n ? ISLE.lv : ISLE.lv + 2 * ((n - ISLE.start) / ISLE.step + 1); // 16, 18, 20, 22
  // v2.52 (Ivan): treći otok, Brijun, južno od imanja, od razine 31. f.i3 = stranica kupljene zemlje na njemu
  const BRIJUN = { x: 4, y: LAND.max + 4, max: 16, start: 10, step: 2, lv: 31, c: 60000 };
  const brijunCost = n => !n ? BRIJUN.c : [90000, 130000, 180000][(n - BRIJUN.start) / BRIJUN.step];
  const brijunLv = n => !n ? BRIJUN.lv : BRIJUN.lv + 2 * ((n - BRIJUN.start) / BRIJUN.step + 1); // 33, 35, 37
  const ARENA_AT = [BRIJUN.x + 4, BRIJUN.y + 1], PORT_AT = [BRIJUN.x, BRIJUN.y + 6]; // Arena 4 × 4 i luka 2 × 2 imaju stalno mjesto
  // v2.61 (prijedlog #53): četvrti otok, Novigrad, jugoistočno. Na njemu se gradi grad (vidi GRAD). f.i4 = stranica kupljene zemlje
  const NOVI = { x: LAND.max + 4, y: LAND.max + 4, max: 16, start: 10, step: 2, lv: 25, c: 25000 };
  const noviCost = n => !n ? NOVI.c : [35000, 55000, 80000][(n - NOVI.start) / NOVI.step];
  const noviLv = n => !n ? NOVI.lv : [27, 29, 32][(n - NOVI.start) / NOVI.step];
  const onNovi = (x, y, w, h) => x >= NOVI.x && y >= NOVI.y && x + (w || 1) <= NOVI.x + NOVI.max && y + (h || 1) <= NOVI.y + NOVI.max;
  const onBrijun = (x, y) => x >= BRIJUN.x && y >= BRIJUN.y && x < BRIJUN.x + BRIJUN.max && y < BRIJUN.y + BRIJUN.max;
  // ---------- 🏛️ Arena (v2.52): 10 faza obnove, po jedna za svaku razinu 31–40 ----------
  // Za fazu se skupljaju novčići (c) i roba (need), može i dio po dio; kad je sve tu, gradi se h sati. b = trajni bonus.
  // Stanje: f.ar = { l (gotovih faza), c, g: { stvar: predano }, e (kad je faza u gradnji gotova, 0 = ne gradi se), ev (priredba), cd }
  const ARENA = [null,
    { n: 'Temelji', c: 40000, h: 1, need: { m_mramor: 6, kruh: 25, vino: 15 }, b: 'narudžbe plaćaju 5 % više' },
    { n: 'Prvi lukovi', c: 60000, h: 2, need: { m_mramor: 10, ulje: 20, sir: 30 }, b: 'sreća +2 %' },
    { n: 'Zapadni zid', c: 80000, h: 3, need: { m_mramor: 14, manestra: 15, artpita: 10 }, b: '30 mjesta za stanovnike i koncerti u Areni' },
    { n: 'Istočni zid', c: 105000, h: 4, need: { m_mramor: 18, m_svila: 6, fuzi: 25, smokvenjak: 15 }, b: 'svaki brod prima 5 komada više' },
    { n: 'Drugi red lukova', c: 130000, h: 6, need: { m_mramor: 22, m_svila: 8, torta: 25, sparpasta: 15 }, b: 'radionice rade 5 % brže' },
    { n: 'Kamene klupe', c: 160000, h: 8, need: { m_mramor: 26, m_zacini: 8, ajvar: 20, jastuk: 20 }, b: 'narudžbe još 5 % više i gladijatorske igre' },
    { n: 'Četiri kule', c: 190000, h: 10, need: { m_mramor: 30, m_zacini: 10, cokolada: 15, sapun: 20 }, b: 'sreća još +3 %' },
    { n: 'Podzemni hodnici', c: 225000, h: 12, need: { m_mramor: 34, m_svila: 12, svijeca: 30, maraskino: 25 }, b: 'porez +20 %' },
    { n: 'Zastave i platno', c: 260000, h: 16, need: { m_mramor: 25, m_svila: 25, m_zacini: 15, haljina: 10 }, b: 'brodovi plove 15 % brže' },
    { n: 'Svečano otvorenje', c: 300000, h: 24, need: { m_mramor: 40, m_svila: 20, m_zacini: 20, rizoto: 15, pire: 15, vino: 50 }, b: 'narudžbe još 10 % više i filmski festival' },
  ];
  const arLv = l => 30 + l; // razina igrača za fazu l
  const arHas = (f, l) => !!(f.ar && f.ar.l >= l);
  const arLuck = f => (arHas(f, 2) ? 0.02 : 0) + (arHas(f, 7) ? 0.03 : 0) + (artFull(f, 'mozaik') ? 0.03 : 0);
  /** faza koja je na redu (ili null kad je Arena gotova) */
  const arNext = f => f.ar && f.ar.l < ARENA.length - 1 ? ARENA[f.ar.l + 1] : null;
  // priredbe: al = od koje faze, h = trajanje, c = zarada, pop = dodatno po stanovniku, v = novčići gostu, vx = iskustvo gostu, xp = domaćinu
  const EVENTS = {
    koncert: { n: 'Koncert', e: '🎻', al: 3, h: 3, need: { fritule: 10, vino: 6 }, c: 4000, pop: 8, v: 300, vx: 30, xp: 150 },
    igre: { n: 'Gladijatorske igre', e: '⚔️', al: 6, h: 5, need: { kruh: 15, manestra: 8 }, c: 9000, pop: 15, v: 600, vx: 60, xp: 300 },
    festival: { n: 'Filmski festival', e: '🎬', al: 10, h: 8, need: { cokolada: 6, torta: 10, haljina: 2 }, c: 22000, pop: 30, v: 1200, vx: 120, xp: 700 },
  };
  const EVENT = { cd: 12 * H, guests: 10, guest: 0.05, perDay: 3, minLv: 5 }; // pauza nakon priredbe, najviše gostiju, +5 % po gostu, gost najviše 3 priredbe na dan
  const evPay = f => { const ev = f.ar && f.ar.ev, E = ev && EVENTS[ev.k]; return E ? Math.round((E.c + E.pop * Math.floor(selOf(f).n)) * (1 + EVENT.guest * (ev.v || []).length)) : 0; };
  // ---------- ⛵ trgovački brodovi (v2.52) ----------
  // Brod natovariš proizvodima iz radionica; vrati se s novčićima (vrijednost × k) i građom (jedan komad na svakih "per" vrijednosti).
  // Stanje: f.br = { v: [null (u luci) | { to, t, e, c, m: { stvar: n }, x (događaj na putu) }] }
  const PORTS = {
    trst: { n: 'Trst', e: '🏙️', lv: 31, h: 2, k: 1.1, m: { m_mramor: { per: 1500, max: 4 } } },
    venecija: { n: 'Venecija', e: '🛶', lv: 32, h: 5, k: 1.2, m: { m_svila: { per: 1800, max: 5 }, m_mramor: { per: 2200, max: 4 } } },
    dubrovnik: { n: 'Dubrovnik', e: '🏰', lv: 34, h: 9, k: 1.3, m: { m_zacini: { per: 1800, max: 5 }, m_mramor: { per: 1600, max: 6 } } },
  };
  const BROD = { hold: 20, min: 1000, ask: 1.4, askN: 3, askT: 12 * H, buy: [{ lv: 31, c: 0 }, { lv: 33, c: 45000 }, { lv: 36, c: 90000 }] };
  const brodHold = f => BROD.hold + (arHas(f, 4) ? 5 : 0) + (artFull(f, 'keramika') ? 5 : 0);
  const brodMs = (f, to) => Math.round(PORTS[to].h * H * (arHas(f, 9) ? 0.85 : 1));
  /** što se u luci sada posebno traži (plaća 40 % više); mijenja se svakih 12 h i isto je za sve igrače */
  function portAsk(to, now) {
    const pool = Object.keys(RECIPES).filter(k => RECIPES[k].lv <= 31 && ITEMS[k].p >= 50), b = Math.floor(now / BROD.askT), s = Object.keys(PORTS).indexOf(to), out = [];
    for (let i = 0; out.length < BROD.askN && i < 40; i++) { const k = pool[Math.floor(hash(b * 7919 + s * 131 + i * 17 + 5) * pool.length)]; if (!out.includes(k)) out.push(k); }
    return out;
  }
  /** što brod donese za teret: { n (komada), v (vrijednost), c (novčići), m: { građa: n } } */
  function brodDeal(to, cargo, now) {
    const P = PORTS[to], ask = portAsk(to, now); let n = 0, v = 0;
    for (const it in cargo) { n += cargo[it]; v += cargo[it] * ITEMS[it].p * (ask.includes(it) ? BROD.ask : 1); }
    const m = {}; for (const it in P.m) { const q = Math.min(P.m[it].max, Math.floor(v / P.m[it].per)); if (q > 0) m[it] = q; }
    return { n, v: Math.round(v), c: Math.round(v * P.k), m };
  }
  /** teret iz preglednika: samo proizvodi radionica, cijeli brojevi */
  function brodCargo(x) {
    const out = {};
    if (!x || typeof x !== 'object') return out;
    for (const it of Object.keys(x).slice(0, 40)) { const n = Math.floor(+x[it]); if (RECIPES[it] && n > 0) out[it] = Math.min(100, n); }
    return out;
  }
  const brodReady = (f, now) => f.br ? f.br.v.filter(b => b && now >= b.e).length : 0;
  function arTick(f, now) {
    const A = f.ar;
    if (!A || !A.e || now < A.e) return;
    A.l++;
    (f.upd || (f.upd = [])).push({ k: 'r', l: A.l, t: A.e }); if (f.upd.length > 5) f.upd.shift();
    A.e = 0;
  }
  // ---------- 🦓 v2.53 (Ivan): safari park na Brijunu ----------
  // a = ulaznice po životinji na sat, c = nastamba s prvom životinjom, f = hrana po životinji za FEED sati, h = sati do mladunčeta
  const SAFARI = {
    paun: { n: 'Paun', e: '🦚', lv: 31, c: 20000, a: 20, f: { kukuruz: 3 }, h: 6 },
    ljama: { n: 'Ljama', e: '🦙', lv: 32, c: 30000, a: 26, f: { rastika: 3 }, h: 8 },
    zebra: { n: 'Zebra', e: '🦓', lv: 33, c: 45000, a: 34, f: { psenica: 10, mrkva: 5 }, h: 10 },
    deva: { n: 'Deva', e: '🐪', lv: 35, c: 70000, a: 44, f: { suncokret: 2 }, h: 12 },
    zirafa: { n: 'Žirafa', e: '🦒', lv: 37, c: 100000, a: 58, f: { blitva: 6, borovnica: 1 }, h: 16 },
    slon: { n: 'Slon', e: '🐘', lv: 39, c: 150000, a: 80, f: { lubenica: 1, kukuruz: 5 }, h: 24 },
  };
  // boje mladunaca: w = izgled za obične roditelje, k = koliko više posjetitelja privlači, s = cijena pri prodaji, r = nagrada za prvi put u albumu
  const BOJE = [{ n: 'obična', w: 70, k: 1, s: 1, r: 10 }, { n: 'šarena', w: 20, k: 1.5, s: 2.5, r: 40 }, { n: 'bijela', w: 8, k: 2.5, s: 6, r: 120 }, { n: 'zlatna', w: 2, k: 5, s: 15, r: 400 }];
  const SF = { max: 6, feed: 12, sell: 30, alb: 0.01, pop: 600, popMax: 0.5, par: 0.25 };
  // Stanje: f.sf = { t (dokad su ulaznice obračunate), c (blagajna), al: { vrsta: bitovi boja }, z: { vrsta: { p: [x, y], v: [boje], g (sita do), b: { e, v } } } }
  const sfAlbum = f => Object.values((f.sf && f.sf.al) || {}).reduce((a, m) => a + BOJE.filter((_, i) => m >> i & 1).length, 0);
  const sfMul = f => (1 + SF.alb * sfAlbum(f) + (artFull(f, 'dino') ? 0.2 : 0)) * (1 + Math.min(SF.popMax, selOf(f).n / SF.pop));
  const sfRate = (f, k) => { const Z = f.sf && f.sf.z[k]; return Z ? SAFARI[k].a * Z.v.reduce((a, v) => a + BOJE[v].k, 0) * sfMul(f) : 0; }; // ulaznice na sat dok je nastamba sita
  const sfBuy = (k, n) => Math.round(SAFARI[k].c * 0.15 * n); // sljedeća životinja, kad ih je već n
  const sfFood = (k, n) => { const o = {}; for (const it in SAFARI[k].f) o[it] = SAFARI[k].f[it] * n; return o; };
  const sfSell = (k, v) => Math.round(SAFARI[k].a * SF.sell * BOJE[v].s);
  /** boja mladunčeta: što su ljepša dva najbolja roditelja, to je veća šansa za rijetku boju */
  function sfOdds(vs) {
    const s = vs.slice().sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
    const w = BOJE.map((B, i) => i ? B.w * (1 + SF.par * s) : B.w), t = w.reduce((a, b) => a + b, 0);
    return w.map(x => x / t);
  }
  /** ulaznice u blagajni u ovom trenutku */
  const sfCash = (f, now) => f.sf ? Object.keys(f.sf.z).reduce((a, k) => a + sfRate(f, k) * Math.max(0, Math.min(now, f.sf.z[k].g || 0) - f.sf.t) / H, f.sf.c) : 0;
  const sfReady = (f, now) => f.sf ? Object.values(f.sf.z).filter(Z => Z.b && now >= Z.b.e).length : 0;
  /** obračun ulaznica (samo dok su životinje site) i okot mladunaca; boja se bira tek kad se mladunče okoti */
  function sfTick(f, now, rnd) {
    const S = f.sf; if (!S) return;
    for (const k in S.z) {
      const Z = S.z[k], to = Math.min(now, Z.g || 0);
      if (to > S.t) S.c += sfRate(f, k) * (to - S.t) / H;
      if (Z.b && Z.b.v == null && now >= Z.b.e) { const o = sfOdds(Z.v); let x = (rnd || Math.random)(), v = 0; while (v < 3 && x >= o[v]) x -= o[v++]; Z.b.v = v; }
    }
    S.t = Math.max(S.t, now);
  }
  /** upiši boju u album; vraća nagradu ako je nova */
  function sfNew(f, k, v) { const m = f.sf.al[k] || 0; if (m >> v & 1) return 0; f.sf.al[k] = m | 1 << v; const c = SAFARI[k].a * BOJE[v].r; f.c += c; return c; }
  // ---------- ⛏️ v2.54 (Ivan): kamenolom, iskopine i muzej na Brijunu ----------
  const BRG = { // gradilišta 3 × 3, po jedno od svakog; w = oznaka na karti
    kam: { n: 'Kamenolom', e: '⛏️', w: 'q', lv: 32, c: 40000, need: {} },
    isk: { n: 'Iskopine', e: '🏺', w: 'j', lv: 33, c: 50000, need: {} },
    muz: { n: 'Muzej', e: '🖼️', w: 'm', lv: 34, c: 80000, need: { m_kamen: 20 } },
  };
  const brgOf = w => Object.keys(BRG).find(k => BRG[k].w === w);
  // Kamenolom: f.kam = { p, l, j: { k, e, y, m } }; smjena traži hranu za radnike i donosi kamen (viša razina više, a duga smjena i mramor)
  const SMJENE = { kratka: { n: 'Kratka smjena', h: 2, need: { kruh: 3 }, y: 4, m: 0 }, dnevna: { n: 'Dnevna smjena', h: 6, need: { kruh: 5, sir: 2 }, y: 10, m: 0 }, duga: { n: 'Duga smjena', h: 12, need: { manestra: 1, vino: 3 }, y: 18, m: 1 } };
  const KAM = { max: 5, up: 0.25 };
  const kamUp = l => l < KAM.max ? { c: 30000 * l, need: { m_kamen: 15 * l } } : null;
  const kamY = (f, k) => { const S = SMJENE[k], l = f.kam.l; return { y: Math.round(S.y * (1 + KAM.up * (l - 1))), m: S.m ? 1 + Math.floor((l - 1) / 2) : 0 }; };
  // Predmeti: w = učestalost u zbirci, v = cijena duplikata, a = zarada muzeja na sat; množi se s k zbirke. s = koliko polja zauzima pod zemljom
  const ZB = {
    novci: { n: 'Rimski novac', e: '🪙', lv: 33, k: 1, s: [[0, 0]], b: 'narudžbe plaćaju 4 % više' },
    keramika: { n: 'Keramika', e: '🏺', lv: 33, k: 1.3, s: [[0, 0], [0, 1]], b: 'svaki brod prima 5 komada više' },
    mozaik: { n: 'Mozaici', e: '🔷', lv: 35, k: 1.8, s: [[0, 0], [1, 0], [0, 1], [1, 1]], b: 'sreća +3 %' },
    dino: { n: 'Dinosauri', e: '🦖', lv: 37, k: 2.2, s: [[0, 0], [1, 0], [2, 0]], b: 'ulaznice safari parka 20 % više' },
  };
  const ZW = [40, 28, 18, 10, 4], ZV = [150, 300, 700, 1800, 6000], ZA = [8, 12, 20, 35, 80];
  const ART = {};
  [['novci', [['Brončani as', '🟤'], ['Mjedeni sestercij', '🟠'], ['Srebrni denar', '⚪'], ['Zlatni aureus', '🟡'], ['Carski medaljon', '🏅']]],
    ['keramika', [['Zdjelica', '🥣'], ['Uljanica', '🪔'], ['Vrč za ulje', '🍶'], ['Vinska amfora', '🏺'], ['Careva urna', '⚱️']]],
    ['mozaik', [['Mozaik s valovima', '🌀'], ['Mozaik s ribom', '🐟'], ['Mozaik s dupinom', '🐬'], ['Mozaik s paunom', '🦚'], ['Mozaik boga Sunca', '🌞']]],
    ['dino', [['Otisak stopala', '🐾'], ['Okamenjeno jaje', '🥚'], ['Kost', '🦴'], ['Zub', '🦷'], ['Cijeli kostur', '🦕']]]]
    .forEach(([z, L]) => L.forEach(([n, e], i) => { ART[z + i] = { n, e, z, i, v: Math.round(ZV[i] * ZB[z].k), a: ZA[i] * ZB[z].k }; }));
  // f.art = { predmet: komada }
  const artFull = (f, z) => !!f.art && ZW.every((_, i) => f.art[z + i] > 0);
  const artN = f => Object.keys(f.art || {}).filter(k => f.art[k] > 0).length;
  const artDup = f => Object.keys(f.art || {}).reduce((a, k) => a + Math.max(0, f.art[k] - 1) * ART[k].v, 0);
  // Iskopine: f.isk = { p, n (redni broj nalazišta), s, t (lopatice i kad su zadnji put dodane), g: 25 polja (null = neiskopano), h: { a: [{ k, c: [polja] }], x: { polje: 'c' | 'k' } } }
  // h je skriveni raspored: server ga NIKAD ne šalje pregledniku (server/farma.js view)
  const ISK = { side: 5, max: 12, every: 30 * MIN, arts: 3, skip: { m_kamen: 5 }, tool: { m_kamen: 8 }, toolN: 3 };
  function iskNew(f, rnd) {
    const S = f.isk, N = ISK.side, used = {}, a = [], zs = Object.keys(ZB).filter(z => f.lv >= ZB[z].lv);
    for (let tries = 0; a.length < ISK.arts && tries < 300; tries++) {
      const z = zs[Math.floor(rnd() * zs.length) % zs.length], turn = rnd() < 0.5, sh = ZB[z].s.map(([x, y]) => turn ? [y, x] : [x, y]);
      const ox = Math.floor(rnd() * N), oy = Math.floor(rnd() * N), c = sh.map(([x, y]) => ox + x < N && oy + y < N ? (oy + y) * N + ox + x : -1);
      if (c.some(q => q < 0 || used[q])) continue;
      let q = rnd() * 100, i = 0; while (i < 4 && q >= ZW[i]) q -= ZW[i++];
      c.forEach(p => { used[p] = 1; }); a.push({ k: z + i, c });
    }
    const x = {}; for (let p = 0; p < N * N; p++) if (!used[p]) { const q = rnd(); if (q < 0.12) x[p] = 'c'; else if (q < 0.22) x[p] = 'k'; }
    S.n = (S.n || 0) + 1; S.g = Array(N * N).fill(null); S.h = { a, x };
  }
  /** lopatice se vraćaju same: { n, next } */
  function iskLop(f, now) { const S = f.isk, k = Math.max(0, Math.floor((now - S.t) / ISK.every)), n = Math.min(ISK.max, S.s + k); return { n, next: n < ISK.max ? S.t + (k + 1) * ISK.every : 0 }; }
  function iskSet(f, now) { const S = f.isk, L = iskLop(f, now); S.t = L.next ? L.next - ISK.every : now; S.s = L.n; }
  // Muzej: f.muz = { p, l, t (dokad je zarada obračunata), c }; sam izlaže najvrjednije predmete koji stanu
  const MUZ = [null, { cap: 7 }, { cap: 13, c: 120000, need: { m_kamen: 60, m_mramor: 10 } }, { cap: 20, c: 220000, need: { m_kamen: 140, m_mramor: 20, m_svila: 6 } }];
  const MUZ_H = 24; // zarada se skuplja najviše jedan dan
  const muzShow = f => Object.keys(f.art || {}).filter(k => f.art[k] > 0).sort((a, b) => ART[b].a - ART[a].a).slice(0, f.muz ? MUZ[f.muz.l].cap : 0);
  const muzRate = f => muzShow(f).reduce((a, k) => a + ART[k].a, 0);
  const muzCash = (f, now) => f.muz ? Math.min(muzRate(f) * MUZ_H, f.muz.c + muzRate(f) * Math.max(0, now - f.muz.t) / H) : 0;
  function muzTick(f, now) { if (f.muz && now > f.muz.t) { f.muz.c = Math.max(f.muz.c, muzCash(f, now)); f.muz.t = now; } }
  // ---------- 🏙️ v2.61 (prijedlog #53): grad na otoku Novigradu ----------
  // Zgrade (2 × 2) rade samo ako dodiruju cestu koja vodi do vijećnice. Građani se doseljavaju u kuće i plaćaju porez,
  // trgovine građanima prodaju robu s farme, a javne zgrade služe kućama do GR.r polja daleko i traže se za veće kuće.
  // Stanje: f.gr = { t, n (građana), z (stupanj), c (porez u blagajni), q (zadnji id), r: [[x, y]] ceste,
  //   b: { id: { k, p: [x, y], l, e (kraj nadogradnje ili 0), s: { stvar: n } i c (blagajna) i a (dio sljedeće prodaje) za trgovine } } }
  const GR = { r: 5, road: 60, tax: 1.5, bank: 12, shopTax: 0.1, mul: 1.3, roads: 120 };
  const GRSTUP = [ // stupnjevi po broju građana; k = koliko kuća, j = koliko javnih zgrada iste vrste, s = koliko trgovina iste vrste
    { n: 'Naselje', e: '🏕️', p: 0, k: 4, j: 1, s: 1 }, { n: 'Mjesto', e: '🏘️', p: 20, k: 8, j: 2, s: 1, c: 5000 },
    { n: 'Gradić', e: '🏫', p: 60, k: 12, j: 2, s: 1, c: 12000 }, { n: 'Grad', e: '🏙️', p: 150, k: 16, j: 3, s: 2, c: 25000 },
    { n: 'Velegrad', e: '🌆', p: 320, k: 20, j: 4, s: 2, c: 50000 },
  ];
  const GRAD = { // v: h vijećnica, k kuća, j javna, s trgovina; z = od kojeg stupnja
    vijecnica: { n: 'Gradska vijećnica', e: '🏛️', v: 'h', z: 0, c: 0 },
    kuca: { n: 'Gradska kuća', e: '🏠', v: 'k', z: 0, c: 1500 },
    vodotoranj: { n: 'Vodotoranj', e: '🚰', v: 'j', z: 0, c: 3000 },
    pekarnica: { n: 'Pekarnica i slastičarnica', e: '🥐', v: 's', z: 0, c: 4000, b: ['pekara', 'slasticarna', 'cokoladarnica'] },
    skola: { n: 'Škola', e: '🏫', v: 'j', z: 1, c: 8000 },
    trznica: { n: 'Gradska tržnica', e: '🧺', v: 's', z: 1, c: 7000, b: ['sirana', 'konoba', 'uljara', 'kuzina', 'pecara'] },
    park: { n: 'Park', e: '🌳', v: 'j', z: 2, c: 12000 },
    butik: { n: 'Butik', e: '🛍️', v: 's', z: 2, c: 12000, b: ['tkalja', 'sapunara', 'parfumerija', 'krojacnica'] },
    ambulanta: { n: 'Ambulanta', e: '🏥', v: 'j', z: 3, c: 25000 },
    kazaliste: { n: 'Kazalište', e: '🎭', v: 'j', z: 3, c: 40000 },
  };
  const GRKUCA = [null, // po razini kuće: cap = građana, m = minute gradnje, need = roba s farme, u = javne zgrade u blizini, z = stupanj grada
    { n: 'Prizemnica', cap: 6 },
    { n: 'Katnica', cap: 10, c: 3000, m: 5, need: { kruh: 6, sir: 4 }, u: ['vodotoranj'], z: 0 },
    { n: 'Dvokatnica', cap: 16, c: 7000, m: 20, need: { vino: 6, dzemper: 3, ulje: 4 }, u: ['vodotoranj', 'skola'], z: 1 },
    { n: 'Stambena zgrada', cap: 24, c: 15000, m: 60, need: { torta: 6, jastuk: 4, manestra: 4 }, u: ['vodotoranj', 'skola', 'park'], z: 2 },
    { n: 'Palača', cap: 36, c: 30000, m: 180, need: { sapun: 5, ajvar: 6, strudla: 8 }, u: ['vodotoranj', 'skola', 'park', 'ambulanta', 'kazaliste'], z: 3 },
  ];
  const GRSHOP = [null, { hold: 30 }, { hold: 60, c: 9000, m: 20, z: 1 }, { hold: 100, c: 20000, m: 60, z: 2 }]; // trgovine: veća polica i brža prodaja
  const grItems = k => Object.keys(RECIPES).filter(r => GRAD[k].b.includes(RECIPES[r].b));
  const grCount = (f, k) => Object.values(f.gr.b).filter(b => b.k === k).length;
  const grMax = (f, k) => { const S = GRSTUP[f.gr.z], v = GRAD[k].v; return v === 'h' ? 1 : S[v]; };
  /** što je cestom spojeno s vijećnicom: { r: Set cesta 'x,y', b: Set id-jeva, d: mjesta u preseljenim kućama } */
  function grNet(f) {
    const G = f.gr, roads = new Set(G.r.map(q => q[0] + ',' + q[1])), r = new Set(), b = new Set(), st = [];
    const rim = (x, y, n) => { const o = []; for (let i = 0; i < n; i++) o.push([x + i, y - 1], [x + i, y + n], [x - 1, y + i], [x + n, y + i]); return o; };
    const push = ([x, y]) => { const k = x + ',' + y; if (roads.has(k) && !r.has(k)) { r.add(k); st.push([x, y]); } };
    for (const id in G.b) if (G.b[id].k === 'vijecnica') { b.add(id); rim(G.b[id].p[0], G.b[id].p[1], 2).forEach(push); }
    while (st.length) { const [x, y] = st.pop(); rim(x, y, 1).forEach(push); }
    const on = (x, y, n) => rim(x, y, n).some(q => r.has(q[0] + ',' + q[1]));
    for (const id in G.b) if (on(G.b[id].p[0], G.b[id].p[1], 2)) b.add(id);
    let d = 0; for (const q of f.pos.d) { const D = DECOS[q[0]]; if (D && D.st && onNovi(q[1], q[2]) && on(q[1], q[2], 1)) d += D.st; }
    return { r, b, d };
  }
  const grCap = (f, N) => N.d + Object.keys(f.gr.b).reduce((a, id) => a + (f.gr.b[id].k === 'kuca' && N.b.has(id) ? GRKUCA[f.gr.b[id].l].cap : 0), 0);
  /** ima li kuća b javnu zgradu k spojenu i dovoljno blizu */
  const grNear = (f, b, k, N) => Object.keys(f.gr.b).some(id => { const q = f.gr.b[id]; return q.k === k && N.b.has(id) && Math.max(Math.abs(q.p[0] - b.p[0]), Math.abs(q.p[1] - b.p[1])) <= GR.r; });
  const grStock = b => Object.values(b.s || {}).reduce((a, n) => a + n, 0);
  /** trgovina proda ovoliko komada na sat */
  const grRate = (f, b) => b.l * (0.5 + f.gr.n / 60);
  /** porez na sat; svaka vrsta trgovine koja ima robe podiže ga za 10 % */
  const grTax = (f, N) => { const ks = new Set(); for (const id in f.gr.b) { const b = f.gr.b[id]; if (b.s && N.b.has(id) && grStock(b)) ks.add(b.k); } return f.gr.n * GR.tax * (1 + GR.shopTax * ks.size); };
  /** što traži sljedeća razina kuće ili trgovine: { l, c, m, need, miss: [javne zgrade], lock } ili null na najvišoj */
  function grUpInfo(f, b, N) {
    const v = GRAD[b.k].v, U = v === 'k' ? GRKUCA[b.l + 1] : v === 's' ? GRSHOP[b.l + 1] : null;
    if (!U) return null;
    return { l: b.l + 1, c: U.c, m: U.m, need: U.need || {}, miss: (U.u || []).filter(k => !grNear(f, b, k, N)), lock: f.gr.z < U.z ? GRSTUP[U.z].n : null };
  }
  const grCash = f => f.gr ? Math.floor(f.gr.c) + Object.values(f.gr.b).reduce((a, b) => a + Math.floor(b.c || 0), 0) : 0;
  function grTick(f, now) {
    const G = f.gr; if (!G) return;
    if (now - G.t > 7 * 24 * H) G.t = now - 7 * 24 * H;
    if (now <= G.t) return;
    const N = grNet(f), bs = Object.keys(G.b).map(id => [id, G.b[id]]);
    while (G.t < now) {
      let to = Math.min(now, G.t + H); for (const [, b] of bs) if (b.e && b.e > G.t && b.e < to) to = b.e;
      const h = (to - G.t) / H, cap = grCap(f, N);
      G.c = Math.min(Math.max(G.c, grTax(f, N) * GR.bank), G.c + grTax(f, N) * h);
      for (const [id, b] of bs) if (b.s && N.b.has(id)) {
        b.a = (b.a || 0) + grRate(f, b) * h;
        while (b.a >= 1) { const it = Object.keys(b.s)[0]; if (!it) { b.a = 0; break; } b.a--; b.c += ITEMS[it].p * GR.mul; if (!--b.s[it]) delete b.s[it]; }
      }
      const v = Math.max(4, cap * 0.15) * h; G.n = G.n < cap ? Math.min(cap, G.n + v) : Math.max(cap, G.n - v);
      for (const [, b] of bs) if (b.e && b.e <= to) { b.l++; b.e = 0; }
      G.t = to;
    }
    // novi stupanj ostaje i ako se poslije netko odseli; nagrada čeka u gradskoj blagajni
    while (G.z < GRSTUP.length - 1 && G.n >= GRSTUP[G.z + 1].p) { G.z++; G.c += GRSTUP[G.z].c; }
  }
  // ---------- 🧳 v2.59 (prijedlog #53): turisti na Brijunu ----------
  // Turisti stižu u luku i nešto žele; ne odlaze sami, pa igrač koji nije bio tu ništa ne gubi. Svaki ispunjen posjet donosi
  // bodove za zvjezdice otoka: više zvjezdica = više mjesta, bolja zarada i bogatiji gosti.
  // Želje (w): r = roba s farme (need), i = izgubljena stvar koju treba naći na karti (x, y), s/a/m/j = obilazak safarija / Arene / muzeja / iskopina (e = kraj obilaska)
  // Stanje: f.tu = { t (kad stiže sljedeći), q (zadnji id), b (bodovi), n (ispunjenih), g: [{ id, k (tip), i (ime), w, need | x, y, o | z, e, c, xp }] }
  const TUR = { every: 3.5 * MIN, skip: 6 * MIN, tour: 2 * MIN, max: 3, pay: 0.08, stars: [0, 8, 25, 60, 120, 220], gift: [0, 2000, 5000, 10000, 20000, 40000] };
  const TIPOVI = { // zv = od koliko zvjezdica dolazi, k = koliko plaća, b = bodovi
    izletnik: { n: 'Izletnik', e: '🧍', zv: 0, w: 50, k: 1, b: 1 },
    obitelj: { n: 'Obitelj', e: '👨‍👩‍👧', zv: 0, w: 30, k: 1.2, b: 1 },
    fotograf: { n: 'Fotograf', e: '🤳', zv: 1, w: 25, k: 1.4, b: 1 },
    sladokusac: { n: 'Sladokusac', e: '🧑‍🍳', zv: 2, w: 20, k: 1.6, b: 2 },
    kapetan: { n: 'Kapetan jahte', e: '🧑‍✈️', zv: 3, w: 14, k: 2, b: 2 },
    zvijezda: { n: 'Filmska zvijezda', e: '🕴️', zv: 4, w: 6, k: 3, b: 3 },
  };
  const TUR_LOST = ['🎩', '👓', '📷', '🧸', '🔑', '👛'];
  const TUR_IMENA = 16; // koliko imena ima sučelje
  const tuStars = f => { const b = (f.tu && f.tu.b) || 0; let z = 0; TUR.stars.forEach((x, i) => { if (b >= x) z = i; }); return z; };
  const tuMax = f => TUR.max + Math.floor((tuStars(f) + 1) / 2); // 3 → 6 mjesta
  const tuGuides = f => tuStars(f) >= 3 ? 2 : 1;
  /** zašto obilazak sad ne može početi (ili null) */
  function tuWhy(f, g, now) {
    if (g.w === 's') { const Z = f.sf && own(f.sf.z, g.z) ? f.sf.z[g.z] : null; if (!Z) return 'Te životinje više nema u parku.'; if (!(Z.g > now)) return `${SAFARI[g.z].n}: prvo nahrani životinje.`; }
    if (f.tu.g.filter(q => q.e && now < q.e).length >= tuGuides(f)) return 'Vodič je zauzet.';
    return null;
  }
  function tuNew(f, now, rnd) {
    const T = f.tu, zv = tuStars(f), L = f.lv, any = a => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
    const k = pickW(Object.keys(TIPOVI).filter(x => TIPOVI[x].zv <= zv), x => TIPOVI[x].w, rnd);
    const ws = [['r', 40]], has1 = w => T.g.some(q => q.w === w);
    if (!has1('i')) ws.push(['i', 18]);
    if (f.sf && Object.keys(f.sf.z).length) ws.push(['s', 22]);
    if (arHas(f, 1)) ws.push(['a', 12]);
    if (f.muz && artN(f)) ws.push(['m', 12]);
    if (f.isk) ws.push(['j', 8]);
    let w = pickW(ws, x => x[1], rnd)[0];
    const g = { id: ++T.q, k, i: Math.floor(rnd() * TUR_IMENA) % TUR_IMENA, w }; let base = 0, xp = 30;
    if (w === 'i') {
      const free = [], occ = new Set(); for (const o of objects(f)) for (let y = o.y; y < o.y + o.sh; y++) for (let x = o.x; x < o.x + o.sw; x++) occ.add(x + ',' + y);
      for (let y = BRIJUN.y; y < BRIJUN.y + f.i3; y++) for (let x = BRIJUN.x; x < BRIJUN.x + f.i3; x++) if (!occ.has(x + ',' + y)) free.push([x, y]);
      if (free.length) { [g.x, g.y] = any(free); g.o = Math.floor(rnd() * TUR_LOST.length) % TUR_LOST.length; base = 160; } else w = g.w = 'r'; // sve je izgrađeno
    }
    if (w === 'r') {
      // samo ono što igrač može napraviti: proizvodi radionica koje ima, inače usjevi
      let pool = Object.keys(RECIPES).filter(x => RECIPES[x].lv < L && f.bld[RECIPES[x].b]);
      if (!pool.length) pool = Object.keys(CROPS).filter(x => CROPS[x].lv <= L);
      const it = any(pool), n = Math.max(1, Math.min(8, Math.round((300 + rnd() * 300) / ITEMS[it].p)));
      g.need = { [it]: n }; const val = n * ITEMS[it].p; base = val * 1.6 + 60; xp = Math.max(20, Math.min(90, Math.round(val / 8)));
    } else if (w === 's') { g.z = any(Object.keys(f.sf.z)); base = 150 + 3 * SAFARI[g.z].a; }
    else if (w === 'a') base = 150 + 20 * f.ar.l;
    else if (w === 'm') base = 150 + 10 * artN(f);
    else if (w === 'j') base = 200;
    g.c = Math.round(base * TIPOVI[k].k); g.xp = xp;
    T.g.push(g);
  }
  function tuTick(f, now, rnd) {
    if (!f.i3) return;
    if (!f.tu) f.tu = { t: now, q: 0, b: 0, n: 0, g: [] };
    const T = f.tu, mx = tuMax(f);
    while (T.g.length < mx && now >= T.t) { tuNew(f, now, rnd); T.t += TUR.every; }
  }
  /** koliko gost stvarno plati (zvjezdice otoka dižu cijenu) */
  const tuPay = (f, g) => Math.round(g.c * (1 + TUR.pay * tuStars(f)));
  /** gost odlazi; sljedeći stiže tek za wait (dok je bilo puno, vrijeme dolaska je ostalo u prošlosti) */
  function tuOut(f, g, now, wait) { f.tu.g = f.tu.g.filter(q => q !== g); f.tu.t = wait ? Math.max(f.tu.t, now + wait) : f.tu.t <= now ? now + TUR.every : f.tu.t; }
  const tuReady = (f, now) => f.tu ? f.tu.g.filter(g => g.e && now >= g.e).length : 0;
  const onBrijunRect = (x, y, w, h) => onBrijun(x, y) && onBrijun(x + w - 1, y + h - 1);
  /** kupljena zemlja: [[x, y, stranica]] (glavni otok pa Školjić pa Brijun) */
  const lands = f => [[0, 0, f.land]].concat(f.i2 ? [[ISLE.x, ISLE.y, f.i2]] : [], f.i3 ? [[BRIJUN.x, BRIJUN.y, f.i3]] : [], f.i4 ? [[NOVI.x, NOVI.y, f.i4]] : []);
  const inLand = (f, x, y) => lands(f).some(([lx, ly, n]) => x >= lx && y >= ly && x < lx + n && y < ly + n);
  const onIsle = (x, y) => x >= ISLE.x && y >= ISLE.y && x < ISLE.x + ISLE.max && y < ISLE.y + ISLE.max;
  // v2.33 (prijedlog #43): svakih 5 razina 5 polja više, i ta su besplatna (i unatrag za već prijeđene razine)
  const PLOT5 = 5;
  function freePlots(f) {
    const want = PLOT5 * Math.floor((f.lv || 1) / 5), got = f.fpg || 0;
    if (want <= got) return 0;
    f.fp = (f.fp || 0) + want - got; f.fpg = want;
    return want - got;
  }
  // ---------- ⚔️ v2.40 (Ivan): vojna baza na Školjiću ----------
  // Glavni otok ostaje za resurse. Na Školjiću se gradi 🏯 Tvrđava: u njoj se obučavaju vojnici (plaćaju se novčićima i
  // hranom s glavnog otoka), a oko nje se slažu obrane. S vojskom se napada tvrđava drugog igrača (ili gusarsko gnijezdo)
  // i otme dio njegovih novčića i spremišta. Napasti se može samo onaj tko i sam ima tvrđavu.
  // Stanje: f.vb = { l (razina tvrđave), p: [x, y], o: [[obrana, x, y, razina]], tr: { vojnik: broj }, q: [{ k, e }],
  //   u (ugled), sh (štit do), d: { d (dan), n (napada), g (gusara), to: [uid] }, hit: { d, n }, rp: [izvještaji] }
  const VB = { lv: ISLE.lv, perDay: 8, gusari: 3, hitDay: 3, find: 30, shieldNew: 6 * H, shield: 6 * H, scout: 10 * MIN, posada: 0.5, rounds: 12, loot: 0.2, items: 14, rpMax: 12, osveta: 24 * H };
  const TVR = [null,
    { lv: 14, c: 3000, m: 0, hp: 1400, dps: 22, cap: 20, q: 12, safe: 1500, maxLoot: 900 },
    { lv: 16, c: 6000, m: 30, hp: 2000, dps: 28, cap: 35, q: 16, safe: 2500, maxLoot: 1600 },
    { lv: 18, c: 11000, m: 60, hp: 2700, dps: 34, cap: 58, q: 20, safe: 4000, maxLoot: 2600 },
    { lv: 21, c: 19000, m: 120, hp: 3500, dps: 40, cap: 95, q: 24, safe: 6000, maxLoot: 4000 },
    { lv: 24, c: 32000, m: 240, hp: 4500, dps: 48, cap: 135, q: 28, safe: 9000, maxLoot: 6000 },
  ];
  // vojnici: vl = od koje razine tvrđave, sp = mjesta u vojsci, f = hrana s imanja, m = minute obuke, rng = gađa iz daljine (štiti ga prednji red)
  // str = množitelj štete na zgrade (topnik ruši zidove)
  const TROOPS = {
    seljak: { n: 'Seljak s vilama', e: '🧑‍🌾', vl: 1, sp: 1, atk: 8, hp: 40, c: 10, f: { krumpir: 2 }, m: 0.5, v: 1.4, r: 0.6 },
    strijelac: { n: 'Strijelac', e: '🏹', vl: 1, sp: 1, atk: 12, hp: 22, c: 15, f: { kukuruz: 2 }, m: 1, rng: 1, v: 1.4, r: 3.5 },
    uskok: { n: 'Uskok', e: '🗡️', vl: 2, sp: 2, atk: 26, hp: 100, c: 30, f: { kruh: 1 }, m: 2, v: 1.7, r: 0.6 },
    konjanik: { n: 'Konjanik', e: '🐎', vl: 3, sp: 4, atk: 48, hp: 210, c: 70, f: { kukuruz: 5, mrkva: 3 }, m: 4, v: 2.4, r: 0.7, pr: 1 },
    topnik: { n: 'Topnik', e: '💣', vl: 4, sp: 5, atk: 34, hp: 80, c: 120, f: { ulje: 1 }, m: 5, rng: 1, str: 3, v: 1.0, r: 4.5 },
    galija: { n: 'Galija', e: '⛵', vl: 5, sp: 12, atk: 120, hp: 750, c: 350, f: { vino: 2, kruh: 2 }, m: 12, rng: 1, sea: 1, v: 1.2, r: 5.5 },
    // v2.47 (prijedlog #48, Ivan): raketni bacač, gađa izdaleka i dobro ruši zgrade, ali je skup i krhak
    himars: { n: 'HIMARS', e: '🚀', vl: 5, sp: 15, atk: 120, hp: 240, c: 700, f: { ulje: 2, kruh: 3 }, m: 20, rng: 1, str: 3, v: 1.1, r: 6.5, pr: 1 },
  };
  // obrane (1 × 1, samo na Školjiću): max[l] = koliko ih smije biti uz tvrđavu razine l; trap = zamka (jednom opali, ne broji se u rušenje)
  // spl = šteta ide svim skupinama vojske; melee = gađa samo prednji red
  const DEF = {
    zid: { n: 'Zidine', e: '🧱', vl: 1, c: 25, hp: 300, dps: 0, max: [0, 30, 44, 58, 72, 90], wall: 1 }, // v2.42: dovoljno da se baza zatvori u krug
    kula: { n: 'Stražarska kula', e: '🗼', vl: 1, c: 600, hp: 380, dps: 18, max: [0, 2, 3, 4, 5, 6], r: 5, cd: 1 },
    zamka: { n: 'Zamka', e: '🕳️', vl: 2, c: 300, hp: 1, dps: 130, max: [0, 0, 2, 3, 4, 5], trap: 1 },
    top: { n: 'Top', e: '🎯', vl: 2, c: 1200, hp: 480, dps: 22, max: [0, 0, 1, 2, 3, 4], r: 4.5, cd: 2 },
    katapult: { n: 'Katapult', e: '🪨', vl: 3, c: 2000, hp: 420, dps: 8, max: [0, 0, 0, 1, 2, 3], spl: 1, r: 7.5, mn: 2.5, cd: 5, sr: 1.3, fly: 1.2 },
    ulje: { n: 'Kula s vrelim uljem', e: '🔥', vl: 4, c: 3500, hp: 520, dps: 32, max: [0, 0, 0, 0, 1, 2], melee: 1, r: 2, cd: 2.5, sr: 1.2 },
  };
  // v2.50: tvrđava u bitki uživo gađa kao kula
  const TVR_BK = { r: 5, cd: 1 };
  const defMul = l => 1 + 0.2 * ((l || 1) - 1);
  const defUpCost = (k, l) => Math.round(DEF[k].c * 0.7 * l); // za prelazak s razine l na l + 1
  /** v2.50: zidine iste razine u istom redu kao zid i (row 'h' = isti y, 'v' = isti x, bez rupe; 'sve' = sve te razine), najbliže prve */
  function wallRow(vb, i, row) {
    const o = vb.o[i]; if (!o || !DEF[o[0]] || !DEF[o[0]].wall) return [];
    const l = o[3] || 1, at = new Map();
    vb.o.forEach((q, j) => { if (DEF[q[0]] && DEF[q[0]].wall && (q[3] || 1) === l) at.set(q[1] + ',' + q[2], j); });
    if (row === 'sve') return [...at.values()].sort((a, b) => (Math.abs(vb.o[a][1] - o[1]) + Math.abs(vb.o[a][2] - o[2])) - (Math.abs(vb.o[b][1] - o[1]) + Math.abs(vb.o[b][2] - o[2])));
    const [dx, dy] = row === 'v' ? [0, 1] : [1, 0], out = [i];
    for (const sg of [1, -1]) for (let k = 1; ; k++) { const j = at.get((o[1] + sg * dx * k) + ',' + (o[2] + sg * dy * k)); if (j == null) break; out.push(j); }
    return out.sort((a, b) => (Math.abs(vb.o[a][1] - o[1]) + Math.abs(vb.o[a][2] - o[2])) - (Math.abs(vb.o[b][1] - o[1]) + Math.abs(vb.o[b][2] - o[2])));
  }
  const TV_UPTIME = TVR.map(t => t ? t.m : 0); // minute nadogradnje (majstor)
  const vbLv = f => (f.vb && f.vb.l) || 0;
  const onIsleRect = (x, y, sw, sh) => onIsle(x, y) && onIsle(x + sw - 1, y + sh - 1);
  const armyOf = vb => vb.tr || {};
  const armySpace = vb => Object.keys(armyOf(vb)).reduce((a, k) => a + (TROOPS[k] ? TROOPS[k].sp * vb.tr[k] : 0), 0);
  // v2.42 (Ivan): svaka vrsta vojnika ima svoju zgradu za obuku (vb.b = { vojnik: { p: [x, y], q: [kad je gotov] } }), redovi rade usporedno
  const VOJARNE = {
    seljak: { n: 'Kasarna', e: '🛖', c: 400 },
    strijelac: { n: 'Streljana', e: '🎯', c: 700 },
    uskok: { n: 'Uskočka kula', e: '🗡️', c: 1500 },
    konjanik: { n: 'Konjušnica', e: '🐴', c: 3000 },
    topnik: { n: 'Ljevaonica topova', e: '🔩', c: 5000 },
    galija: { n: 'Brodogradilište', e: '⚓', c: 9000 },
    himars: { n: 'Raketna baza', e: '🛰️', c: 15000 },
  };
  // ☢️ nuklearka (v2.47, prijedlog #48): jednokratni udar prije bitke. Sve zgrade i posada ostanu na NUKE.left svoje snage.
  // Skupa je, ima je najviše NUKE.max, a ista tvrđava ne može biti nuklearno pogođena češće od NUKE.cd
  const NUKE = { n: 'Nuklearka', e: '☢️', vl: 5, c: 25000, f: { ulje: 6, vino: 6 }, max: 1, left: 0.4, cd: 24 * H };
  const vojQMax = vb => 4 + vb.l;
  const queueSpace = vb => (vb.q || []).reduce((a, j) => a + TROOPS[j.k].sp, 0) + Object.keys(vb.b || {}).reduce((a, k) => a + (vb.b[k].q || []).length * TROOPS[k].sp, 0);
  const armyCount = vb => Object.values(armyOf(vb)).reduce((a, b) => a + b, 0);
  const defCount = (vb, k) => (vb.o || []).filter(o => o[0] === k).length;
  // obuka: gotovi vojnici iz reda idu u vojsku
  function vbTick(f, now) {
    const vb = f.vb; if (!vb) return;
    while (vb.q && vb.q.length && now >= vb.q[0].e) { const k = vb.q.shift().k; vb.tr[k] = (vb.tr[k] || 0) + 1; } // stari zajednički red (v2.40)
    for (const k in vb.b || {}) { const q = vb.b[k].q || []; while (q.length && now >= q[0]) { q.shift(); vb.tr[k] = (vb.tr[k] || 0) + 1; } }
    if (vb.sh > now + VB.shield) vb.sh = now + VB.shield; // v2.46 (Ivan): štit najviše 6 h, i stari dulji štitovi se skrate
  }
  /** zidine (v2.42): što je zatvoreno zidinama (pješaci ne mogu do toga dok ne probiju zid). vraća Set ključeva 'x,y' zatvorenih pločica */
  function vbClosed(vb) {
    const x0 = ISLE.x - 1, y0 = ISLE.y - 1, N = ISLE.max + 2, wall = new Set((vb.o || []).filter(o => DEF[o[0]] && DEF[o[0]].wall).map(o => o[1] + ',' + o[2]));
    const seen = new Set(), st = [];
    for (let i = 0; i < N; i++) for (const [x, y] of [[x0 + i, y0], [x0 + i, y0 + N - 1], [x0, y0 + i], [x0 + N - 1, y0 + i]]) { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); st.push([x, y]); } }
    while (st.length) {
      const [x, y] = st.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (nx < x0 || ny < y0 || nx >= x0 + N || ny >= y0 + N || seen.has(k) || wall.has(k)) continue;
        seen.add(k); st.push([nx, ny]);
      }
    }
    const closed = new Set();
    for (let y = ISLE.y; y < ISLE.y + ISLE.max; y++) for (let x = ISLE.x; x < ISLE.x + ISLE.max; x++) { const k = x + ',' + y; if (!seen.has(k) && !wall.has(k)) closed.add(k); }
    return closed;
  }
  /** koliko je zgrada baze unutar zidina: { n, of } */
  function vbClosedCount(vb) {
    const C = vbClosed(vb), st = vbStructs(vb).filter(s => !s.wall && !s.trap);
    return { n: st.filter(s => C.has(s.x + ',' + s.y)).length, of: st.length };
  }
  const vbDay = (vb, day) => vb.d && vb.d.d === day ? vb.d : (vb.d = { d: day, n: 0, g: 0, to: [] });
  const vbHits = (vb, day) => vb.hit && vb.hit.d === day ? vb.hit.n : 0;
  /** zgrade koje se brane: [{ k, x, y, sw, hp, dps, ... }]; prva je tvrđava */
  function vbStructs(vb) {
    const T = TVR[vb.l], out = [{ k: 'tv', x: vb.p[0], y: vb.p[1], sw: 2, hp: T.hp, dps: T.dps }];
    for (const o of vb.o || []) { const D = DEF[o[0]]; if (!D) continue; const m = defMul(o[3]); out.push({ k: o[0], x: o[1], y: o[2], sw: 1, hp: Math.round(D.hp * m), dps: Math.round(D.dps * m), wall: D.wall, trap: D.trap, spl: D.spl, melee: D.melee }); }
    for (const k in vb.b || {}) out.push({ k: 'v:' + k, x: vb.b[k].p[0], y: vb.b[k].p[1], sw: 2, hp: 350 + 50 * vb.l, dps: 0 }); // vojarne se ruše, ali ne pucaju
    return out;
  }
  /** posada: vojnici koji su kod kuće brane tvrđavu upola snage (i ne ginu, samo se ranjeni oporave) */
  function posada(vb) {
    let hp = 0, atk = 0;
    for (const k in armyOf(vb)) { const T = TROOPS[k]; if (!T) continue; hp += vb.tr[k] * T.hp * VB.posada; atk += vb.tr[k] * T.atk * VB.posada; }
    return { hp: Math.round(hp), atk: Math.round(atk) };
  }
  // ---------- ⚔️ v2.50 (Ivan): bitka uživo, kao u CoC-u ----------
  // Napadač sam spušta vojnike (dodirom na karti, izvan crvene zone oko zgrada). Svaki vojnik ide na najbližu zgradu
  // (konjanik i HIMARS najprije na obrane), ruši je pa ide na sljedeću. Zidine stvarno zaustavljaju pješake: tko udari
  // u zid, mora ga srušiti (komad po komad), a strijelci, topnici i HIMARS gađaju preko zida kad su dovoljno blizu.
  // Obrane gađaju vojnike u svom dometu, zamke opale kad netko stane na njih, a posada izađe iz tvrđave kad joj se netko
  // približi. Simulacija je deterministička (bez slučajnosti, samo + − × ÷ i korijen), pa preglednik i server dobiju
  // isti ishod: preglednik je prikazuje uživo, a server je ponovi iz popisa spuštanja i on odlučuje o plijenu.
  // Stanje: B = { t (tik), n (veličina otoka), S (zgrade), U (vojnici), left (još za spustiti), sent, lost, over, … }
  const BK = { dt: 0.1, T: 1200, ka: 0.35, kd: 0.15, wallPen: 4, wake: 6, look: 7, posMax: 12, edge: 2, hit: 1.6 };
  const tickOf = s => Math.round(s / BK.dt);
  const bkDist = (x, y, s) => { const dx = x < s.x ? s.x - x : x > s.x + s.sw ? x - s.x - s.sw : 0, dy = y < s.y ? s.y - y : y > s.y + s.sw ? y - s.y - s.sw : 0; return Math.sqrt(dx * dx + dy * dy); };
  const bkClosest = (x, y, s) => [Math.min(s.x + s.sw - 0.01, Math.max(s.x + 0.01, x)), Math.min(s.y + s.sw - 0.01, Math.max(s.y + 0.01, y))];
  /** zatvorena polja (kao vbClosed), ali samo sa zidinama koje još stoje */
  function bkClose(B) {
    const walls = new Set(B.S.filter(s => s.wall && s.hp > 0).map(s => s.x + ',' + s.y));
    const x0 = ISLE.x - 1, y0 = ISLE.y - 1, N = ISLE.max + 2, seen = new Set(), st = [];
    for (let i = 0; i < N; i++) for (const [x, y] of [[x0 + i, y0], [x0 + i, y0 + N - 1], [x0, y0 + i], [x0 + N - 1, y0 + i]]) { const k = x + ',' + y; if (!seen.has(k)) { seen.add(k); st.push([x, y]); } }
    while (st.length) {
      const [x, y] = st.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (nx < x0 || ny < y0 || nx >= x0 + N || ny >= y0 + N || seen.has(k) || walls.has(k)) continue;
        seen.add(k); st.push([nx, ny]);
      }
    }
    B.C = new Set();
    for (let y = ISLE.y; y < ISLE.y + ISLE.max; y++) for (let x = ISLE.x; x < ISLE.x + ISLE.max; x++) { const k = x + ',' + y; if (!seen.has(k) && !walls.has(k)) B.C.add(k); }
    for (const s of B.S) { let e = !s.wall; for (let dy = 0; e && dy < s.sw; dy++) for (let dx = 0; dx < s.sw; dx++) if (!B.C.has((s.x + dx) + ',' + (s.y + dy))) { e = false; break; } s.enc = e; }
  }
  /** nova bitka: vb = braniteljeva baza (s posadom vb.tr), army = moja vojska, n = veličina otoka */
  function bkInit(vb, army, nuke, n) {
    const S = vbStructs(vb).map((s, i) => {
      const D = s.k === 'tv' ? TVR_BK : DEF[s.k] || {}, mx = Math.round(s.hp);
      return { i, k: s.k, x: s.x, y: s.y, sw: s.sw, mx, hp: nuke && !s.trap ? mx * NUKE.left : mx, dps: s.dps || 0, wall: !!s.wall, trap: !!s.trap, sc: !s.wall && !s.trap,
        r: D.r || 0, mn: D.mn || 0, cd: tickOf(D.cd || 1), sr: D.sr || 0, fly: D.fly ? tickOf(D.fly) : 0, mel: !!D.melee, c: 0, tu: 0 };
    });
    const ar = {}; for (const k in army || {}) if (TROOPS[k] && army[k] > 0) ar[k] = Math.floor(army[k]);
    const B = { t: 0, T: BK.T, n: n || ISLE.max, S, U: [], id: 1, left: ar, sent: {}, lost: {}, sh: [], fx: null, over: false, gw: false, nk: !!nuke,
      gar: Object.assign({}, vb.tr || {}), tot: S.filter(s => s.sc).length, down: 0, wallAt: new Map(), df: new Map() };
    S.forEach(s => { if (s.wall) B.wallAt.set(s.x + ',' + s.y, s); });
    bkClose(B);
    return B;
  }
  const bkFx = (B, e) => { if (B.fx) { e.t = B.t; B.fx.push(e); } };
  /** smije li se vojnik k spustiti na (x, y): na rubu oko otoka uvijek, na otoku samo izvan crvene zone (1 polje oko zgrada) */
  function bkCanDrop(B, k, x, y) {
    const T = TROOPS[k], x0 = ISLE.x, y0 = ISLE.y, n = B.n, E = BK.edge;
    if (!T || !(x >= x0 - E && y >= y0 - E && x < x0 + n + E && y < y0 + n + E)) return false;
    const on = x >= x0 && y >= y0 && x < x0 + n && y < y0 + n;
    if (T.sea) return !on; // galija samo na moru
    if (!on) return true;
    const ix = Math.floor(x), iy = Math.floor(y);
    for (const s of B.S) {
      if (s.trap || s.hp <= 0) continue;
      if (s.wall) { if (ix === s.x && iy === s.y) return false; continue; }
      if (ix >= s.x - 1 && ix < s.x + s.sw + 1 && iy >= s.y - 1 && iy < s.y + s.sw + 1) return false;
    }
    return true;
  }
  /** spusti jednog vojnika; true ako je spušten */
  function bkDeploy(B, k, x, y) {
    if (B.over || !own(B.left, k) || !(B.left[k] > 0)) return false;
    x = Math.round(x * 10) / 10; y = Math.round(y * 10) / 10;
    if (!bkCanDrop(B, k, x, y)) return false;
    const T = TROOPS[k];
    B.left[k]--; B.sent[k] = (B.sent[k] || 0) + 1;
    B.U.push({ id: B.id++, k, s: 0, x, y, hp: T.hp, mx: T.hp, dps: T.atk * BK.ka, v: T.v, r: T.r, tg: -1, tu: 0, w: null, a: 0 });
    return true;
  }
  /** put do zgrade s oko zidina (kao u CoC-u: kroz rupu u zidu, a ne kroz zid): udaljenost svakog polja do zgrade,
   *  bez prolaska kroz zidine koje stoje. Polja do kojih se ne može doći imaju -1 (tada vojnik ide ravno i ruši zid) */
  function bkField(B, s) {
    const key = s.i;
    let D = B.df.get(key); if (D) return D;
    const E = BK.edge + 1, gx = ISLE.x - E, gy = ISLE.y - E, G = B.n + 2 * E;
    D = { gx, gy, G, d: new Int16Array(G * G).fill(-1) };
    const wall = (x, y) => { const w = B.wallAt.get(x + ',' + y); return !!(w && w.hp > 0); }, q = [];
    for (let dy = 0; dy < s.sw; dy++) for (let dx = 0; dx < s.sw; dx++) { const x = s.x + dx - gx, y = s.y + dy - gy; if (x >= 0 && y >= 0 && x < G && y < G) { D.d[x + y * G] = 0; q.push(x + y * G); } }
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % G, y = (c - x) / G, v = D.d[c] + 1;
      for (const [dx, dy] of BK_DIRS) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue;
        const ni = nx + ny * G; if (D.d[ni] >= 0 || wall(nx + gx, ny + gy)) continue;
        if (dx && dy && (wall(x + dx + gx, y + gy) || wall(x + gx, y + dy + gy))) continue; // bez provlačenja između dva zida
        D.d[ni] = v; q.push(ni);
      }
    }
    B.df.set(key, D);
    return D;
  }
  const BK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  /** sljedeća točka na putu do zgrade s (sredina susjednog polja bliže zgradi) ili null kad treba ići ravno */
  function bkNext(B, u, s) {
    const D = bkField(B, s), x = Math.floor(u.x) - D.gx, y = Math.floor(u.y) - D.gy, G = D.G;
    if (x < 0 || y < 0 || x >= G || y >= G) return null;
    const v = D.d[x + y * G]; if (v <= 1) return null;
    let best = null, bv = v;
    for (const [dx, dy] of BK_DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue;
      const w = D.d[nx + ny * G]; if (w < 0 || w >= bv) continue;
      if (dx && dy && (D.d[x + dx + y * G] < 0 || D.d[x + (y + dy) * G] < 0)) continue;
      bv = w; best = [nx + D.gx + 0.5, ny + D.gy + 0.5];
    }
    return best;
  }
  function bkDown(B, s) {
    s.hp = 0;
    if (s.sc) B.down++;
    if (s.wall) { bkClose(B); B.df = new Map(); }
    bkFx(B, { k: 'down', x: s.x + s.sw / 2, y: s.y + s.sw / 2, sw: s.sw, i: s.i });
  }
  function bkHurtS(B, s, d) { if (s.hp <= 0) return; s.hp -= d; if (s.hp <= 0.01) bkDown(B, s); }
  function bkHurtU(B, u, d) {
    if (u.hp <= 0) return;
    u.hp -= d;
    if (u.hp <= 0.01) { u.hp = 0; if (!u.s) B.lost[u.k] = (B.lost[u.k] || 0) + 1; bkFx(B, { k: 'die', x: u.x, y: u.y, s: u.s, u: u.k }); }
  }
  /** koju zgradu napada vojnik u (najbliža; iza zidina kao da je dalje; konjanik i HIMARS najprije obrane) */
  function bkPick(B, u) {
    const T = TROOPS[u.k], inC = B.C.has(Math.floor(u.x) + ',' + Math.floor(u.y));
    let best = -1, bd = 1e9, pref = -1, pd = 1e9;
    for (const s of B.S) {
      if (!s.sc || s.hp <= 0) continue;
      let d = bkDist(u.x, u.y, s);
      if (s.enc && !inC && !T.rng) d += BK.wallPen;
      if (d < bd) { bd = d; best = s.i; }
      if (T.pr && s.dps > 0 && d < pd) { pd = d; pref = s.i; }
    }
    return pref >= 0 ? pref : best;
  }
  /** korak prema (tx, ty); pješak koji udari u zid stane i ruši ga */
  function bkMove(B, u, tx, ty) {
    const dx = tx - u.x, dy = ty - u.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return;
    const st = Math.min(d, u.v * BK.dt);
    let nx = u.x + dx / d * st, ny = u.y + dy / d * st;
    const T = TROOPS[u.k];
    if (T.sea) { // galija ostaje na moru: ako bi uplovila na otok, klizi uz obalu
      const x0 = ISLE.x, y0 = ISLE.y, x1 = x0 + B.n, y1 = y0 + B.n;
      if (nx > x0 && ny > y0 && nx < x1 && ny < y1) {
        const m = Math.min(nx - x0, x1 - nx, ny - y0, y1 - ny);
        if (m === nx - x0) nx = x0; else if (m === x1 - nx) nx = x1; else if (m === ny - y0) ny = y0; else ny = y1;
      }
    } else if (!u.s) {
      const cx = Math.floor(u.x), cy = Math.floor(u.y), ax = Math.floor(nx), ay = Math.floor(ny);
      if (ax !== cx || ay !== cy) {
        const wa = (x, y) => { const s = B.wallAt.get(x + ',' + y); return s && s.hp > 0 ? s : null; };
        let w = wa(ax, ay);
        if (!w && ax !== cx && ay !== cy) { const w1 = wa(ax, cy), w2 = wa(cx, ay); if (w1 && w2) w = w1; }
        if (w) { u.w = w; return; }
      }
    }
    u.x = nx; u.y = ny;
  }
  /** jedan tik bitke */
  function bkStep(B) {
    if (B.over) return;
    B.t++;
    const dt = BK.dt, U = B.U, tv = B.S[0];
    const att = U.filter(u => u.s === 0 && u.hp > 0), def = U.filter(u => u.s === 1 && u.hp > 0);
    // 🛡 posada izlazi iz tvrđave kad se netko približi
    if (!B.gw && tv.hp > 0 && att.length) {
      const cx = tv.x + 1, cy = tv.y + 1;
      if (att.some(u => (u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy) <= BK.wake * BK.wake)) {
        B.gw = true;
        const ks = Object.keys(B.gar).filter(k => TROOPS[k] && B.gar[k] > 0), tot = ks.reduce((a, k) => a + B.gar[k], 0);
        let j = 0;
        for (const k of ks) {
          const T = TROOPS[k], m = Math.max(1, Math.round(BK.posMax * B.gar[k] / Math.max(tot, BK.posMax))), cnt = Math.min(B.gar[k], m), f = B.gar[k] / cnt * VB.posada * (B.nk ? NUKE.left : 1);
          for (let q = 0; q < cnt; q++, j++) {
            const a = j * 0.9, ox = ((j % 4) - 1.5) * 0.4, oy = (Math.floor(j / 4) % 3 - 1) * 0.4;
            void a;
            U.push({ id: B.id++, k, s: 1, x: cx + ox, y: cy + 1.2 + oy, hp: T.hp * f, mx: T.hp * f, dps: T.atk * BK.ka * f, v: T.v, r: T.r, tg: -1, tu: 0, w: null, a: 0 });
          }
        }
        bkFx(B, { k: 'gar', x: cx, y: cy });
      }
    }
    const byId = id => U.find(u => u.id === id && u.hp > 0);
    const near = (u, list, max) => { let b = null, bd = max * max; for (const e of list) { if (e.hp <= 0) continue; const d = (e.x - u.x) * (e.x - u.x) + (e.y - u.y) * (e.y - u.y); if (d < bd) { bd = d; b = e; } } return b; };
    // vojnici
    for (const u of U) {
      if (u.hp <= 0) continue;
      const T = TROOPS[u.k];
      u.a = 0;
      // borba s vojnicima (posada protiv napadača)
      let e = u.tu ? byId(u.tu) : null;
      if (!e) { u.tu = 0; e = u.s ? near(u, att, BK.look) : (def.length && !T.sea ? near(u, def, Math.max(u.r + 0.5, BK.hit)) : null); if (e) u.tu = e.id; }
      if (e) {
        const d = Math.sqrt((e.x - u.x) * (e.x - u.x) + (e.y - u.y) * (e.y - u.y));
        if (d <= u.r + 0.35) { u.a = e.id; bkHurtU(B, e, u.dps * dt); u.fx = e.x; u.fy = e.y; }
        else { u.w = null; bkMove(B, u, e.x, e.y); }
        continue;
      }
      if (u.s) { // posada bez protivnika: natrag pred tvrđavu
        const hx = tv.x + 1, hy = tv.y + 2.2;
        if ((u.x - hx) * (u.x - hx) + (u.y - hy) * (u.y - hy) > 1) bkMove(B, u, hx, hy);
        continue;
      }
      if (u.tg < 0 || B.S[u.tg].hp <= 0) { u.tg = bkPick(B, u); u.w = null; }
      if (u.tg < 0) continue;
      const s = B.S[u.tg];
      if (bkDist(u.x, u.y, s) <= u.r) { u.a = -1 - s.i; u.fx = s.x + s.sw / 2; u.fy = s.y + s.sw / 2; bkHurtS(B, s, u.dps * dt * (T.str || 1)); continue; }
      if (u.w && u.w.hp > 0) { u.a = -1 - u.w.i; u.fx = u.w.x + 0.5; u.fy = u.w.y + 0.5; bkHurtS(B, u.w, u.dps * dt * (T.str || 1)); if (u.w.hp <= 0) u.w = null; continue; }
      u.w = null;
      const nx = T.sea ? null : bkNext(B, u, s), [tx, ty] = nx || bkClosest(u.x, u.y, s);
      bkMove(B, u, tx, ty);
    }
    // kugle katapulta padaju
    for (let i = B.sh.length - 1; i >= 0; i--) {
      const q = B.sh[i]; if (q.at > B.t) continue;
      B.sh.splice(i, 1);
      for (const u of U) if (u.s === 0 && u.hp > 0 && (u.x - q.x) * (u.x - q.x) + (u.y - q.y) * (u.y - q.y) <= q.sr * q.sr) bkHurtU(B, u, q.d);
      bkFx(B, { k: 'boom', x: q.x, y: q.y, r: q.sr });
    }
    // obrane i zamke
    const live = U.filter(u => u.s === 0 && u.hp > 0);
    for (const s of B.S) {
      if (s.hp <= 0 || !s.dps) continue;
      const cx = s.x + s.sw / 2, cy = s.y + s.sw / 2;
      if (s.trap) {
        const hit = live.find(u => !TROOPS[u.k].sea && (u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy) <= 0.36);
        if (!hit) continue;
        for (const u of live) if ((u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy) <= 2.25) bkHurtU(B, u, s.dps);
        s.hp = 0; bkFx(B, { k: 'trap', x: cx, y: cy, i: s.i });
        continue;
      }
      if (s.c > 0) { s.c--; continue; }
      const ok = u => { if (u.hp <= 0 || (s.mel && TROOPS[u.k].rng)) return false; const d = (u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy), R = s.r + s.sw / 2; return d <= R * R && d >= s.mn * s.mn; };
      let e = s.tu ? live.find(u => u.id === s.tu) : null;
      if (!e || !ok(e)) { e = null; let bd = 1e9; for (const u of live) { if (!ok(u)) continue; const d = (u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy); if (d < bd) { bd = d; e = u; } } }
      s.tu = e ? e.id : 0;
      if (!e) continue;
      const dmg = s.dps * BK.kd * (s.cd * dt) * (0.6 + 0.4 * s.hp / s.mx);
      s.c = s.cd;
      if (s.fly) { B.sh.push({ x: e.x, y: e.y, at: B.t + s.fly, d: dmg, sr: s.sr }); bkFx(B, { k: 'shot', s: s.i, x: e.x, y: e.y, d: s.fly }); }
      else if (s.sr) { for (const u of live) if (!(s.mel && TROOPS[u.k].rng) && (u.x - e.x) * (u.x - e.x) + (u.y - e.y) * (u.y - e.y) <= s.sr * s.sr) bkHurtU(B, u, dmg); bkFx(B, { k: 'shot', s: s.i, x: e.x, y: e.y, d: 3 }); }
      else { bkHurtU(B, e, dmg); bkFx(B, { k: 'shot', s: s.i, x: e.x, y: e.y, u: e.id, d: s.k === 'top' ? 3 : 4 }); }
    }
    if (B.t % 50 === 0) B.U = U.filter(u => u.hp > 0); // mrtve povremeno makni (id-ovi ostaju isti)
    const anyAtt = U.some(u => u.s === 0 && u.hp > 0), anyLeft = Object.values(B.left).some(n => n > 0);
    if (B.down >= B.tot || B.t >= B.T || (!anyAtt && !anyLeft && B.t > 1)) B.over = true;
  }
  const bkPct = B => B.tot ? Math.floor(100 * B.down / B.tot) : 100;
  /** ishod bitke: { pct, tv, z, sent, lost, back } (back = spušteni koji su preživjeli) */
  function bkRes(B) {
    const pct = bkPct(B), tv = B.S[0].hp <= 0, z = (pct >= 50 ? 1 : 0) + (tv ? 1 : 0) + (pct >= 100 ? 1 : 0);
    const back = {}; for (const k in B.sent) { const n = B.sent[k] - (B.lost[k] || 0); if (n > 0) back[k] = n; }
    return { pct, tv, z, sent: Object.assign({}, B.sent), lost: Object.assign({}, B.lost), back };
  }
  /** cijela bitka iz popisa spuštanja dep = [[tik, vojnik, x×10, y×10], …] do tika end (server i testovi) */
  function bkRun(vb, army, dep, end, nuke, n) {
    const B = bkInit(vb, army, nuke, n), D = (dep || []).slice().sort((a, b) => a[0] - b[0]);
    end = Math.min(BK.T, end == null ? BK.T : end);
    let i = 0;
    while (!B.over && B.t < end) {
      while (i < D.length && D[i][0] <= B.t) { const d = D[i++]; bkDeploy(B, String(d[1]), d[2] / 10, d[3] / 10); }
      // nitko više ne napada i nema što spustiti: ishod se više ne mijenja
      if (i >= D.length && !B.U.some(u => u.s === 0 && u.hp > 0) && B.t > 0) break;
      bkStep(B);
    }
    return bkRes(B);
  }
  /** spusti cijelu vojsku na jednu stranu (za testove, gusare i kalibraciju): popis spuštanja */
  function bkAuto(vb, army, n, side) {
    const B = bkInit(vb, army, false, n), out = [], ks = Object.keys(B.left);
    n = B.n; let j = 0;
    for (const k of ks) for (let q = 0; q < B.left[k]; q++, j++) {
      const f = ((j * 0.618) % 1) * n, sea = TROOPS[k].sea;
      const pt = side === 1 ? [ISLE.x + f, ISLE.y - (sea ? 1.5 : 0.5)] : side === 2 ? [ISLE.x - (sea ? 1.5 : 0.5), ISLE.y + f] : [ISLE.x + f, ISLE.y + n + (sea ? 1.5 : 0.5)];
      out.push([Math.floor(j / 4), k, Math.round(pt[0] * 10), Math.round(pt[1] * 10)]);
    }
    return out;
  }
  /** zašto att (uid aid) sad ne može napasti vic (uid vid); null ako može. osveta = preko štita */
  function vbCheck(vic, vid, att, aid, now, day, osveta) {
    if (aid === vid) return 'Sebe ne možeš napasti.';
    if (!att.vb) return 'Prvo izgradi tvrđavu na Školjiću.';
    if (!vic || !vic.vb) return 'Taj igrač nema tvrđavu (napasti se mogu samo tvrđave).';
    if (!armyCount(att.vb)) return 'Nemaš vojske. Obuči vojnike u tvrđavi.';
    const D = vbDay(att.vb, day);
    if (D.n >= VB.perDay) return `Danas si već napao/la ${VB.perDay} puta. Vojska se odmara do sutra.`;
    if (D.to.includes(vid)) return 'Ovu tvrđavu si danas već napao/la.';
    if (vbHits(vic.vb, day) >= VB.hitDay) return 'Ova tvrđava je danas već dovoljno puta napadnuta.';
    if (att.kl && vic.kl === att.kl) return 'To je član tvog klana. Svoje ne napadaš!';
    if (!osveta && vic.vb.sh > now) return 'Tvrđava je pod štitom 🛡. Pokušaj kasnije.';
    return null;
  }
  // 📈 burza (v2.47, prijedlog #48): dionice izmišljenih tvrtki, cijene se mijenjaju uživo (na serveru, svakih BURZA.step)
  // i iste su za sve igrače. Kupuješ i prodaješ novčićima, uz malu proviziju. Imanje drži f.bz = { dionica: { n (komada), c (plaćeno) } }
  const BURZA = { lv: 10, fee: 0.015, step: 5 * MIN, hist: 72, max: 300, rev: 0.04,
    s: {
      ulje: { n: 'Istarsko ulje d.d.', e: '🫒', b: 60, v: 0.025 },
      vino: { n: 'Malvazija d.d.', e: '🍷', b: 90, v: 0.03 },
      brod: { n: 'Brodogradilište Školjić', e: '⚓', b: 140, v: 0.04 },
      prsut: { n: 'Pršut i sir d.d.', e: '🥓', b: 45, v: 0.02 },
      bura: { n: 'Bura energija', e: '🌬️', b: 30, v: 0.06 },
      tartuf: { n: 'Zlatni tartuf', e: '🍄', b: 220, v: 0.05 },
      // v2.60 (prijedlog #53)
      arena: { n: 'Arena priredbe d.d.', e: '🏟️', b: 75, v: 0.035 },
      safari: { n: 'Safari Brijun', e: '🦓', b: 55, v: 0.045 },
      kamen: { n: 'Istarski kamen d.d.', e: '⛏️', b: 35, v: 0.03 },
      riba: { n: 'Ribarnica na Rivi', e: '🐟', b: 25, v: 0.05 },
    },
    news: [
      ['ulje', 1, 'Rekordna berba maslina'], ['ulje', -1, 'Mraz u maslinicima'],
      ['vino', 1, 'Malvazija osvojila zlatnu medalju'], ['vino', -1, 'Kiša pokvarila berbu grožđa'],
      ['brod', 1, 'Brodogradilište dobilo veliku narudžbu'], ['brod', -1, 'Štrajk u brodogradilištu'],
      ['prsut', 1, 'Turisti ne mogu bez pršuta'], ['prsut', -1, 'Pršut se nije stigao osušiti'],
      ['bura', 1, 'Puše jaka bura, vjetrenjače rade punom snagom'], ['bura', -1, 'Tjedan bez vjetra'],
      ['tartuf', 1, 'Pronađen tartuf od kilograma'], ['tartuf', -1, 'Psi ne nalaze tartufe'],
      ['arena', 1, 'Rasprodan koncert u Areni'], ['arena', -1, 'Koncert otkazan zbog kiše'],
      ['safari', 1, 'Na Brijunu se okotilo mladunče zebre'], ['safari', -1, 'Slon pobjegao pred turistima'],
      ['kamen', 1, 'Novi trg popločen istarskim kamenom'], ['kamen', -1, 'Pukao stroj u kamenolomu'],
      ['riba', 1, 'Bogat ulov srdela'], ['riba', -1, 'Jugo, brodovi ostali u luci'],
    ],
  };
  const bzRound = (k, p) => Math.max(1, Math.min(BURZA.s[k].b * 5, Math.round(p * 10) / 10));
  /** novo stanje burze (čista funkcija): B = { t, p: { k: cijena }, h: { k: [cijene] }, ev }; korak po korak, rnd daje [0, 1) */
  function burzaStep(B, rnd) {
    rnd = rnd || Math.random;
    const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
    let ev = null;
    if (rnd() < 0.03) { const N = BURZA.news[Math.floor(rnd() * BURZA.news.length)]; ev = { k: N[0], d: N[1], t: N[2] }; }
    for (const k in BURZA.s) {
      const S = BURZA.s[k], p0 = B.p[k] || S.b;
      let r = S.v * gauss() + BURZA.rev * Math.log(S.b / p0);
      if (ev && ev.k === k) r += ev.d * (0.08 + 0.1 * rnd());
      const p = bzRound(k, Math.max(S.b * 0.2, p0 * Math.exp(r)));
      B.p[k] = p; const h = B.h[k] || (B.h[k] = []); h.push(p); if (h.length > BURZA.hist) h.splice(0, h.length - BURZA.hist);
    }
    if (ev) B.ev = Object.assign({ at: B.t }, ev);
    return B;
  }
  const burzaNew = t => { const B = { t, p: {}, h: {}, ev: null }; for (const k in BURZA.s) { B.p[k] = BURZA.s[k].b; B.h[k] = [BURZA.s[k].b]; } return B; };
  /** kupnja (n > 0) ili prodaja (n < 0) dionica po cijeni p; vraća { err } ili { ok, msg, c (novčići +/-) } */
  function burzaTrade(f, k, n, p) {
    const S = own(BURZA.s, k) ? BURZA.s[k] : null;
    if (!S || !Number.isFinite(p) || p <= 0) return { err: 'Nepoznata dionica.' };
    if ((f.lv || 0) < BURZA.lv) return { err: `Burza se otvara na razini ${BURZA.lv}.` };
    n = Math.trunc(+n); if (!Number.isFinite(n) || !n || n > BURZA.max) return { err: 'Neispravna količina.' };
    const bz = f.bz || (f.bz = {}), H0 = bz[k] || { n: 0, c: 0 };
    if (n > 0) {
      // v2.60.1: granica spuštena s 2000 (cijena se vraća prema početnoj, pa su velike količine bile gotovo sigurna zarada);
      // tko od prije ima više, zadržava ih i može prodati, samo ne može dokupiti
      if (H0.n + n > BURZA.max) return { err: `Najviše ${BURZA.max} dionica jedne tvrtke.` };
      const cost = Math.ceil(n * p * (1 + BURZA.fee));
      if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
      f.c -= cost; bz[k] = { n: H0.n + n, c: H0.c + cost };
      return { ok: true, c: -cost, msg: `📈 Kupljeno ${n} × ${S.e} ${S.n} za ${cost} 🪙` };
    }
    const m = Math.min(-n, H0.n); if (!m) return { err: 'Nemaš tih dionica.' };
    const got = Math.floor(m * p * (1 - BURZA.fee)), paid = Math.round(H0.c * m / H0.n);
    f.c += got;
    if (m === H0.n) delete bz[k]; else bz[k] = { n: H0.n - m, c: H0.c - paid };
    const pl = got - paid;
    return { ok: true, c: got, msg: `📉 Prodano ${m} × ${S.e} ${S.n} za ${got} 🪙 (${pl >= 0 ? 'zarada +' : 'gubitak '}${pl} 🪙)` };
  }
  // 💠 kripto (v2.60, prijedlog #53): izmišljene valute unutar Stancije. Bez veze s pravim novcem i pravim kriptovalutama.
  // Za razliku od dionica cijena se NE vraća prema početnoj (nema sigurne zarade "kupi kad je nisko"): svaki korak je u prosjeku
  // nula, pa u prosjeku gubiš proviziju. Valuta može propasti (cijena 0): tada svi ulozi u nju vrijede 0, a nakon KRIPTO.off
  // kreće novo izdanje (g + 1) od početne cijene. Imanje drži f.kr = { valuta: { n (komada), c (plaćeno), g (izdanje) } },
  // a f.krd = { d (dan), c } pamti koliko je danas uloženo (dnevna granica, prodaja je ne vraća).
  // b = početna cijena, v = kolebanje po koraku, q = vjerojatnost propasti po koraku, ev = vjerojatnost vijesti, max = najviše komada po igraču
  const KRIPTO = { lv: 10, fee: 0.02, step: 5 * MIN, hist: 288, off: 3 * H, perLv: 300, hi: 8, lo: 0.05,
    s: {
      stan: { n: 'Stancoin', t: 'STC', e: '💠', b: 100, v: 0.02, q: 0.0003, ev: 0.004, max: 300, r: 'velik' },
      bosk: { n: 'Boškarin Coin', t: 'BOŠ', e: '🐂', b: 40, v: 0.045, q: 0.0012, ev: 0.01, max: 600, r: 'jako velik' },
      gale: { n: 'Galebcoin', t: 'GLB', e: '🐦', b: 10, v: 0.07, q: 0.003, ev: 0.015, max: 2000, r: 'ogroman' },
    },
    up: ['Svi u kafiću pričaju samo o njemu', 'Poznati youtuber ga je pohvalio', 'Konoba na rivi ga prima kao plaćanje', 'Netko je kupio cijelu vreću'],
    dn: ['Veliki ulagač je sve prodao', 'Pokvario se server u podrumu', 'Šuška se da osnivač pakira kofere', 'Susjedi masovno prodaju'],
    bust: ['Osnivač je pobjegao na pusti otok', 'Netko je zaboravio lozinku od blagajne', 'Galeb je odnio jedini disk s novčićima', 'Hakeri su ispraznili blagajnu'],
  };
  const kriptoNew = t => { const K = { t, c: {}, ev: null }; kriptoFix(K); return K; };
  /** dopuni valute kojih u spremljenom stanju nema */
  function kriptoFix(K) { let ch = false; for (const k in KRIPTO.s) if (!own(K.c, k)) { K.c[k] = { p: KRIPTO.s[k].b, h: [KRIPTO.s[k].b], g: 1, up: 0 }; ch = true; } return ch; }
  /** jedan korak svih valuta u trenutku K.t (čista funkcija osim rnd) */
  function kriptoStep(K, rnd) {
    rnd = rnd || Math.random;
    const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
    const one = a => a[Math.floor(rnd() * a.length)];
    for (const k in KRIPTO.s) {
      const S = KRIPTO.s[k], C = K.c[k];
      if (!C.p) { // propala: čeka novo izdanje
        if (K.t >= C.up) { C.g++; C.p = S.b; C.h = [S.b]; C.up = 0; K.ev = { k, d: 1, t: 'Krenulo je novo izdanje', at: K.t }; }
        continue;
      }
      let p = 0, ev = null;
      if (rnd() >= S.q) {
        let m = Math.exp(S.v * gauss() - S.v * S.v / 2) / (1 - S.q); // prosjek koraka = 1, i s propašću
        if (rnd() < S.ev) { const up = rnd() < 0.5; m *= up ? 1.2 + 0.6 * rnd() : 0.8 - 0.6 * rnd(); ev = { k, d: up ? 1 : -1, t: one(up ? KRIPTO.up : KRIPTO.dn), at: K.t }; }
        p = Math.min(S.b * KRIPTO.hi, Math.round(C.p * m * 100) / 100);
      }
      if (p < S.b * KRIPTO.lo) { p = 0; C.up = K.t + KRIPTO.off; ev = { k, d: 0, t: one(KRIPTO.bust), at: K.t }; }
      C.p = p; C.h.push(p); if (C.h.length > KRIPTO.hist) C.h.splice(0, C.h.length - KRIPTO.hist);
      if (ev) K.ev = ev;
    }
    return K;
  }
  const kriptoDay = f => KRIPTO.perLv * (f.lv || 0);
  const kriptoLeft = (f, day) => Math.max(0, kriptoDay(f) - (f.krd && f.krd.d === day ? f.krd.c : 0));
  const kriptoCost = (n, p) => Math.ceil(n * p * (1 + KRIPTO.fee));
  const kriptoVal = (n, p) => Math.floor(n * p * (1 - KRIPTO.fee));
  /** koliko komada igrač sada još smije i može kupiti */
  function kriptoCan(f, k, C, day) {
    if (!C.p) return 0;
    const H0 = f.kr && f.kr[k], have = H0 && H0.g === C.g ? H0.n : 0, money = Math.min(f.c, kriptoLeft(f, day));
    let n = Math.max(0, Math.min(KRIPTO.s[k].max - have, Math.floor(money / (C.p * (1 + KRIPTO.fee)))));
    while (n > 0 && kriptoCost(n, C.p) > money) n--;
    return n;
  }
  /** kupnja (n > 0) ili prodaja (n < 0) valute; K = stanje sa servera, seen = cijena koju je igrač vidio na ekranu */
  function kriptoTrade(f, k, n, K, seen, day) {
    if (typeof k !== 'string' || !own(KRIPTO.s, k) || !own(K.c, k)) return { err: 'Nepoznata valuta.' };
    const S = KRIPTO.s[k], C = K.c[k];
    if ((f.lv || 0) < KRIPTO.lv) return { err: `Kripto se otvara na razini ${KRIPTO.lv}.` };
    n = typeof n === 'number' ? Math.trunc(n) : 0; if (!n || !Number.isFinite(n) || Math.abs(n) > S.max) return { err: 'Neispravna količina.' };
    const kr = f.kr || (f.kr = {}), H0 = own(kr, k) ? kr[k] : null, dead = H0 && (H0.g !== C.g || !C.p);
    if (n < 0) {
      if (!H0) return { err: 'Nemaš tu valutu.' };
      if (dead) { delete kr[k]; return { ok: true, c: 0, msg: `💥 ${S.e} ${S.n} je propao: otpisano ${H0.c} 🪙` }; }
    }
    if (!C.p) return { err: `${S.n} je propao. Pričekaj novo izdanje.` };
    if (seen !== C.p) return { err: 'Cijena se upravo promijenila. Pogledaj novu pa pokušaj opet.', stale: true };
    if (n > 0) {
      const have = H0 && !dead ? H0 : { n: 0, c: 0 }, cost = kriptoCost(n, C.p), left = kriptoLeft(f, day);
      if (have.n + n > S.max) return { err: `Najviše ${S.max} komada: ${S.n}.` };
      if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
      if (cost > left) return { err: left ? `Danas u kripto možeš uložiti još najviše ${left} 🪙.` : `Danas si već uložio/la ${kriptoDay(f)} 🪙 u kripto. Nastavi sutra.` };
      f.c -= cost; f.krd = { d: day, c: kriptoDay(f) - left + cost }; kr[k] = { n: have.n + n, c: have.c + cost, g: C.g };
      return { ok: true, c: -cost, msg: `${S.e} Kupljeno ${n} × ${S.n} za ${cost} 🪙` };
    }
    const m = Math.min(-n, H0.n), got = kriptoVal(m, C.p), paid = Math.round(H0.c * m / H0.n), pl = got - paid;
    f.c += got;
    if (m === H0.n) delete kr[k]; else kr[k] = { n: H0.n - m, c: H0.c - paid, g: H0.g };
    return { ok: true, c: got, msg: `${S.e} Prodano ${m} × ${S.n} za ${got} 🪙 (${pl >= 0 ? 'zarada +' : 'gubitak '}${pl} 🪙)` };
  }
  // 🛡️ klanovi (v2.48, prijedlog #48): igrači se udružuju; članovi se ne napadaju međusobno, imaju zajednički razgovor,
  // blagajnu i ljestvicu klanova (zbroj ugleda članova). Klan je na serveru u ključu stklan:<id>, a imanje pamti f.kl = id
  // payDay = koliko novčića jedan igrač smije dobiti iz blagajne na dan (da se novčići ne prelijevaju s računa na račun)
  const KLAN = { lv: 12, c: 5000, payDay: 7500, max: 20, nameMax: 20, chat: 60, txtMax: 200, logMax: 30, e: ['🛡️', '⚔️', '🦁', '🐺', '🦅', '🐗', '⚓', '🌊', '🔥', '🍇', '🫒', '🏰', '👑', '🌻', '🐟', '🐐'] };
  /** očisti ime klana: bez znakova za HTML, bez višestrukih razmaka; vraća '' ako ne valja */
  const klanName = v => String(v == null ? '' : v).replace(/[<>&"'`\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, KLAN.nameMax);
  /** koliko novčića igrač (imanje f) danas još smije dobiti iz blagajne; broji se na imanju, pa promjena klana ne pomaže */
  const klanPayLeft = (f, day) => Math.max(0, KLAN.payDay - (f && f.kp && f.kp.d === day ? f.kp.c : 0));
  /** zašto se sad ne može ispaliti nuklearka (null ako može) */
  function nukeWhy(att, vic, now) {
    if (!att.vb || !(att.vb.nk > 0)) return 'Nemaš nuklearku. Kupi je u tvrđavi.';
    if (vic && vic.vb && vic.vb.nkt && now - vic.vb.nkt < NUKE.cd) return 'Ta tvrđava je nedavno već pogođena nuklearkom. Pokušaj sutra.';
    return null;
  }
  /** koliko se novčića može oteti (prije bitke, za izviđanje): sve iznad riznice × VB.loot, ograničeno razinom napadačeve tvrđave */
  const lootMax = (vic, att) => Math.min(TVR[vbLv(att)].maxLoot, Math.floor(Math.max(0, vic.c - TVR[vbLv(vic)].safe) * VB.loot));
  /** ugled: koliko napadač dobije (i branitelj izgubi) */
  const ugledDelta = (z, ua, ud) => z ? Math.max(4, Math.min(30, Math.round(6 + 5 * z + (ud - ua) / 25))) : -Math.max(3, Math.min(20, Math.round(6 + (ua - ud) / 30)));
  const vbRp = (vb, e) => { (vb.rp || (vb.rp = [])).unshift(e); if (vb.rp.length > VB.rpMax) vb.rp.length = VB.rpMax; };
  /** v2.50: početak napada na igrača. Odmah se broji (dnevni napadi, udarci po bazi, gubiš štit, nuklearka se troši),
   *  a ishod dolazi s attackEnd. Vraća { err } ili { ok, P } gdje je P sve što treba za bitku (preslika baze i vojske) */
  function attackStart(vic, vid, att, aid, now, day, osveta, nuke) {
    vbTick(att, now); vbTick(vic, now);
    const why = vbCheck(vic, vid, att, aid, now, day, osveta); if (why) return { err: why };
    const A = att.vb, V = vic.vb;
    if (nuke) { const nw = nukeWhy(att, vic, now); if (nw) return { err: nw }; A.nk--; V.nkt = now; }
    const D = vbDay(A, day); D.n++; D.to.push(vid);
    V.hit = { d: day, n: vbHits(V, day) + 1 };
    A.sh = 0; // tko napada, gubi svoj štit
    const snap = JSON.parse(JSON.stringify({ l: V.l, p: V.p, o: V.o || [], b: V.b || {}, tr: V.tr || {} }));
    return { ok: true, P: { snap, army: Object.assign({}, A.tr), n: vic.i2 || ISLE.max, nk: !!nuke, osveta: !!osveta } };
  }
  /** vojnici koji su pali u bitki više nisu u vojsci */
  const vbLose = (A, lost) => { for (const k in lost) { const n = Math.max(0, (A.tr[k] || 0) - lost[k]); if (n) A.tr[k] = n; else delete A.tr[k]; } };
  /** kraj napada na igrača: bitka iz popisa spuštanja dep do tika end, plijen i izvještaji obojici.
   *  vraća { ok, res, coins, items, du, xp, lvUp, defPay } */
  function attackEnd(vic, vid, vname, att, aid, aname, now, P, dep, end) {
    const A = att.vb, V = vic.vb, res = bkRun(P.snap, P.army, dep, end, P.nk, P.n), p = res.pct / 100;
    if (P.nk) res.nk = 1;
    vbLose(A, res.lost);
    // plijen: novčići iznad riznice i dio najvrjednijih stvari iz spremišta (ide u darove 🎁)
    const coins = res.pct ? Math.max(0, Math.min(vic.c, Math.round(lootMax(vic, att) * p))) : 0;
    const items = {};
    let left = Math.round(VB.items * p);
    const stock = Object.keys(vic.inv).filter(it => vic.inv[it] > 0 && !noSteal(it)).sort((a, b) => ITEMS[b].p - ITEMS[a].p);
    for (const it of stock) { if (left <= 0) break; const n = Math.min(left, Math.max(1, Math.floor(vic.inv[it] * 0.25))); if (vic.inv[it] < 2) continue; take(vic, { [it]: n }); items[it] = n; left -= n; }
    vic.c -= coins; att.c += coins;
    for (const it in items) { if (att.box.length < BOX_MAX + 5) att.box.push({ f: '⚔️ ' + vname, it, n: items[it] }); else put(att, it, items[it]); }
    const du = ugledDelta(res.z, A.u || 0, (V && V.u) || 0);
    const none = !Object.keys(res.sent).length; // nitko nije spušten: nema bitke, pa ni nagrade ni ugleda branitelju (dogovoreni prazni napadi)
    A.u = Math.max(0, (A.u || 0) + du); if (V && !none) V.u = Math.max(0, (V.u || 0) - du);
    if (V && res.pct >= 40) V.sh = Math.max(V.sh || 0, now + VB.shield); // v2.46 (Ivan): 6 h umjesto 8–14 h
    // obrana se isplati: ako napad nije uspio, branitelj dobije nagradu
    const defPay = res.z || !V || none ? 0 : 40 * V.l;
    vic.c += defPay;
    const xp = none ? 0 : 3 + 4 * res.z;
    vbRp(A, Object.assign({ t: now, a: 1, id: vid, n: String(vname).slice(0, 40), z: res.z, pct: res.pct, c: coins, it: items, lost: res.lost, du }, P.nk ? { nk: 1 } : {}));
    if (V) vbRp(V, Object.assign({ t: now, a: 0, id: aid, n: String(aname).slice(0, 40), z: res.z, pct: res.pct, c: coins, it: items, du: none ? 0 : -du, dp: defPay, rv: 0 }, P.nk ? { nk: 1 } : {}));
    if (P.osveta) { const r0 = (A.rp || []).find(r => !r.a && r.id === vid && !r.rv); if (r0) r0.rv = 1; }
    const lvUp = addXp(att, xp);
    return { ok: true, res, coins, items, du, xp, lvUp, defPay };
  }
  // 🏴‍☠️ gusarsko gnijezdo: vježba protiv izmišljene tvrđave (plijen su samo novčići i nitko ništa ne gubi)
  function npcBase(l, rnd) {
    l = Math.max(1, Math.min(5, l)); rnd = rnd || Math.random;
    const n = 10, x0 = ISLE.x, y0 = ISLE.y, cx = x0 + 4, cy = y0 + 4, o = [], used = new Set([`${cx},${cy}`, `${cx + 1},${cy}`, `${cx},${cy + 1}`, `${cx + 1},${cy + 1}`]);
    const put1 = (k, x, y, lv) => { const key = `${x},${y}`; if (used.has(key) || x < x0 || y < y0 || x >= x0 + n || y >= y0 + n) return false; used.add(key); o.push([k, x, y, lv]); return true; };
    // zidine u prsten oko tvrđave
    const r = l >= 3 ? 3 : l >= 2 ? 2 : 1, ring = []; // prsten oko tvrđave: viša razina, veći krug (unutra stanu i obrane)
    for (let x = cx - r; x <= cx + 1 + r; x++) ring.push([x, cy - r], [x, cy + 1 + r]); for (let y = cy - r + 1; y <= cy + r; y++) ring.push([cx - r, y], [cx + 1 + r, y]);
    ring.slice(0, DEF.zid.max[l]).forEach(([x, y]) => put1('zid', x, y, Math.max(1, l - (rnd() < 0.5 ? 1 : 0))));
    for (const k of ['kula', 'top', 'katapult', 'ulje', 'zamka']) {
      let m = Math.max(0, DEF[k].max[l] - (rnd() < 0.4 ? 1 : 0));
      for (let g = 0; m > 0 && g < 60; g++) if (put1(k, x0 + 1 + Math.floor(rnd() * (n - 2)), y0 + 1 + Math.floor(rnd() * (n - 2)), Math.max(1, l - (rnd() < 0.6 ? 1 : 0)))) m--;
    }
    const tr = {}; let sp = Math.round(TVR[l].cap * 0.4);
    const pool = Object.keys(TROOPS).filter(k => TROOPS[k].vl <= l && TROOPS[k].sp <= 4);
    for (let g = 0; sp > 0 && g < 40; g++) { const k = pool[Math.floor(rnd() * pool.length)]; if (TROOPS[k].sp > sp) continue; tr[k] = (tr[k] || 0) + 1; sp -= TROOPS[k].sp; }
    return { l, p: [cx, cy], o, tr, u: 0, b: {} };
  }
  const npcCoins = (l, pct) => Math.round((150 + 180 * l) * pct / 100);
  /** napad na gusare (vb = baza iz npcBase): početak (broji se u dnevne gusare) i kraj */
  function attackNpcStart(att, vb, now, day) {
    vbTick(att, now);
    if (!att.vb) return { err: 'Prvo izgradi tvrđavu na Školjiću.' };
    if (!armyCount(att.vb)) return { err: 'Nemaš vojske. Obuči vojnike u tvrđavi.' };
    const D = vbDay(att.vb, day);
    if (D.g >= VB.gusari) return { err: `Gusare možeš napasti ${VB.gusari} puta na dan. Dođi sutra!` };
    D.g++;
    return { ok: true, P: { snap: JSON.parse(JSON.stringify(vb)), army: Object.assign({}, att.vb.tr), n: 10, nk: false, npc: 1 } };
  }
  function attackNpcEnd(att, P, now, dep, end) {
    const res = bkRun(P.snap, P.army, dep, end, false, P.n);
    const coins = npcCoins(P.snap.l, res.pct);
    att.c += coins; vbLose(att.vb, res.lost);
    const xp = Object.keys(res.sent).length ? 2 + 3 * res.z : 0;
    vbRp(att.vb, { t: now, a: 1, npc: 1, n: 'Gusarsko gnijezdo', z: res.z, pct: res.pct, c: coins, it: {}, lost: res.lost, du: 0 });
    return { ok: true, res, coins, items: {}, du: 0, xp, lvUp: addXp(att, xp) };
  }
  /** dio baze koji vide drugi (bez vojske po vrstama, samo veličina posade) */
  const vbPublic = vb => vb ? { l: vb.l, p: vb.p, o: vb.o || [], b: Object.fromEntries(Object.keys(vb.b || {}).map(k => [k, { p: vb.b[k].p }])), u: vb.u || 0, sh: vb.sh || 0, n: armyCount(vb) } : null;
  const QMAX = 3;
  const LV_MAX = 40, LV_OLD = 30; // v2.52: do 40 (prije 30)
  const START = { c: 150, plots: 6, trees: 2, pens: 2, cap: 200 }; // v2.43.1 (prijedlog #46): početno spremište 200 (prije 160, još prije 100)
  const MAX = { plots: 106, trees: 34, pens: 40, capLv: 40 }; // v2.43.1: 40 proširenja (prije 20) // v2.33: +5 polja svakih 5 razina (prije 56)
  const CAP_STEP = 60; // v2.43.1: +60 po proširenju (prije 40)
  // ---------- kuća: nadogradnja za novčiće Stancije (prijedlog #37; od v2.24 ne za dukate) ----------
  // luck = šansa za duplu berbu / plodove / proizvod; find = šansa za vrećicu novčića; cap = dodatna mjesta u spremištu
  const HOUSE = [
    { n: 'Kamena kuća', e: '🏠', luck: 0.06, find: 0.02, cap: 0 },
    { n: 'Kuća s konobom', e: '🏡', lv: 4, c: 1200, luck: 0.10, find: 0.03, cap: 20 },
    { n: 'Kuća na kat', e: '🏘️', lv: 8, c: 3500, luck: 0.14, find: 0.04, cap: 60 },
    { n: 'Kaštel', e: '🏰', lv: 12, c: 8000, luck: 0.18, find: 0.05, cap: 120 },
    { n: 'Vila', e: '🏖️', lv: 33, c: 90000, luck: 0.21, find: 0.06, cap: 300 },
    { n: 'Dvorac', e: '👑', lv: 38, c: 220000, luck: 0.24, find: 0.07, cap: 600 },
  ];
  const houseOf = f => HOUSE[Math.min(HOUSE.length - 1, f.hl || 0)];
  const capOf = (lv, hl, skl) => START.cap + lv * CAP_STEP + HOUSE[Math.min(HOUSE.length - 1, hl || 0)].cap + (skl ? SKL[skl].cap : 0); // v2.21: veće spremište (prije 60 + 30 po proširenju)
  /** nadogradnja kuće za novčiće; vraća { err } ili { ok, msg } */
  /** ime imanja: bez kontrolnih znakova i < >, razmaci stisnuti, najviše NAME_MAX znakova */
  const NAME_MAX = 24;
  const farmName = s => Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f<>]/g, '').replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim();
  function houseUp(f) {
    const nx = HOUSE[(f.hl || 0) + 1];
    if (!nx) return { err: 'Kuća je već najveća.' };
    if (f.lv < nx.lv) return { err: `${nx.n} se otključava na razini ${nx.lv}.` };
    if (f.c < nx.c) return { err: `Za to treba ${nx.c} 🪙.` };
    const old = houseOf(f);
    f.c -= nx.c; f.hl = (f.hl || 0) + 1; f.cap += nx.cap - old.cap;
    return { ok: true, msg: `${nx.e} Sad imaš ${nx.n}! Sreća je ${Math.round(nx.luck * 100)} %, a spremište ${f.cap}.` };
  }
  // ---------- v2.32 (prijedlog #41): majstor i nadogradnje (malo kao u strateškim igrama) ----------
  // Majstor gradi jednu stvar odjednom (drugi majstor se kupuje). Najviša razina svega ovisi o kući (kao glavna zgrada).
  // Radionica (razine 1–5): radi brže i ima veći red. Skladište (zgrada 2 × 2, razine 1–5): puno više mjesta.
  // Obrambeni zid (razine 1–5): sam otjera dio nepodopština susjeda, uvijek, bez odmora.
  const B_SPEED = [1, 1, 0.85, 0.72, 0.6, 0.5, 0.43, 0.37];          // po razini radionice: koliki dio vremena treba
  const B_UPTIME = [0, 0, 5, 20, 60, 120, 240, 360];               // minute nadogradnje na tu razinu
  // v2.43.1 (prijedlog #46): skladište daje puno više mjesta i ima razine 6–8 (traže kaštel i razinu igrača lv)
  const SKL = [{ cap: 0 }, { cap: 120, c: 600, m: 2 }, { cap: 280, c: 1500, m: 10 }, { cap: 500, c: 3000, m: 30 }, { cap: 800, c: 5500, m: 60 }, { cap: 1200, c: 9000, m: 120 },
    { cap: 1700, c: 14000, m: 180, lv: 15 }, { cap: 2300, c: 20000, m: 240, lv: 18 }, { cap: 3000, c: 28000, m: 300, lv: 21 }];
  const ZID = [{ b: 0 }, { b: 0.08, c: 300, m: 2 }, { b: 0.16, c: 900, m: 10 }, { b: 0.24, c: 2000, m: 30 }, { b: 0.32, c: 4000, m: 60 }, { b: 0.4, c: 7000, m: 120 }];
  const UP = { max: 5, bld: 7, skl: 4, zid: 5, bun: 6, luk: 7, mj: { lv: 10, c: 3000 } }; // od koje razine igrača: skladište, zid, bunar, lučica, drugi majstor
  // v2.33 (prijedlog #43): 💧 cisterna (usjevi posađeni poslije rastu brže) i ⚓ lučica (više mamaca, brže se obnavljaju)
  const BUNAR = [{ g: 0 }, { g: 0.05, c: 400, m: 2 }, { g: 0.1, c: 1200, m: 10 }, { g: 0.15, c: 2600, m: 30 }, { g: 0.2, c: 4800, m: 60 }, { g: 0.25, c: 8000, m: 120 }];
  const LUKA = [{ b: 0, r: 1 }, { b: 2, r: 0.9, c: 500, m: 2 }, { b: 4, r: 0.8, c: 1400, m: 10 }, { b: 6, r: 0.7, c: 3000, m: 30 }, { b: 8, r: 0.6, c: 5500, m: 60 }, { b: 10, r: 0.5, c: 9000, m: 120 }];
  // jednostavne nadogradnje bez zgrade na karti: ključ → [tablica, polje u imanju, od razine]
  const UPS_PLAIN = { z: ['ZID', 'zid', 'zid'], n: ['BUNAR', 'bun', 'bun'], l: ['LUKA', 'luk', 'luk'] };
  // v2.35 (Ivan): sve je postalo prebrzo → sva vremena ~35 % dulja (usjevi, stabla, životinje, radionice, gradnja)
  const SLOW = 1.35;
  // brzi usjevi (ispod 10 min) na 5 sekundi točno, da i mrkva i pšenica stvarno budu sporije (1 min → 1 min 20 s)
  for (const k in CROPS) CROPS[k].m = CROPS[k].m < 10 ? Math.round(CROPS[k].m * SLOW * 12) / 12 : Math.round(CROPS[k].m * SLOW);
  for (const k in ANIMALS) ANIMALS[k].m = Math.max(5, Math.round(ANIMALS[k].m * SLOW));
  for (const k in TREES) TREES[k].h = Math.max(0.25, Math.round(TREES[k].h * SLOW * 4) / 4);
  for (const k in RECIPES) RECIPES[k].m = Math.max(2, Math.round(RECIPES[k].m * SLOW));
  for (let i = 0; i < B_UPTIME.length; i++) B_UPTIME[i] = Math.round(B_UPTIME[i] * SLOW);
  for (const T of [SKL, ZID, BUNAR, LUKA]) for (const r of T) if (r.m) r.m = Math.round(r.m * SLOW);
  const upMax = f => Math.min(UP.max, 2 + (f.hl || 0)); // kamena kuća 2, konoba 3, kat 4, kaštel 5
  const bldMax = f => Math.min(UP.bld, 2 + (f.hl || 0)); // v2.52: radionice idu do ★7 (vila 6, dvorac 7)
  const bLv = b => (b && b.l) || 1;
  const bSpeed = b => B_SPEED[bLv(b)];
  const qMaxOf = b => QMAX + (bLv(b) >= 3 ? 1 : 0) + (bLv(b) >= 5 ? 1 : 0) + (bLv(b) >= 7 ? 1 : 0);
  const bUpCost = (k, l) => Math.round(BUILDINGS[k].c * 0.6 * (Math.min(l, 5) - 1)) + (l === 6 ? 20000 : l >= 7 ? 45000 : 0);
  const builders = f => 1 + (f.mj || 0);
  const upsOf = f => f.ups || [];
  /** što nadogradnja k ('b:<radionica>', 's' skladište, 'z' zid) traži za sljedeću razinu → { l, c, m (min), lock?, max? } */
  function upInfo(f, k) {
    if (k === 'v') { // 🏯 tvrđava (v2.40): razine 1–5, svaka traži razinu igrača
      if (!f.vb) return null;
      const l = f.vb.l + 1;
      if (l > TVR.length - 1) return { l: f.vb.l, max: true };
      return { l, c: TVR[l].c, m: TV_UPTIME[l], lock: f.lv < TVR[l].lv ? `razina ${TVR[l].lv}` : null };
    }
    if (k === 's' || UPS_PLAIN[k]) {
      const T = { s: SKL, z: ZID, n: BUNAR, l: LUKA }[k], cur = f[k === 's' ? 'skl' : UPS_PLAIN[k][1]] || 0, l = cur + 1;
      let need = k === 's' ? UP.skl : UP[UPS_PLAIN[k][2]];
      if (l > (k === 's' ? SKL.length - 1 : UP.max)) return { l: cur, max: true };
      if (l > UP.max) need = Math.max(need, T[l].lv || 0); // skladište 6–8: treba kaštel i višu razinu igrača
      return { l, c: T[l].c, m: T[l].m, lock: f.lv < need ? `razina ${need}` : Math.min(l, UP.max) > upMax(f) ? 'veća kuća' : null };
    }
    const bk = k.slice(2), b = f.bld[bk];
    if (!b || !BUILDINGS[bk]) return null;
    const l = bLv(b) + 1;
    if (l > UP.bld) return { l: l - 1, max: true };
    return { l, c: bUpCost(bk, l), m: B_UPTIME[l], lock: l > bldMax(f) ? 'veća kuća' : null };
  }
  // završi gotove nadogradnje (zove tick i nepodopština)
  function upTick(f, now) {
    if (!f.ups || !f.ups.length) return;
    // v2.45.3: gotove po redu završetka, da f.upd ostane poredan po t (inače je zadnji t manji od nekog ranijeg
    // i obavijest "Gotovo" za taj raniji iskače stalno; npr. dva majstora, oba gotova dok igrač nije bio tu)
    f.ups.sort((a, b) => a.e - b.e);
    f.ups = f.ups.filter(u => {
      if (now < u.e) return true;
      if (u.k === 's') { f.cap += SKL[u.l].cap - SKL[u.l - 1].cap; f.skl = u.l; }
      else if (u.k === 'v') { if (f.vb) f.vb.l = u.l; }
      else if (UPS_PLAIN[u.k]) f[UPS_PLAIN[u.k][1]] = u.l;
      else { const b = f.bld[u.k.slice(2)]; if (b) b.l = u.l; }
      (f.upd || (f.upd = [])).push({ k: u.k, l: u.l, t: u.e }); if (f.upd.length > 5) f.upd.shift();
      return false;
    });
  }
  const upName = k => k === 'r' ? 'Arena' : k === 'v' ? 'Tvrđava' : k === 's' ? 'Skladište' : k === 'z' ? 'Obrambeni zid' : k === 'n' ? 'Cisterna' : k === 'l' ? 'Lučica' : (BUILDINGS[k.slice(2)] || { n: '' }).n;
  const WATER = 0.25;        // susjed zalije: usjev raste 25 % brže
  const HELP_DAY = 5;        // koliko polja jedan susjed smije zaliti jednom imanju na dan
  const HELP_PAY = { c: 3, xp: 1 }; // nagrada susjedu za svako zalijevanje
  const GIFT_RCV = 10, BOX_MAX = 20; // darova na dan i najviše neotvorenih
  const ORDERS = 3, ORDER_WAIT = 3 * MIN, ORDER_SKIP_WAIT = 10 * MIN;
  // v2.26 (Ivan): još dva mjesta za narudžbe, kupuju se novčićima Stancije (f.os = koliko je kupljeno)
  const ORDER_SLOTS = [{ lv: 8, c: 1500 }, { lv: 15, c: 5000 }];
  const ordersOf = f => ORDERS + Math.min(ORDER_SLOTS.length, f.os || 0);
  // v2.27 (Ivan): posebne narudžbe: ribarnica kupuje ribu s pecanja, a zoološki vrt traži divlju životinju koju trebaš uhvatiti
  const SPECIAL = { r: { lv: 3, wait: 3 * MIN }, w: { lv: 2, wait: 3 * MIN } };
  const spTier = L => L < 6 ? 1 : L < 10 ? 2 : L < 16 ? 3 : 4; // najrjeđa razina koju posebna narudžba smije tražiti
  function makeSpecial(f, k, rnd) {
    const mt = spTier(f.lv);
    if (k === 'r') {
      const pool = FISH.filter(x => ITEMS[x].r <= mt), need = {};
      const kinds = f.lv >= 8 && rnd() < 0.4 ? 2 : 1;
      for (let g = 0; Object.keys(need).length < kinds && g < 20; g++) {
        const it = pickW(pool, x => RARITY[ITEMS[x].r].w, rnd); if (need[it]) continue;
        const r = ITEMS[it].r; need[it] = r === 0 ? 2 + Math.floor(rnd() * 3) : r === 1 ? 1 + Math.floor(rnd() * 2) : 1;
      }
      const val = Object.keys(need).reduce((a, it) => a + need[it] * ITEMS[it].p, 0);
      return { id: ++f.oseq, k, need, c: Math.round(val * 3.5 + 40), xp: Math.max(4, Math.round(val / 4)) }; // v2.29: više (prije × 2,2 + 20)
    }
    const w = pickW(Object.keys(WILD).filter(x => WILD[x].r <= mt), x => RARITY[WILD[x].r].sw, rnd), r = WILD[w].r;
    return { id: ++f.oseq, k, w, c: Math.round(wildCoins(w, r) * 4 + 80), xp: RARITY[r].xp * 3 }; // v2.29: više (prije × 2,5 + 30)
  }
  function specialTick(f, now, rnd) {
    if (!f.sp) f.sp = [];
    for (const k of ['r', 'w']) if (f.lv >= SPECIAL[k].lv && !f.sp.some(o => o.k === k)) f.sp.push({ id: ++f.oseq, k, wait: 0 });
    for (let i = 0; i < f.sp.length; i++) { const o = f.sp[i]; if (o.wait != null && now >= o.wait) f.sp[i] = makeSpecial(f, o.k, rnd); }
  }
  const LEVEL_DUK = 25;      // dukati za svaku novu razinu (vidi server); do v2.24 bilo je 10
  const LEVEL_DUK_OLD = 10;
  const lvCoins = L => 50 * L;  // novčići za novu razinu (do v2.24: 20 · L)
  const DAILY = L => 30 + 10 * L; // dnevni bonus kad prvi put u danu otvoriš imanje
  const LOG_MAX = 20;

  // ukupno iskustva potrebno za razinu L
  // v2.52: razine 31–40 su puno teže (30 → 31 treba 6000, a 39 → 40 gotovo 30.000)
  const xpOld = L => L <= 1 ? 0 : Math.round(15 * (L - 1) * (L - 1) + 15 * (L - 1));
  const xpAt = L => { if (L <= LV_OLD) return xpOld(L); const n = L - LV_OLD; return xpOld(LV_OLD) + 6000 * n + 1300 * n * (n - 1); };
  /** svo skupljeno iskustvo za ljestvicu (xo = višak skupljen dok je razina 30 bila najviša) */
  const xpAll = f => (f.xp || 0) + (f.xo || 0);
  const levelOf = xp => { let L = 1; while (L < LV_MAX && xp >= xpAt(L + 1)) L++; return L; };
  const cropMs = k => CROPS[k].m * MIN;
  // propadanje: zreli usjev čeka barem 12 sati (ili 3 × vrijeme rasta), pa uvene
  const wiltMs = k => Math.max(12 * H, 3 * cropMs(k));
  // ---------- vrijeme (prijedlog #40): nasumično, isto za sve ----------
  // kiša: dok pada, usjevi rastu RAIN puta brže (v2.29; prije samo ono posađeno po kiši); sunce: stabla daju +1 plod; oblačno: ništa posebno
  const WEATHER = { sunce: { n: 'Sunčano', e: '☀️', d: 'stabla daju plod više' }, kisa: { n: 'Kiša', e: '🌧️', d: 'usjevi rastu brže' }, oblak: { n: 'Oblačno', e: '⛅', d: 'mirno vrijeme' },
    // v2.30 (Ivan): bura, magla i rijetka tuča
    bura: { n: 'Bura', e: '💨', d: 'mlin melje više, usjevi rastu sporije' },
    magla: { n: 'Magla', e: '🌫️', d: 'divljač se lakše hvata' },
    tuca: { n: 'Tuča', e: '🧊', d: 'može uništiti usjeve (mreža štiti)' },
    // v2.55 (Ivan): zimska mećava, samo do kraja ožujka 2027. (vidi SNOW)
    mecava: { n: 'Mećava', e: '🌨️', d: 'sve raste i radi upola sporije' } };
  // 🧪 gnojivo (v2.29, Ivan): usjev koji raste treba FERT manje vremena; cijena ovisi o sjemenu
  const FERT = 0.4, fertCost = k => Math.max(5, Math.round(CROPS[k].c * 0.6));
  const RAIN = 1.5, W_BLOCK = 12 * H, W_MIN = 30 * MIN, W_MAX = 4 * H;
  const W_KINDS = [['kisa', 0.2], ['sunce', 0.42], ['oblak', 0.22], ['bura', 0.08], ['magla', 0.06], ['tuca', 0.015]], W_RAIN_MAX = 2 * H;
  const W_LEN_MAX = { kisa: W_RAIN_MAX, magla: 2 * H, bura: 3 * H, tuca: 45 * MIN }; // najdulje trajanje
  // 🌨️ mećava: pada samo u ovom razdoblju, a poslije se sama ugasi. Granice su na početku bloka od 12 h, da se
  // vrijeme koje je već prošlo (i usjevi koji su po njemu rasli) ne promijeni unatrag.
  // slow = brzina usjeva, stabala, životinja, radionica i majstora dok traje; melt = koliko se snijeg topi (samo izgled)
  const SNOW = { from: Date.UTC(2026, 11, 26, 0), to: Date.UTC(2027, 2, 31, 12), w: 0.12, slow: 0.5, max: 2 * H, fall: 10 * MIN, melt: 90 * MIN };
  W_LEN_MAX.mecava = SNOW.max;
  const snowSeason = now => now >= SNOW.from && now < SNOW.to;
  const GROW_RATE = { kisa: 1.5, bura: 0.85, mecava: SNOW.slow }; // brzina rasta usjeva po vremenu (ostalo 1)
  const HAIL = { part: 0.25, max: 4, guard: 0.6 }; // tuča uništi četvrtinu usjeva (najviše 4); mreža je otjera u 60 % slučajeva, pa se odmara
  // ❄️ mraz (Ivan): svaka mećava smrzne dio usjeva koji još rastu; zreli su sigurni. Blaže od tuče jer je mećava češća
  const FROST = { part: 0.15, max: 3 };
  let fixedW = null; // samo za testove: stalno isto vrijeme
  const hash = n => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x = (x ^ (x >>> 13)) >>> 0; return (x % 100000) / 100000; };
  // v2.25.2: vrijeme traje nasumično (30 min – 4 h) i ne zna se unaprijed kad će se promijeniti; isto za sve igrače.
  // Svaki blok od 12 h podijeli se na nasumične odsječke; vrsta se bira 30 % kiša, 45 % sunce, 25 % oblačno, i nikad ista dvaput zaredom.
  const wCache = new Map(); // blok -> odsječci [{ k, s, e }]; crtanje i rast ih traže stalno
  function wBlock(b) {
    let segs = wCache.get(b);
    if (segs) return segs;
    segs = [];
    const be = (b + 1) * W_BLOCK, kinds = snowSeason(b * W_BLOCK) ? W_KINDS.concat([['mecava', SNOW.w]]) : W_KINDS;
    let t = b * W_BLOCK, i = 0, prev = 'kisa'; // blok nikad ne počinje kišom, pa se kiše dvaju blokova ne spajaju
    while (t < be) {
      const h1 = hash(b * 1009 + i * 2 + 11), h2 = hash(b * 1013 + i * 2 + 17);
      let len = W_MIN + Math.round(h1 * h1 * (W_MAX - W_MIN) / MIN) * MIN; // kraći odsječci češći
      // v2.29: kiše je manje (oko 20 %) i traje najviše 2 h; nikad ista vrsta dvaput zaredom (bez prednosti za kišu)
      const ks = kinds.filter(x => x[0] !== prev && (i || x[0] !== 'mecava')), tot = ks.reduce((a, x) => a + x[1], 0); // ni mećava ne počinje blok
      let x2 = h2 * tot, k = ks[ks.length - 1][0];
      for (const [kk, w] of ks) { x2 -= w; if (x2 < 0) { k = kk; break; } }
      if (W_LEN_MAX[k]) len = Math.min(len, W_LEN_MAX[k]);
      const e = Math.min(be, be - (t + len) < W_MIN && (!W_LEN_MAX[k] || be - t <= W_LEN_MAX[k]) ? be : t + len); // bez kratkih ostataka na kraju bloka
      segs.push({ k, s: t, e });
      t = e; prev = k; i++;
    }
    if (wCache.size > 200) wCache.clear();
    wCache.set(b, segs);
    return segs;
  }
  function weatherAt(now) {
    if (fixedW) return { k: fixedW, end: now + H };
    const w = wBlock(Math.floor(now / W_BLOCK)).find(x => now < x.e);
    return { k: w.k, end: w.e };
  }
  /** koliko je snijega na tlu (0–1), samo za prikaz: napada na početku mećave, a poslije se polako topi */
  function snowAt(now) {
    if (fixedW) return fixedW === 'mecava' ? 1 : 0;
    if (now < SNOW.from || now >= SNOW.to + SNOW.melt) return 0;
    const b = Math.floor(now / W_BLOCK);
    let c = 0;
    for (const w of wBlock(b - 1).concat(wBlock(b))) {
      if (w.k !== 'mecava' || now < w.s) continue;
      const top = Math.min(1, (Math.min(now, w.e) - w.s) / SNOW.fall);
      c = Math.max(c, now < w.e ? top : top * (1 - (now - w.e) / SNOW.melt));
    }
    return c;
  }
  // stabla, životinje, radionice i majstori usporava samo mećava (usjeve i ostalo vrijeme, vidi readyAt)
  const noSnow = (a, b) => !fixedW && (b <= SNOW.from || a >= SNOW.to);
  /** kad je gotov posao koji počne u t i bez mećave traje ms */
  function slowEnd(t, ms) {
    if (noSnow(t, t + ms)) return t + ms;
    for (let i = 0; i < 1000; i++) {
      const w = weatherAt(t), r = w.k === 'mecava' ? SNOW.slow : 1, span = Math.max(1, w.end - t);
      if (span * r >= ms) return Math.round(t + ms / r);
      ms -= span * r; t = w.end;
    }
    return Math.round(t + ms);
  }
  /** obrnuto: koliko je posla napravljeno između a i b */
  function slowWork(a, b) {
    if (noSnow(a, b)) return b - a;
    let ms = 0;
    for (let i = 0; i < 1000 && a < b; i++) { const w = weatherAt(a), e = Math.min(b, Math.max(a + 1, w.end)); ms += (e - a) * (w.k === 'mecava' ? SNOW.slow : 1); a = e; }
    return ms;
  }
  // kad je usjev zreo: rast se zbraja po odsječcima vremena, a dok pada kiša raste RAIN puta brže
  function readyAt(p) {
    let need = cropMs(p.c) * (1 - (p.w ? WATER : 0) - (p.g ? FERT : 0) - (p.b ? BUNAR[p.b].g : 0)), t = p.t;
    for (let i = 0; i < 60; i++) {
      const w = weatherAt(t), r = GROW_RATE[w.k] || 1, span = Math.max(1, w.end - t);
      if (span * r >= need) return Math.round(t + need / r);
      need -= span * r; t = w.end;
    }
    return Math.round(t + need);
  }
  const plotState = (p, now) => p && p.r ? 'ruin' : !p || !p.c ? 'empty' : now < readyAt(p) ? 'grow' : now < readyAt(p) + wiltMs(p.c) ? 'ready' : 'wilt';
  const treeReady = tr => slowEnd(tr.t, TREES[tr.k].h * H);
  const penReady = pn => { const a = ANIMALS[pn.k]; return a.f && !pn.t ? 0 : slowEnd(pn.t, a.m * MIN); }; // 0 = gladna
  // koliko mjesta smiješ imati na razini L
  const over30 = L => Math.max(0, L - LV_OLD); // v2.52: iznad 30 po jedno mjesto više na svakoj razini
  const plotsMax = L => Math.min(86, START.plots + 2 * (L - 1) + PLOT5 * Math.floor(L / 5)) + over30(L) + PLOT5 * Math.floor(over30(L) / 5);
  const treesMax = L => L < 4 ? 0 : Math.min(24, START.trees + (L - 4)) + over30(L);
  const pensMax = L => L < 2 ? 0 : Math.min(30, START.pens + 2 * (L - 2)) + over30(L); // v2.25.8: 2 nova mjesta po razini (prije 1)
  // cijena sljedećeg mjesta
  const plotCost = n => Math.min(600, 20 + 10 * Math.max(0, n - START.plots)); // v2.33: najviše 600 (polja ima više) // v2.27 (Ivan): puno jeftinije (prije 30 · 1,17ⁿ, kasnije i preko 10.000)
  const treeSlotCost = n => Math.round(200 * Math.pow(1.35, n - START.trees));
  const penCost = n => Math.round(150 * Math.pow(1.35, n - START.pens));
  const capCost = lv => Math.round(100 * Math.pow(lv + 1, 1.5));
  // ---------- 🏪 tržnica (v2.35.2, Ivan): što više prodaješ istu stvar, to manje vrijedi; cijena se polako vraća ----------
  // mkCap = koliko komada tržnica "proguta" dok cijena ne padne na najnižu; za MARKET.rec se potpuno oporavi
  // v2.38 (Ivan): blaže — tržnica proguta više komada, cijena ne pada ispod 50 % i vrati se za najviše 4,5 h (prije 20 % i 9 h)
  // v2.44 (Ivan): jedna berba svih tvojih polja / stabala / životinja tržnica uvijek plati punom cijenom (free),
  // pada tek višak (drop komada od 100 % do 50 %); oporavak traje otprilike koliko raste usjev (najmanje 1 h)
  const MARKET = { base: 60, full: 400, min: 0.5, rec: 3 * H, recMin: 1 * H, grow: 0.6 };
  const mkCap = it => Math.round(MARKET.base + MARKET.full / ITEMS[it].p); // mrkva ~117, pšenica 193, lubenica 64 komada
  /** koliko tržnica plaća punom cijenom (free), na koliko komada se cijena spusti do najniže (drop) i za koliko se sve oporavi (rec) */
  function mkSrc(f, it) {
    let n = 0, ms = 0;
    if (CROPS[it]) { n += (f.plots || []).length * CROPS[it].y; ms = CROPS[it].m * MIN * MARKET.grow; } // gnojivo/kiša skrate rast
    for (const t of f.trees || []) if (t && TREES[t.k] && TREES[t.k].it === it) { n += TREES[t.k].y; ms = Math.max(ms, TREES[t.k].h * H); }
    for (const a of f.pens || []) if (a && ANIMALS[a.k] && ANIMALS[a.k].it === it) { n += ANIMALS[a.k].y; ms = Math.max(ms, ANIMALS[a.k].m * MIN); }
    return n ? { free: n, drop: Math.max(n, mkCap(it)), rec: Math.max(MARKET.recMin, ms) } : { free: 0, drop: mkCap(it), rec: MARKET.rec };
  }
  function mkSat(f, it, now, q) { const m = f.mk && f.mk[it]; if (!m) return 0; q = q || mkSrc(f, it); return Math.max(0, m.s - (q.free + q.drop) * (now - m.t) / q.rec); }
  const mkMul = (q, s) => s < q.free ? 1 : Math.max(MARKET.min, 1 - (1 - MARKET.min) * (s - q.free) / q.drop);
  /** trenutni dio pune cijene (0,5–1) */
  const priceMul = (f, it, now) => { const q = mkSrc(f, it); return mkMul(q, mkSat(f, it, now, q)); };
  /** koliko još komada sada ide po punoj cijeni */
  const mkFullLeft = (f, it, now) => { const q = mkSrc(f, it); return Math.max(0, Math.ceil(q.free - mkSat(f, it, now, q))); };
  /** koliko se dobije za n komada sada (svaki sljedeći komad iznad pune berbe je malo jeftiniji) */
  function sellValue(f, it, n, now) { const q = mkSrc(f, it); let s = mkSat(f, it, now, q), c = 0; for (let i = 0; i < n; i++, s++) c += ITEMS[it].p * mkMul(q, s); return Math.max(n ? 1 : 0, Math.round(c)); }
  const invCount = f => Object.values(f.inv).reduce((a, b) => a + b, 0);
  const has = (f, need, k) => Object.keys(need).every(it => (f.inv[it] || 0) >= need[it] * (k || 1));
  const take = (f, need) => { for (const it in need) { f.inv[it] -= need[it]; if (!f.inv[it]) delete f.inv[it]; } };
  const put = (f, it, n) => { f.inv[it] = (f.inv[it] || 0) + n; };
  const fmtNeed = need => Object.keys(need).map(it => need[it] + ' ' + ITEMS[it].e).join(' + ');

  function newFarm(now) {
    const f = { v: 1, lvr: 1, xv: 1, c: START.c, xp: 0, lv: 1, cap: START.cap, capLv: 0, plots: [], trees: [], pens: [], bld: {}, inv: {}, ord: [], oseq: 0, help: null, gift: null, box: [], log: [], st: { h: 0, o: 0, s: 0 }, at: now };
    for (let i = 0; i < START.plots; i++) f.plots.push({});
    // prva dva polja već imaju pšenicu (da se odmah vidi kako ide)
    f.plots[0] = { c: 'psenica', t: now - cropMs('psenica') }; f.plots[1] = { c: 'psenica', t: now - cropMs('psenica') / 2 };
    migrate(f);
    f.pos.d = [['cempres', 1, 4], ['cempres', 1, 6], ['staza', 3, 2], ['staza', 3, 3], ['cvijece', 0, 2]];
    return f;
  }

  // ---------- karta ----------
  const SIZE = { p: [1, 1], t: [1, 1], a: [1, 1], d: [1, 1], b: [2, 2], h: [2, 2], s: [2, 2], v: [2, 2], o: [1, 1], k: [2, 2], n: [3, 3], q: [3, 3], j: [3, 3], m: [3, 3], g: [2, 2] };
  // svi zauzeti komadi: [{ w (vrsta), i, x, y, sw, sh }]
  function objects(f) {
    const P = f.pos, out = [];
    P.p.forEach((q, i) => out.push({ w: 'p', i, x: q[0], y: q[1], sw: 1, sh: 1 }));
    P.t.forEach((q, i) => out.push({ w: 't', i, x: q[0], y: q[1], sw: 1, sh: 1 }));
    P.a.forEach((q, i) => out.push({ w: 'a', i, x: q[0], y: q[1], sw: 1, sh: 1 }));
    P.d.forEach((q, i) => out.push({ w: 'd', i, k: q[0], x: q[1], y: q[2], sw: 1, sh: 1 }));
    for (const k in P.b) out.push({ w: 'b', i: k, x: P.b[k][0], y: P.b[k][1], sw: 2, sh: 2 });
    if (P.h) out.push({ w: 'h', i: 0, x: P.h[0], y: P.h[1], sw: 2, sh: 2 });
    if (P.s) out.push({ w: 's', i: 0, x: P.s[0], y: P.s[1], sw: 2, sh: 2 }); // v2.32 skladište
    if (f.vb && f.vb.p) { out.push({ w: 'v', i: 0, x: f.vb.p[0], y: f.vb.p[1], sw: 2, sh: 2 }); (f.vb.o || []).forEach((q, i) => out.push({ w: 'o', i, k: q[0], x: q[1], y: q[2], sw: 1, sh: 1 })); for (const k in f.vb.b || {}) out.push({ w: 'k', i: k, x: f.vb.b[k].p[0], y: f.vb.b[k].p[1], sw: 2, sh: 2 }); } // v2.40 tvrđava i obrane
    if (f.i3) { out.push({ w: 'r', i: 0, x: ARENA_AT[0], y: ARENA_AT[1], sw: 4, sh: 4 }); out.push({ w: 'u', i: 0, x: PORT_AT[0], y: PORT_AT[1], sw: 2, sh: 2 }); } // v2.52 Arena i luka na Brijunu
    if (f.sf) for (const k in f.sf.z) out.push({ w: 'n', i: k, x: f.sf.z[k].p[0], y: f.sf.z[k].p[1], sw: 3, sh: 3 }); // v2.53 safari
    for (const k in BRG) if (f[k]) out.push({ w: BRG[k].w, i: 0, x: f[k].p[0], y: f[k].p[1], sw: 3, sh: 3 }); // v2.54 kamenolom, iskopine, muzej
    if (f.gr) { f.gr.r.forEach((q, i) => out.push({ w: 'c', i, x: q[0], y: q[1], sw: 1, sh: 1 })); for (const k in f.gr.b) out.push({ w: 'g', i: k, k: f.gr.b[k].k, x: f.gr.b[k].p[0], y: f.gr.b[k].p[1], sw: 2, sh: 2 }); } // v2.61 grad
    return out;
  }
  // je li pravokutnik slobodan (ign = komad koji se premješta)
  function fits(f, x, y, sw, sh, ign) {
    if (!(Number.isInteger(x) && Number.isInteger(y))) return false;
    if (!lands(f).some(([lx, ly, n]) => x >= lx && y >= ly && x + sw <= lx + n && y + sh <= ly + n)) return false; // cijelo na jednom otoku
    for (const o of objects(f)) {
      if (ign && o.w === ign.w && o.i === ign.i) continue;
      if (x < o.x + o.sw && o.x < x + sw && y < o.y + o.sh && o.y < y + sh) return false;
    }
    return true;
  }
  // prvo slobodno mjesto (za staru imanja i automatski raspored)
  function freeSpot(f, sw, sh, from) {
    const [fx, fy] = from || [0, 0];
    for (let y = fy; y < f.land; y++) for (let x = (y === fy ? fx : 0); x < f.land; x++) if (fits(f, x, y, sw, sh)) return [x, y];
    for (let y = 0; y < f.land; y++) for (let x = 0; x < f.land; x++) if (fits(f, x, y, sw, sh)) return [x, y];
    for (const [bx, by, bn] of lands(f).slice(f.i2 ? 2 : 1)) for (let y = by; y < by + bn; y++) for (let x = bx; x < bx + bn; x++) if (fits(f, x, y, sw, sh)) return [x, y];
    if (f.i2) for (let y = ISLE.y; y < ISLE.y + f.i2; y++) for (let x = ISLE.x; x < ISLE.x + f.i2; x++) if (fits(f, x, y, sw, sh)) return [x, y];
    return null;
  }
  /** imanja iz prve verzije (bez karte) dobiju raspored; vraća true ako je nešto promijenjeno */
  function migrate(f) {
    let ch = false;
    // v2.52: nove razine kreću od 30 za sve; iskustvo skupljeno preko granice ostaje zapisano za ljestvicu
    if (!f.xv) { f.xv = 1; ch = true; if (f.lv >= LV_OLD && f.xp > xpAt(LV_OLD)) { f.xo = f.xp - xpAt(LV_OLD); f.xp = xpAt(LV_OLD); } }
    if (f.cap < capOf(f.capLv || 0, f.hl, f.skl)) { f.cap = capOf(f.capLv || 0, f.hl, f.skl); ch = true; } // starija imanja dobiju veće spremište
    if (f.lv && freePlots(f)) ch = true; // v2.33: besplatna polja i za već prijeđene razine
    if (f.pos && f.land) return ch;
    f.land = LAND.start;
    f.trees = (f.trees || []).filter(Boolean);
    f.pens = (f.pens || []).filter(Boolean);
    f.pos = { p: [], t: [], a: [], b: {}, d: [], h: [1, 1] };
    const grow = () => { if (f.land < LAND.max) f.land += LAND.step; };
    const place = (sw, sh, from) => { let s = freeSpot(f, sw, sh, from); while (!s && f.land < LAND.max) { grow(); s = freeSpot(f, sw, sh, from); } return s || [0, 0]; };
    // polja u redovima po 6, desno od kuće
    f.plots.forEach((_, i) => { f.pos.p.push(place(1, 1, [4 + (i % 6), 1 + Math.floor(i / 6)])); });
    f.trees.forEach(() => f.pos.t.push(place(1, 1, [1, 8])));
    f.pens.forEach(() => f.pos.a.push(place(1, 1, [7, 8])));
    for (const k in f.bld) f.pos.b[k] = place(2, 2, [1, 10]);
    return true;
  }

  // dodaj iskustvo; vraća broj novih razina
  function addXp(f, n) {
    const old = f.lv;
    f.xp += n;
    f.lv = levelOf(f.xp);
    if (f.lv > old) freePlots(f);
    if (f.lv > old) { for (let L = old + 1; L <= f.lv; L++) { f.c += lvCoins(L); const top = Object.keys(CROPS).filter(k => CROPS[k].lv <= L).pop(); if (f.box.length < BOX_MAX) f.box.push({ it: top, n: 4 + Math.floor(L / 3) }); } }
    return f.lv - old;
  }

  // ---------- narudžbe ----------
  // što igrač na razini L može proizvesti (za narudžbe)
  function producible(L) {
    const out = [];
    for (const k in CROPS) if (CROPS[k].lv <= L) out.push(k);
    for (const k in TREES) if (TREES[k].lv + 1 <= L) out.push(TREES[k].it);
    for (const k in ANIMALS) if (ANIMALS[k].lv + 1 <= L && !out.includes(ANIMALS[k].it)) out.push(ANIMALS[k].it);
    for (const k in RECIPES) if (RECIPES[k].lv + 1 <= L) out.push(k);
    return out;
  }
  function makeOrder(f, rnd) {
    const pool = producible(f.lv);
    const kinds = Math.min(pool.length, 1 + Math.floor(rnd() * Math.min(3, 1 + f.lv / 4)));
    const need = {};
    let val = 0;
    // novije (skuplje) stvari češće
    const pick = () => pool[Math.min(pool.length - 1, Math.floor(Math.pow(rnd(), 0.7) * pool.length))];
    for (let g = 0; Object.keys(need).length < kinds && g < 20; g++) {
      const it = pick(); if (need[it]) continue;
      const p = ITEMS[it].p;
      const n = Math.max(1, Math.round((2 + rnd() * (3 + f.lv / 3)) * Math.min(1, 20 / p)));
      need[it] = n; val += n * p;
    }
    return { id: ++f.oseq, need, c: Math.round(val * 1.9 + 10), xp: Math.max(2, Math.round(val / 7)) };
  }
  function tick(f, now, rnd) {
    rnd = rnd || Math.random;
    while (f.ord.length < ordersOf(f)) f.ord.push({ id: ++f.oseq, wait: 0 });
    for (let i = 0; i < f.ord.length; i++) { const o = f.ord[i]; if (o.wait != null && now >= o.wait) f.ord[i] = makeOrder(f, rnd); }
    wildTick(f, now, rnd);
    specialTick(f, now, rnd);
    hailTick(f, now, rnd);
    upTick(f, now);
    arTick(f, now); sfTick(f, now, rnd); muzTick(f, now); tuTick(f, now, rnd); grTick(f, now);
    selTick(f, now);
    vbTick(f, now);
  }
  // 🧊 tuča i ❄️ mećava: svaka koja je počela nakon zadnje provjere (f.hz) jednom pogodi imanje
  function hailTick(f, now, rnd) {
    if (fixedW && fixedW !== 'tuca') { f.hz = now; return; }
    if (!f.hz || now - f.hz > 2 * 24 * H) { f.hz = now; return; } // bez tuče unatrag za stara imanja
    let t = f.hz;
    for (let i = 0; i < 200 && t < now; i++) {
      const w = weatherAt(t), start = t;
      if (w.k === 'tuca' && start > f.hz) hailHit(f, start, rnd);
      if (w.k === 'mecava' && start > f.hz) frostHit(f, start, rnd);
      t = fixedW ? now : w.end;
    }
    f.hz = now;
  }
  function frostHit(f, at, rnd) {
    const idx = f.plots.map((p, i) => i).filter(i => plotState(f.plots[i], at) === 'grow');
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const hit = idx.slice(0, Math.min(FROST.max, Math.ceil(idx.length * FROST.part)));
    if (!hit.length) return;
    for (const i of hit) f.plots[i] = { r: 'm' };
    f.hx = { t: at, n: hit.length, m: 1 };
    f.log.push({ t: at, n: '', a: 'mraz', k: hit.length }); if (f.log.length > LOG_MAX) f.log.splice(0, f.log.length - LOG_MAX);
  }
  function hailHit(f, at, rnd) {
    const guard = f.pos && f.pos.d.some(d => d[0] === 'mreza') && guardReady(f, 'mreza', at);
    if (guard && rnd() < HAIL.guard) { guardRest(f, 'mreza', at); f.hx = { t: at, n: 0, g: 1 }; f.log.push({ t: at, n: '', a: 'h', k: 0 }); if (f.log.length > LOG_MAX) f.log.splice(0, f.log.length - LOG_MAX); return; }
    const idx = f.plots.map((p, i) => i).filter(i => { const s = plotState(f.plots[i], at); return s === 'grow' || s === 'ready'; });
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const hit = idx.slice(0, Math.min(HAIL.max, Math.ceil(idx.length * HAIL.part)));
    for (const i of hit) f.plots[i] = { r: 't' };
    f.hx = { t: at, n: hit.length };
    if (hit.length) { f.log.push({ t: at, n: '', a: 'h', k: hit.length }); if (f.log.length > LOG_MAX) f.log.splice(0, f.log.length - LOG_MAX); }
  }

  // ---------- radionice ----------
  // poslovi u redu: gotovi su oni kojima je e <= now
  function bldJobs(b, now) { return b.q.map(j => ({ r: j.r, e: j.e, done: now >= j.e })); }

  /** Radnja vlasnika na svom imanju. a = { type, ... }; vraća { err } ili { ok, msg?, lvUp?, got? } */
  function act(f, a, now, rnd) {
    rnd = rnd || Math.random;
    const L = f.lv;
    sfTick(f, now, rnd); muzTick(f, now); // zarada parka i muzeja obračuna se prije nego što se nešto promijeni
    const idxs = v => (Array.isArray(v) ? v : [v]).map(x => Math.floor(+x)).filter((x, i, arr) => Number.isInteger(x) && arr.indexOf(x) === i);
    let xp = 0, lucky = 0, found = 0;
    // 🍀 sreća: ponekad dupli urod i vrećica novčića (veća kuća = više sreće)
    const luck = (it, y, got) => {
      const H0 = houseOf(f);
      if (rnd() < H0.luck + arLuck(f) && invCount(f) + y <= f.cap) { put(f, it, y); got[it] = (got[it] || 0) + y; lucky++; }
      if (rnd() < H0.find) { const c = Math.round((10 + rnd() * 30) * (1 + 0.5 * (f.hl || 0))); f.c += c; found += c; }
    };
    const done = (msg, got) => {
      const lvUp = xp ? addXp(f, xp) : 0;
      const lm = [lucky ? `🍀 Sreća! Dupli urod ×${lucky}.` : '', found ? `💰 Našao/la si vrećicu s ${found} 🪙!` : ''].filter(Boolean).join(' ');
      return { ok: true, msg: [msg, lm].filter(Boolean).join(' ') || null, lvUp, got, luck: lucky || found ? { n: lucky, c: found } : undefined };
    };
    switch (a && a.type) {
      case 'plant': {
        const cr = CROPS[a.c];
        if (!cr) return { err: 'Nepoznat usjev.' };
        if (cr.lv > L) return { err: `${ITEMS[a.c].n} se otključava na razini ${cr.lv}.` };
        const list = idxs(a.i).filter(i => f.plots[i] && !f.plots[i].c && !f.plots[i].r);
        if (!list.length) return { err: 'Nema praznog polja.' };
        let n = 0;
        for (const i of list) { if (f.c < cr.c) break; f.c -= cr.c; f.plots[i] = f.bun ? { c: a.c, t: now, b: f.bun } : { c: a.c, t: now }; n++; }
        if (!n) return { err: 'Nemaš dovoljno novčića za sjeme.' };
        return done(n < list.length ? `Posađeno ${n} (nema više novčića).` : null);
      }
      case 'fert': {
        const list = idxs(a.i).filter(i => f.plots[i] && f.plots[i].c && !f.plots[i].g && plotState(f.plots[i], now) === 'grow');
        if (!list.length) return { err: 'Nema usjeva koji rastu bez gnojiva.' };
        let n = 0, c = 0;
        for (const i of list) { const k = fertCost(f.plots[i].c); if (f.c < k) break; f.c -= k; c += k; f.plots[i].g = 1; n++; }
        if (!n) return { err: 'Nemaš dovoljno novčića za gnojivo.' };
        return done(`🧪 Pognojeno ${n} ${n === 1 ? 'polje' : 'polja'} (−${c} 🪙), raste brže!${n < list.length ? ' Za ostala nema novčića.' : ''}`);
      }
      case 'harvest': {
        const list = idxs(a.i).filter(i => f.plots[i] && f.plots[i].c);
        const got = {}; let full = false, wilted = 0;
        for (const i of list) {
          const p = f.plots[i], s = plotState(p, now);
          if (s === 'wilt') { f.plots[i] = {}; wilted++; continue; }
          if (s !== 'ready') continue;
          const cr = CROPS[p.c];
          if (invCount(f) + cr.y > f.cap) { full = true; continue; }
          put(f, p.c, cr.y); got[p.c] = (got[p.c] || 0) + cr.y; xp += cr.xp; f.st.h++;
          f.plots[i] = {};
          luck(p.c, cr.y, got);
        }
        if (!Object.keys(got).length && !wilted) return { err: full ? 'Spremište je puno! Prodaj nešto ili ga proširi.' : 'Ništa još nije zrelo.' };
        return done(full ? 'Spremište je puno, dio je ostao na polju.' : wilted && !Object.keys(got).length ? 'Uvenulo je očišćeno.' : null, got);
      }
      case 'clear': {
        const i = Math.floor(+a.i), p = f.plots[i];
        if (p && p.r) { f.plots[i] = {}; return done('Polje je opet uređeno. 🧹'); }
        if (!p || !p.c) return { err: 'Polje je već prazno.' };
        f.plots[i] = {};
        return done(plotState(p, now) === 'wilt' ? null : 'Usjev je iskopan.');
      }
      case 'buyPlot': {
        const n = f.plots.length, x = a.x, y = a.y;
        if (n >= plotsMax(L)) return { err: n >= MAX.plots ? 'Imaš najviše polja.' : `Novo polje možeš kupiti na razini ${L + 1}.` };
        if (!fits(f, x, y, 1, 1)) return { err: 'Tu nema mjesta.' };
        const free = (f.fp || 0) > 0, cost = free ? 0 : plotCost(n);
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.plots.push({}); f.pos.p.push([x, y]);
        if (free) f.fp--;
        return done(free ? `🎁 Besplatno polje!${f.fp ? ` Još ${f.fp} besplatnih.` : ''}` : null);
      }
      case 'deco': {
        const D = DECOS[a.k];
        if (!D) return { err: 'Nepoznat ukras.' };
        if (D.lv > L) return { err: `${D.n} se otključava na razini ${D.lv}.` };
        if (f.pos.d.length >= DECO_MAX) return { err: `Imaš najviše ukrasa i kuća (${DECO_MAX}). Makni neki u ✋ Uredi.` };
        if (!fits(f, a.x, a.y, 1, 1)) return { err: 'Tu nema mjesta.' };
        if (f.c < D.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= D.c; f.pos.d.push([a.k, a.x, a.y]);
        return done();
      }
      case 'move': {
        const w = a.what, sz = SIZE[w];
        if (!sz) return { err: 'Krivo.' };
        const i = w === 'b' || w === 'k' || w === 'n' || w === 'g' ? String(a.i) : Math.floor(+a.i);
        if ((w === 'b' && !own(f.pos.b, i)) || (w === 'k' && !(f.vb && own(f.vb.b, i))) || (w === 'n' && !(f.sf && own(f.sf.z, i))) || (w === 'g' && !(f.gr && own(f.gr.b, i)))) return { err: 'Toga više nema.' };
        const G = brgOf(w), cur = G ? f[G] && f[G].p : w === 'g' ? f.gr.b[i].p : w === 'n' ? f.sf.z[i].p : w === 'h' ? f.pos.h : w === 's' ? f.pos.s : w === 'b' ? f.pos.b[i] : w === 'd' ? f.pos.d[i] : w === 'v' ? f.vb && f.vb.p : w === 'o' ? f.vb && f.vb.o && f.vb.o[i] : w === 'k' ? f.vb && f.vb.b && f.vb.b[a.i] && f.vb.b[a.i].p : f.pos[w][i];
        if (!cur) return { err: 'Toga više nema.' };
        if (!fits(f, a.x, a.y, sz[0], sz[1], { w, i: G || w === 'h' || w === 's' || w === 'v' ? 0 : i })) return { err: 'Tu nema mjesta.' };
        if ((w === 'v' || w === 'o' || w === 'k') && !onIsleRect(a.x, a.y, sz[0], sz[1])) return { err: 'Vojne zgrade stoje samo na Školjiću.' };
        if ((G || w === 'n') && !onBrijunRect(a.x, a.y, 3, 3)) return { err: 'To može stajati samo na Brijunu.' };
        if (w === 'g' && !onNovi(a.x, a.y, 2, 2)) return { err: 'Gradske zgrade stoje samo u Novigradu.' };
        if (G) f[G].p = [a.x, a.y];
        else if (w === 'g') f.gr.b[i].p = [a.x, a.y];
        else if (w === 'n') f.sf.z[i].p = [a.x, a.y];
        else if (w === 'h') f.pos.h = [a.x, a.y];
        else if (w === 'v') f.vb.p = [a.x, a.y];
        else if (w === 'k') f.vb.b[i].p = [a.x, a.y];
        else if (w === 'o') { cur[1] = a.x; cur[2] = a.y; }
        else if (w === 's') f.pos.s = [a.x, a.y];
        else if (w === 'b') f.pos.b[i] = [a.x, a.y];
        else if (w === 'd') { cur[1] = a.x; cur[2] = a.y; }
        else f.pos[w][i] = [a.x, a.y];
        return done();
      }
      // ---------- 🏘️ selo (v2.34) ----------
      case 'porez': {
        if (L < SELO.lv) return { err: `Selo se otvara na razini ${SELO.lv}.` };
        const S = selOf(f), c = Math.floor(S.b || 0);
        if (c < 1) return { err: 'Blagajna je prazna. Porez se skuplja svaki sat.' };
        f.c += c; f.sel.b -= c;
        return done(`🏛️ Skupljen porez: +${c} 🪙`);
      }
      case 'tax': {
        if (L < SELO.lv || !f.sel) return { err: `Selo se otvara na razini ${SELO.lv}.` };
        if (!TAX[a.k]) return { err: 'Krivo.' };
        f.sel.x = a.k;
        return done(`Porez je sad ${TAX[a.k].n.toLowerCase()}.`);
      }
      case 'law': {
        if (L < SELO.lv || !f.sel) return { err: `Selo se otvara na razini ${SELO.lv}.` };
        const Lw = a.k ? LAWS[a.k] : null, S = f.sel;
        if (a.k && !Lw) return { err: 'Krivo.' };
        if (Lw && rankOf(S.n) < Lw.r) return { err: `${Lw.n}: vijeće to može izglasati tek kad imaš ${RANKS[Lw.r].n.toLowerCase()} (${RANKS[Lw.r].p} stanovnika).` };
        if (S.z === (a.k || null)) return { err: 'Taj zakon već vrijedi.' };
        if (S.zt && now < S.zt + SELO.cd) return { err: 'Vijeće se opet sastaje za ' + Math.ceil((S.zt + SELO.cd - now) / H) + ' h.' };
        S.z = a.k || null; S.zt = now;
        return done(Lw ? `🏛️ Vijeće je izglasalo: ${Lw.e} ${Lw.n}!` : '🏛️ Zakon je ukinut.');
      }
      case 'opskrba': {
        // hrana iz spremišta u seoske zalihe (vrijednost = prodajna cijena)
        if (L < SELO.lv || !f.sel) return { err: `Selo se otvara na razini ${SELO.lv}.` };
        const it = a.it, I0 = ITEMS[it], n = Math.max(1, Math.floor(+a.n) || 1);
        if (!I0 || !(f.inv[it] > 0)) return { err: 'Nemaš toga.' };
        if (it.startsWith('m_')) return { err: 'To je građa, ne hrana.' };
        if ((f.inv[it] || 0) < n) return { err: 'Nemaš toliko.' };
        const room = supplyMax(f) - f.sel.s;
        if (room < 1) return { err: 'Zalihe su pune.' };
        const k = Math.min(n, Math.ceil(room / I0.p)); // zadnji komad smije malo preliti
        take(f, { [it]: k }); f.sel.s += k * I0.p; xp += Math.ceil(k * I0.p / 40);
        return done(`🧺 Selu je dano ${k} × ${I0.e} ${I0.n}. Zalihe: ${Math.floor(f.sel.s)} / ${supplyMax(f)}.`);
      }
      case 'isle': {
        // 🏝️ Školjić: kupnja (f.i2 = 0 → ISLE.start) pa proširenja
        const n = f.i2 || 0;
        if (n >= ISLE.max) return { err: 'Školjić je već sav tvoj.' };
        const need = isleLv(n), cost = isleCost(n);
        if (L < need) return { err: n ? `Školjić možeš proširiti na razini ${need}.` : `Školjić se otvara na razini ${need}.` };
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.i2 = n ? n + ISLE.step : ISLE.start;
        return done(n ? `🏝️ Školjić je proširen na ${f.i2} × ${f.i2}!` : '🏝️ Školjić je tvoj! Preko mosta imaš novu zemlju za polja, stabla i zgrade.');
      }
      // ---------- 🏛️ Brijun: otok, Arena i brodovi (v2.52) ----------
      case 'brijun': {
        const n = f.i3 || 0;
        if (n >= BRIJUN.max) return { err: 'Brijun je već sav tvoj.' };
        const need = brijunLv(n), cost = brijunCost(n);
        if (L < need) return { err: n ? `Brijun možeš proširiti na razini ${need}.` : `Brijun se otvara na razini ${need}.` };
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.i3 = n ? n + BRIJUN.step : BRIJUN.start;
        if (!n) { f.ar = { l: 0, c: 0, g: {}, e: 0 }; f.br = { v: [null] }; xp += 300; }
        return done(n ? `🏝️ Brijun je proširen na ${f.i3} × ${f.i3}!` : '🏝️ Brijun je tvoj! Čekaju te stara rimska Arena, luka s prvim brodom i prvi turisti.');
      }
      case 'arena': { // prilog za fazu koja je na redu: { c } novčići ili { it, n } roba
        const A = f.ar, P = arNext(f);
        if (!A) return { err: 'Arena je na otoku Brijunu: prvo ga kupi.' };
        if (!P) return { err: 'Arena je već obnovljena.' };
        if (A.e) return { err: 'Radovi su u tijeku. Pričekaj da završe.' };
        const l = A.l + 1;
        if (L < arLv(l)) return { err: `${P.n}: treba razina ${arLv(l)}.` };
        if (a.it != null) {
          const it = String(a.it), want = own(P.need, it) ? P.need[it] - (A.g[it] || 0) : 0, n = Math.min(want, f.inv[it] || 0, Math.floor(+a.n) || 0);
          if (want <= 0) return { err: 'To za ovu fazu više ne treba.' };
          if (!(n > 0)) return { err: `Nemaš: ${ITEMS[it].e} ${ITEMS[it].n}.` };
          take(f, { [it]: n }); A.g[it] = (A.g[it] || 0) + n; xp += Math.round(n * ITEMS[it].p / 5);
        } else {
          const want = P.c - A.c, n = Math.min(want, f.c, Math.floor(+a.c) || 0);
          if (want <= 0) return { err: 'Novčići za ovu fazu su skupljeni.' };
          if (!(n > 0)) return { err: 'Nemaš dovoljno novčića.' };
          f.c -= n; A.c += n; xp += Math.floor(n / 100);
        }
        if (A.c < P.c || Object.keys(P.need).some(it => (A.g[it] || 0) < P.need[it])) return done();
        A.c = 0; A.g = {}; A.e = now + P.h * H;
        return done(`🏛️ Sve je skupljeno! Radovi počinju: ${P.n}. Gotovo za ${P.h} h.`);
      }
      // ---------- 🦓 safari park (v2.53) ----------
      case 'nastamba': {
        const k = String(a.k), Z = SAFARI[k];
        if (!Z) return { err: 'Nepoznata životinja.' };
        if (!f.i3) return { err: 'Safari park je na otoku Brijunu: prvo ga kupi.' };
        if (f.sf && own(f.sf.z, k)) return { err: 'Tu nastambu već imaš.' };
        if (L < Z.lv) return { err: `${Z.n}: treba razina ${Z.lv}.` };
        if (f.c < Z.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!fits(f, a.x, a.y, 3, 3) || !onBrijunRect(a.x, a.y, 3, 3)) return { err: 'Nastamba treba 3 × 3 slobodna mjesta na Brijunu.' };
        f.c -= Z.c; if (!f.sf) f.sf = { t: now, c: 0, al: {}, z: {} };
        f.sf.z[k] = { p: [a.x, a.y], v: [0], g: now + SF.feed * H, b: null }; sfNew(f, k, 0); xp += Math.round(Z.c / 100);
        return done(`${Z.e} ${Z.n} je u safari parku! Dok je životinja sita, posjetitelji plaćaju ulaznice.`);
      }
      case 'safKupi': {
        const k = String(a.k), Z = f.sf && own(f.sf.z, k) ? f.sf.z[k] : null;
        if (!Z) return { err: 'Nemaš tu nastambu.' };
        const c = sfBuy(k, Z.v.length);
        if (Z.v.length >= SF.max) return { err: 'Nastamba je puna.' };
        if (f.c < c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= c; Z.v.push(0); xp += Math.round(c / 100);
        return done(`${SAFARI[k].e} Nova životinja je stigla!`);
      }
      case 'safHrani': { // { k } jedna nastamba ili bez k: sve za koje ima hrane
        if (!f.sf) return { err: 'Još nemaš safari park.' };
        const ks = a.k != null ? (own(f.sf.z, String(a.k)) ? [String(a.k)] : []) : Object.keys(f.sf.z);
        let n = 0, miss = '';
        for (const k of ks) {
          const Z = f.sf.z[k], left = (Z.g || 0) - now;
          if (left > SF.feed * H / 2) continue; // sita je još bar pola vremena
          const q = sfFood(k, Z.v.length);
          if (!has(f, q)) { miss = fmtNeed(q); continue; }
          take(f, q); Z.g = Math.max(now, Z.g || 0) + SF.feed * H; n++; xp += Math.round(SAFARI[k].a * Z.v.length / 4);
        }
        if (!n) return { err: miss ? 'Nedostaje: ' + miss : 'Životinje su još site.' };
        return done(miss ? 'Nahranjeno, ali za neke životinje nema hrane.' : '🥕 Životinje su site i posjetitelji dolaze!');
      }
      case 'safBlagajna': {
        const c = Math.floor((f.sf && f.sf.c) || 0);
        if (c < 1) return { err: 'Blagajna safari parka je prazna.' };
        f.sf.c -= c; f.c += c;
        return done(`🎟️ Ulaznice: +${c} 🪙`);
      }
      case 'safPar': {
        const k = String(a.k), Z = f.sf && own(f.sf.z, k) ? f.sf.z[k] : null;
        if (!Z) return { err: 'Nemaš tu nastambu.' };
        if (Z.b) return { err: 'Mladunče je već na putu.' };
        if (Z.v.length < 2) return { err: 'Za mladunče trebaju dvije životinje.' };
        if (!(Z.g > now)) return { err: 'Životinje su gladne: prvo ih nahrani.' };
        const q = sfFood(k, 2);
        if (!has(f, q)) return { err: 'Nedostaje: ' + fmtNeed(q) };
        take(f, q); Z.b = { e: now + SAFARI[k].h * H, v: null };
        return done(`🍼 Mladunče stiže za ${SAFARI[k].h} h.`);
      }
      case 'safMlado': { // { k, keep } zadrži ili prodaj; u punoj nastambi zadržano mijenja najobičniju životinju, a ona se proda
        const k = String(a.k), Z = f.sf && own(f.sf.z, k) ? f.sf.z[k] : null;
        if (!Z || !Z.b) return { err: 'Nema mladunčeta.' };
        if (now < Z.b.e || Z.b.v == null) return { err: 'Mladunče još nije stiglo.' };
        const v = Z.b.v; let sold = v;
        if (a.keep) {
          sold = -1;
          if (Z.v.length >= SF.max) { const mn = Math.min(...Z.v); if (mn >= v) return { err: 'Nastamba je puna, a sve su životinje barem jednako rijetke. Mladunče možeš prodati.' }; Z.v.splice(Z.v.indexOf(mn), 1); sold = mn; }
          Z.v.push(v);
        }
        const nw = sfNew(f, k, v), c = sold < 0 ? 0 : sfSell(k, sold);
        f.c += c; Z.b = null; xp += SAFARI[k].a * 2;
        return done(`${SAFARI[k].e} ${a.keep ? 'Mladunče ostaje u parku' : 'Mladunče je prodano'} (${BOJE[v].n} boja)${c ? `: +${c} 🪙` : '.'}${nw ? ` 📖 Novo u albumu! +${nw} 🪙` : ''}`);
      }
      // ---------- 🏙️ grad na Novigradu (v2.61) ----------
      case 'novigrad': {
        const n = f.i4 || 0;
        if (n >= NOVI.max) return { err: 'Novigrad je već sav tvoj.' };
        const need = noviLv(n), cost = noviCost(n);
        if (L < need) return { err: n ? `Novigrad možeš proširiti na razini ${need}.` : `Novigrad se otvara na razini ${need}.` };
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.i4 = n ? n + NOVI.step : NOVI.start;
        if (!n) { const x = NOVI.x + 4, y = NOVI.y + 4; f.gr = { t: now, n: 0, z: 0, c: 0, q: 1, r: [0, 1, 2, 3].map(i => [x - 1 + i, y + 2]), b: { 1: { k: 'vijecnica', p: [x, y], l: 1, e: 0 } } }; xp += 200; }
        return done(n ? `🏙️ Novigrad je proširen na ${f.i4} × ${f.i4}!` : '🏙️ Novigrad je tvoj! Vijećnica već stoji: uz cestu izgradi prve kuće.');
      }
      case 'grCesta': {
        if (!f.gr) return { err: 'Prvo kupi otok Novigrad.' };
        if (f.gr.r.length >= GR.roads) return { err: 'Imaš najviše cesta.' };
        if (!fits(f, a.x, a.y, 1, 1) || !onNovi(a.x, a.y)) return { err: 'Cesta ide na slobodno polje u Novigradu.' };
        if (f.c < GR.road) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= GR.road; f.gr.r.push([a.x, a.y]);
        return done();
      }
      case 'grGradi': {
        const k = String(a.k), B = GRAD[k];
        if (!f.gr) return { err: 'Prvo kupi otok Novigrad.' };
        if (!B || B.v === 'h') return { err: 'Nepoznata zgrada.' };
        if (f.gr.z < B.z) return { err: `${B.n}: grad prvo mora postati ${GRSTUP[B.z].n}.` };
        if (grCount(f, k) >= grMax(f, k)) return { err: f.gr.z < GRSTUP.length - 1 ? 'Za još takvih zgrada grad mora narasti.' : 'Imaš najviše takvih zgrada.' };
        if (f.c < B.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!fits(f, a.x, a.y, 2, 2) || !onNovi(a.x, a.y, 2, 2)) return { err: 'Treba 2 × 2 slobodna mjesta u Novigradu.' };
        f.c -= B.c; const id = ++f.gr.q; f.gr.b[id] = Object.assign({ k, p: [a.x, a.y], l: 1, e: 0 }, B.v === 's' ? { s: {}, c: 0, a: 0 } : {}); xp += Math.round(B.c / 100);
        return done(`${B.e} ${B.n}: izgrađeno!${grNet(f).b.has(String(id)) ? '' : ' Spoji je cestom s vijećnicom.'}`);
      }
      case 'grUp': {
        const id = String(a.id), b = f.gr && own(f.gr.b, id) ? f.gr.b[id] : null;
        if (!b) return { err: 'Te zgrade više nema.' };
        if (b.e) return { err: 'Radovi su već u tijeku.' };
        const N = grNet(f), U = grUpInfo(f, b, N);
        if (!U) return { err: 'Već je na najvišoj razini.' };
        if (U.lock) return { err: `Grad prvo mora postati ${U.lock}.` };
        if (!N.b.has(id)) return { err: 'Prvo je spoji cestom s vijećnicom.' };
        if (U.miss.length) return { err: 'U blizini nedostaje: ' + U.miss.map(k => GRAD[k].n).join(', ') };
        if (f.c < U.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!has(f, U.need)) return { err: 'Nedostaje: ' + fmtNeed(U.need) };
        f.c -= U.c; take(f, U.need); b.e = now + U.m * MIN; xp += Math.round(U.c / 100);
        return done('👷 Radovi su krenuli!');
      }
      case 'grPuni': { // roba s farme na police trgovine
        const id = String(a.id), b = f.gr && own(f.gr.b, id) ? f.gr.b[id] : null, it = String(a.it);
        if (!b || !b.s) return { err: 'Te trgovine više nema.' };
        if (!own(RECIPES, it) || !grItems(b.k).includes(it)) return { err: 'To se ovdje ne prodaje.' };
        const n = Math.min(Math.floor(+a.n) || 0, f.inv[it] || 0, GRSHOP[b.l].hold - grStock(b));
        if (!(n > 0)) return { err: grStock(b) >= GRSHOP[b.l].hold ? 'Police su pune.' : 'Nemaš te robe.' };
        take(f, { [it]: n }); b.s[it] = (b.s[it] || 0) + n;
        return done();
      }
      case 'grUzmi': {
        const c = grCash(f);
        if (c < 1) return { err: 'Gradska blagajna je prazna.' };
        f.gr.c -= Math.floor(f.gr.c); for (const b of Object.values(f.gr.b)) if (b.c) b.c -= Math.floor(b.c);
        f.c += c; xp += Math.min(100, Math.round(c / 100));
        return done(`🏙️ Gradska blagajna: +${c} 🪙`);
      }
      // ---------- 🧳 turisti na Brijunu (v2.59) ----------
      case 'tuDaj': case 'tuNasao': case 'tuVodi': case 'tuGotov': case 'tuOtpravi': {
        const T = f.tu, g = T && T.g.find(q => q.id === +a.id);
        if (!g) return { err: 'Taj turist je već otišao.' };
        if (a.type === 'tuOtpravi') {
          if (g.e) return { err: 'Turist je na obilasku.' };
          tuOut(f, g, now, TUR.skip);
          return done('👋 Turist je otišao. Uskoro stiže novi.');
        }
        if (a.type === 'tuVodi') {
          if (!['s', 'a', 'm', 'j'].includes(g.w)) return { err: 'Taj turist ne traži obilazak.' };
          if (g.e) return { err: 'Obilazak je već krenuo.' };
          const y = tuWhy(f, g, now); if (y) return { err: y };
          g.e = now + TUR.tour;
          return done('🚩 Obilazak je krenuo!');
        }
        if (a.type === 'tuDaj') {
          if (g.w !== 'r') return { err: 'Taj turist ne traži robu.' };
          if (!has(f, g.need)) return { err: 'Nedostaje: ' + fmtNeed(g.need) };
          take(f, g.need);
        } else if (a.type === 'tuNasao') {
          if (g.w !== 'i') return { err: 'Taj turist nije ništa izgubio.' };
          if (+a.x !== g.x || +a.y !== g.y) return { err: 'Tu nema ničega.' };
        } else if (!g.e || now < g.e) return { err: 'Obilazak još nije gotov.' };
        const z0 = tuStars(f), c = tuPay(f, g);
        f.c += c; xp += g.xp; T.n++; T.b += TIPOVI[g.k].b; tuOut(f, g, now);
        const z = tuStars(f); let up = '';
        if (z > z0) { f.c += TUR.gift[z]; put(f, 'm_mramor', 2 * z); up = ` ⭐ Brijun sad ima ${z} od 5 zvjezdica! Nagrada: +${TUR.gift[z]} 🪙 i +${2 * z} ${ITEMS.m_mramor.e}`; }
        return done(`${TIPOVI[g.k].e} Turist je zadovoljan: +${c} 🪙${up}`);
      }
      // ---------- ⛏️ kamenolom, iskopine i muzej (v2.54) ----------
      case 'gradiB': {
        const k = String(a.k), B = own(BRG, k) ? BRG[k] : null;
        if (!B) return { err: 'Nepoznata zgrada.' };
        if (!f.i3) return { err: `${B.n}: prvo kupi otok Brijun.` };
        if (f[k]) return { err: 'To već imaš.' };
        if (L < B.lv) return { err: `${B.n}: treba razina ${B.lv}.` };
        if (f.c < B.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!has(f, B.need)) return { err: 'Nedostaje: ' + fmtNeed(B.need) };
        if (!fits(f, a.x, a.y, 3, 3) || !onBrijunRect(a.x, a.y, 3, 3)) return { err: 'Treba 3 × 3 slobodna mjesta na Brijunu.' };
        f.c -= B.c; take(f, B.need); xp += Math.round(B.c / 100);
        if (k === 'kam') f.kam = { p: [a.x, a.y], l: 1, j: null };
        else if (k === 'isk') { f.isk = { p: [a.x, a.y], n: 0, s: ISK.max, t: now }; f.art = f.art || {}; iskNew(f, rnd); }
        else f.muz = { p: [a.x, a.y], l: 1, t: now, c: 0 };
        return done(`${B.e} ${B.n}: izgrađeno!`);
      }
      case 'smjena': {
        const S = SMJENE[a.k];
        if (!f.kam) return { err: 'Još nemaš kamenolom.' };
        if (!S) return { err: 'Nepoznata smjena.' };
        if (f.kam.j) return { err: now < f.kam.j.e ? 'Radnici već kopaju.' : 'Prvo pokupi kamen.' };
        if (!has(f, S.need)) return { err: 'Nedostaje: ' + fmtNeed(S.need) };
        take(f, S.need); f.kam.j = Object.assign({ k: a.k, e: now + S.h * H }, kamY(f, a.k));
        return done(`⛏️ Radnici su krenuli na posao. Gotovo za ${S.h} h.`);
      }
      case 'kamUzmi': {
        const J = f.kam && f.kam.j;
        if (!J || now < J.e) return { err: 'Još nema kamena za skupiti.' };
        if (invCount(f) + J.y + J.m > f.cap) return { err: 'Spremište je puno!' };
        const got = { m_kamen: J.y }; put(f, 'm_kamen', J.y); if (J.m) { put(f, 'm_mramor', J.m); got.m_mramor = J.m; }
        f.kam.j = null; xp += J.y * 8;
        return done('', got);
      }
      case 'kamUp': case 'muzUp': {
        const M = a.type === 'muzUp', o = M ? f.muz : f.kam, U = o && (M ? MUZ[o.l + 1] : kamUp(o.l));
        if (!o) return { err: 'To još nemaš.' };
        if (!U) return { err: 'Već je na najvišoj razini.' };
        if (f.c < U.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!has(f, U.need)) return { err: 'Nedostaje: ' + fmtNeed(U.need) };
        f.c -= U.c; take(f, U.need); o.l++; xp += Math.round(U.c / 100);
        return done(`${M ? '🖼️ Muzej' : '⛏️ Kamenolom'} je sad na razini ${o.l}!`);
      }
      case 'kopaj': { // { i } jedno polje nalazišta
        const S = f.isk, i = +a.i;
        if (!S) return { err: 'Još nemaš iskopine.' };
        if (!Number.isInteger(i) || i < 0 || i >= S.g.length || S.g[i] != null) return { err: 'Tu je već iskopano.' };
        iskSet(f, now);
        if (S.s < 1) return { err: 'Nemaš više lopatica. Nova stiže svakih 30 min.' };
        if (S.h.x[i] === 'k' && invCount(f) >= f.cap) return { err: 'Spremište je puno!' };
        S.s--; xp += 6;
        const A = S.h.a.find(q => q.c.includes(i));
        if (!A) {
          const x = S.h.x[i]; S.g[i] = x || 0;
          if (x === 'c') { const c = 40 + Math.floor(rnd() * 80); f.c += c; return done(`🪙 +${c}`); }
          if (x === 'k') { put(f, 'm_kamen', 1); return done('', { m_kamen: 1 }); }
          return done();
        }
        S.g[i] = A.k;
        if (A.c.some(q => S.g[q] == null)) return done();
        const D = ART[A.k], nw = !f.art[A.k]; f.art[A.k] = (f.art[A.k] || 0) + 1; xp += 40 * (D.i + 1);
        const all = S.h.a.every(q => q.c.every(p => S.g[p] != null));
        return done(`${D.e} ${D.n}!${nw ? ' 📖 Novo u zbirci!' : ' Imaš duplikat za prodaju.'}${nw && artFull(f, D.z) ? ` Zbirka ${ZB[D.z].n} je potpuna: ${ZB[D.z].b}.` : ''}${all ? ' Sve je pronađeno!' : ''}`);
      }
      case 'nalaziste': { // novo nalazište: besplatno kad je sve pronađeno, inače stoji kamen
        const S = f.isk;
        if (!S) return { err: 'Još nemaš iskopine.' };
        if (!S.h.a.every(q => q.c.every(p => S.g[p] != null))) { if (!has(f, ISK.skip)) return { err: 'Nedostaje: ' + fmtNeed(ISK.skip) }; take(f, ISK.skip); }
        iskNew(f, rnd);
        return done('🏺 Novo nalazište je spremno.');
      }
      case 'lopatice': {
        if (!f.isk) return { err: 'Još nemaš iskopine.' };
        iskSet(f, now);
        if (f.isk.s + ISK.toolN > ISK.max) return { err: 'Imaš dovoljno lopatica.' };
        if (!has(f, ISK.tool)) return { err: 'Nedostaje: ' + fmtNeed(ISK.tool) };
        take(f, ISK.tool); f.isk.s += ISK.toolN;
        return done(`⛏️ +${ISK.toolN} lopatice`);
      }
      case 'artProdaj': {
        const c = artDup(f);
        if (!c) return { err: 'Nemaš duplikata.' };
        for (const k in f.art) if (f.art[k] > 1) f.art[k] = 1;
        f.c += c;
        return done(`Duplikati su prodani: +${c} 🪙`);
      }
      case 'muzBlagajna': {
        const c = f.muz ? Math.floor(f.muz.c) : 0;
        if (c < 1) return { err: 'Blagajna muzeja je prazna.' };
        f.muz.c -= c; f.c += c;
        return done(`🖼️ Muzej: +${c} 🪙`);
      }
      case 'priredba': {
        const A = f.ar, E = EVENTS[a.k];
        if (!E) return { err: 'Nepoznata priredba.' };
        if (!arHas(f, E.al)) return { err: `${E.n}: prvo obnovi Arenu do faze ${E.al} (${ARENA[E.al].n}).` };
        if (A.ev) return { err: now < A.ev.e ? 'Priredba već traje.' : 'Prvo pokupi zaradu od zadnje priredbe.' };
        if (A.cd && now < A.cd) return { err: 'Arena se još čisti od zadnje priredbe.' };
        if (!has(f, E.need)) return { err: 'Nedostaje: ' + fmtNeed(E.need) };
        take(f, E.need); A.ev = { k: a.k, t: now, e: now + E.h * H, v: [] };
        return done(`${E.e} ${E.n}: priredba počinje! Pozovi susjede: svaki gost donosi ${Math.round(EVENT.guest * 100)} % više.`);
      }
      case 'priredbaKraj': {
        const A = f.ar, ev = A && A.ev, E = ev && EVENTS[ev.k];
        if (!E) return { err: 'Nema priredbe.' };
        if (now < ev.e) return { err: 'Priredba još traje.' };
        const c = evPay(f), n = (ev.v || []).length;
        f.c += c; xp += E.xp; A.ev = null; A.cd = now + EVENT.cd;
        return done(`${E.e} ${E.n}: zarada +${c} 🪙${n ? ` (gostiju: ${n})` : ''}`);
      }
      case 'brod': { // isplovi prvi slobodan brod: { to, cargo: { stvar: n } }
        const to = String(a.to), P = PORTS[to];
        if (!f.br) return { err: 'Luka je na otoku Brijunu: prvo ga kupi.' };
        if (!P) return { err: 'Nepoznata luka.' };
        if (L < P.lv) return { err: `${P.n} se otvara na razini ${P.lv}.` };
        const i = f.br.v.findIndex(b => !b);
        if (i < 0) return { err: 'Svi su brodovi na putu ili čekaju istovar.' };
        const cargo = brodCargo(a.cargo), D = brodDeal(to, cargo, now);
        if (!D.n) return { err: 'Natovari nešto na brod.' };
        if (D.n > brodHold(f)) return { err: `Na brod stane najviše ${brodHold(f)} komada.` };
        if (!has(f, cargo)) return { err: 'Nemaš sve što želiš natovariti.' };
        if (D.v < BROD.min) return { err: `Za takav teret se ne isplati ploviti (treba vrijediti barem ${BROD.min} 🪙).` };
        take(f, cargo);
        const e = rnd(), x = e < 0.08 ? 'g' : e > 0.88 && e < 0.99 ? 'v' : 0; // gusari uzmu petinu novčića ili trgovac doda komad građe
        f.br.v[i] = { to, t: now, e: now + brodMs(f, to), c: D.c, m: D.m, xp: Math.round(D.v / 20), x };
        return done(`⛵ Brod je isplovio: ${P.e} ${P.n}. Vraća se za ${String(Math.round(brodMs(f, to) / H * 10) / 10).replace('.', ',')} h.`);
      }
      case 'istovar': {
        if (!f.br || !brodReady(f, now)) return { err: 'Nijedan brod se još nije vratio.' };
        const got = {}, notes = []; let c = 0, full = false;
        f.br.v.forEach((b, i) => {
          if (!b || now < b.e) return;
          const m = Object.assign({}, b.m); let bc = b.c;
          if (b.x === 'v') { const k = Object.keys(PORTS[b.to].m)[0]; m[k] = (m[k] || 0) + 1; }
          if (b.x === 'g') bc = Math.round(bc * 0.8);
          const n = Object.values(m).reduce((q, w) => q + w, 0);
          if (n && invCount(f) + n > f.cap) { full = true; return; }
          if (b.x === 'v') notes.push('🎁 Trgovac je dodao komad građe.');
          if (b.x === 'g') notes.push('🏴‍☠️ Gusari su putem oteli petinu novčića.');
          for (const it in m) { put(f, it, m[it]); got[it] = (got[it] || 0) + m[it]; }
          c += bc; xp += b.xp || 0; f.br.v[i] = null;
        });
        if (!c) return { err: 'Spremište je puno! Oslobodi mjesto za građu s broda.' };
        f.c += c;
        return done([`⛵ Istovareno: +${c} 🪙${Object.keys(got).map(it => ` + ${got[it]} ${ITEMS[it].e}`).join('')}.`, ...notes, full ? 'Spremište je puno, dio čeka na brodu.' : ''].filter(Boolean).join(' '), got);
      }
      case 'kupiBrod': {
        const B = f.br && BROD.buy[f.br.v.length];
        if (!f.br) return { err: 'Luka je na otoku Brijunu: prvo ga kupi.' };
        if (!B) return { err: 'Imaš sve brodove.' };
        if (L < B.lv) return { err: `Sljedeći brod se kupuje na razini ${B.lv}.` };
        if (f.c < B.c) return { err: `Za to treba ${B.c} 🪙.` };
        f.c -= B.c; f.br.v.push(null);
        return done(`⛵ Novi brod je u luci! Sad ih imaš ${f.br.v.length}.`);
      }
      // ---------- ⚔️ tvrđava i vojska (v2.40) ----------
      case 'tvrdava': {
        if (f.vb) return { err: 'Tvrđavu već imaš.' };
        if (!f.i2) return { err: 'Tvrđava se gradi na Školjiću: prvo kupi otok.' };
        if (L < TVR[1].lv) return { err: `Tvrđava se otključava na razini ${TVR[1].lv}.` };
        if (!fits(f, a.x, a.y, 2, 2) || !onIsleRect(a.x, a.y, 2, 2)) return { err: 'Tvrđava treba 2 × 2 slobodne zemlje na Školjiću.' };
        if (f.c < TVR[1].c) return { err: `Za tvrđavu treba ${TVR[1].c} 🪙.` };
        f.c -= TVR[1].c;
        f.vb = { l: 1, p: [a.x, a.y], o: [], tr: {}, q: [], u: 0, sh: now + VB.shieldNew, rp: [] };
        xp += 20;
        return done('🏯 Tvrđava je izgrađena! Obuči vojnike i postavi obrane. Prvih 6 sati te štiti štit 🛡.');
      }
      case 'obrana': {
        const D = DEF[a.k], vb = f.vb;
        if (!D) return { err: 'Nepoznato.' };
        if (!vb) return { err: 'Prvo izgradi tvrđavu.' };
        if (vb.l < D.vl) return { err: `${D.n}: treba tvrđava razine ${D.vl}.` };
        if (defCount(vb, a.k) >= D.max[vb.l]) return { err: `Imaš najviše (${D.max[vb.l]}) za ovu razinu tvrđave.` };
        if (!fits(f, a.x, a.y, 1, 1) || !onIsleRect(a.x, a.y, 1, 1)) return { err: 'Obrane stoje samo na slobodnoj zemlji Školjića.' };
        if (f.c < D.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= D.c; vb.o.push([a.k, a.x, a.y, 1]); xp += Math.max(1, Math.round(D.c / 200));
        return done();
      }
      case 'obranaUp': {
        const vb = f.vb, o = vb && vb.o && vb.o[Math.floor(+a.i)];
        if (!o) return { err: 'Toga više nema.' };
        if (a.row && DEF[o[0]] && DEF[o[0]].wall) { // v2.50 (Ivan): cijeli red zidina odjednom
          const ids = wallRow(vb, Math.floor(+a.i), String(a.row)), l0 = o[3] || 1;
          if (l0 >= 5) return { err: 'Zidine su već na najvišoj razini.' };
          if (l0 >= vb.l) return { err: `Za razinu ${l0 + 1} treba tvrđava razine ${l0 + 1}.` };
          const c1 = defUpCost('zid', l0);
          let n = 0;
          for (const i of ids) { if (f.c < c1) break; f.c -= c1; vb.o[i][3] = l0 + 1; n++; xp += Math.max(1, Math.round(c1 / 200)); }
          if (!n) return { err: `Za to treba bar ${c1} 🪙.` };
          return done(`⬆️ 🧱 ${n} ${n === 1 ? 'komad zidina je' : 'komada zidina je'} sad na razini ${l0 + 1}${n < ids.length ? ` (za ostalih ${ids.length - n} nije bilo dovoljno novčića)` : ''}.`);
        }
        const D = DEF[o[0]], l = o[3] || 1;
        if (l >= 5) return { err: `${D.n} je već na najvišoj razini.` };
        if (l >= vb.l) return { err: `Za razinu ${l + 1} treba tvrđava razine ${l + 1}.` };
        const c = defUpCost(o[0], l);
        if (f.c < c) return { err: `Za to treba ${c} 🪙.` };
        f.c -= c; o[3] = l + 1; xp += Math.max(1, Math.round(c / 200));
        return done(`⬆️ ${D.e} ${D.n} je sad na razini ${l + 1}.`);
      }
      case 'vojarna': {
        const V = VOJARNE[a.k], T = TROOPS[a.k], vb = f.vb;
        if (!V) return { err: 'Nepoznato.' };
        if (!vb) return { err: 'Prvo izgradi tvrđavu.' };
        if (vb.l < T.vl) return { err: `${V.n}: treba tvrđava razine ${T.vl}.` };
        if ((vb.b || {})[a.k]) return { err: `${V.n} je već izgrađena.` };
        if (!fits(f, a.x, a.y, 2, 2) || !onIsleRect(a.x, a.y, 2, 2)) return { err: `${V.n} treba 2 × 2 slobodne zemlje na Školjiću.` };
        if (f.c < V.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= V.c; (vb.b || (vb.b = {}))[a.k] = { p: [a.x, a.y], q: [] }; xp += Math.max(2, Math.round(V.c / 150));
        return done(`${V.e} Izgrađeno: ${V.n}! Ovdje se obučavaju: ${T.e} ${T.n}.`);
      }
      case 'nuklearka': {
        const vb = f.vb;
        if (!vb) return { err: 'Prvo izgradi tvrđavu.' };
        if (vb.l < NUKE.vl) return { err: `${NUKE.e} ${NUKE.n}: treba tvrđava razine ${NUKE.vl}.` };
        if ((vb.nk || 0) >= NUKE.max) return { err: `Već imaš nuklearku (najviše ${NUKE.max}).` };
        if (f.c < NUKE.c) return { err: 'Nemaš dovoljno novčića.' };
        if (!has(f, NUKE.f)) return { err: 'Nedostaje: ' + fmtNeed(NUKE.f) };
        f.c -= NUKE.c; take(f, NUKE.f); vb.nk = (vb.nk || 0) + 1; xp += 40;
        return done(`${NUKE.e} Nuklearka je spremna u silosu! Ispali je u sljedećem napadu na igrača.`);
      }
      case 'vojnik': {
        const T = TROOPS[a.k], vb = f.vb;
        if (!T) return { err: 'Nepoznato.' };
        if (!vb) return { err: 'Prvo izgradi tvrđavu.' };
        if (vb.l < T.vl) return { err: `${T.n}: treba tvrđava razine ${T.vl}.` };
        const B = (vb.b || {})[a.k];
        if (!B) return { err: `Prvo izgradi: ${VOJARNE[a.k].e} ${VOJARNE[a.k].n}.` };
        vbTick(f, now);
        let n = Math.max(1, Math.min(20, Math.floor(+a.n) || 1)), done0 = 0;
        const cap = TVR[vb.l].cap;
        for (; done0 < n; done0++) {
          if (armySpace(vb) + queueSpace(vb) + T.sp > cap) break;
          if (B.q.length >= vojQMax(vb)) break;
          if (f.c < T.c || !has(f, T.f)) break;
          f.c -= T.c; take(f, T.f);
          const last = B.q.length ? B.q[B.q.length - 1] : now;
          B.q.push(Math.max(now, last) + Math.round(T.m * MIN));
        }
        if (!done0) return { err: armySpace(vb) + queueSpace(vb) + T.sp > cap ? 'Vojska je puna (nadogradi tvrđavu za više mjesta).' : B.q.length >= vojQMax(vb) ? 'Red za obuku je pun.' : `Za vojnika treba ${T.c} 🪙 + ${fmtNeed(T.f)}.` };
        return done(done0 < n ? `Na obuku je otišlo ${done0} (za više nema mjesta, hrane ili novčića).` : null);
      }
      case 'vojnikX': {
        // otkaži zadnjeg vojnika u redu te zgrade: hrana i novčići se vraćaju
        const vb = f.vb, B = vb && vb.b && vb.b[a.k], T = TROOPS[a.k];
        if (!B || !T) return { err: 'Nitko se ne obučava.' };
        vbTick(f, now);
        if (!B.q.length) return { err: 'Svi su već obučeni.' };
        B.q.pop();
        f.c += T.c; for (const it in T.f) put(f, it, T.f[it]);
        return done(`Otkazano: ${T.e} ${T.n}.`);
      }
      case 'expand': {
        if (f.land >= LAND.max) return { err: 'Zemlja je najveća moguća.' };
        const need = landLv(f.land);
        if (L < need) return { err: `Zemlju možeš proširiti na razini ${need}.` };
        const cost = landCost(f.land);
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.land += LAND.step;
        return done('Zemlja je proširena! 🎉');
      }
      case 'upCap': {
        if (f.capLv >= MAX.capLv) return { err: 'Spremište je najveće moguće.' };
        const cost = capCost(f.capLv);
        if (f.c < cost) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= cost; f.capLv++; f.cap += CAP_STEP;
        return done(`Spremište je sada za ${f.cap} stvari.`);
      }
      case 'tree': {
        const t = TREES[a.k];
        if (!t) return { err: 'Nepoznato stablo.' };
        if (t.lv > L) return { err: `${t.n} se otključava na razini ${t.lv}.` };
        if (f.trees.length >= treesMax(L)) return { err: L < 4 ? 'Voćnjak se otvara na razini 4.' : 'Za više stabala treba viša razina.' };
        if (!fits(f, a.x, a.y, 1, 1)) return { err: 'Tu nema mjesta.' };
        if (f.c < t.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= t.c; f.trees.push({ k: a.k, t: now }); f.pos.t.push([a.x, a.y]);
        return done(`Posađeno: ${t.n}.`);
      }
      case 'pick': {
        const got = {}; let full = false;
        const list = a.i === 'all' ? f.trees.map((_, i) => i) : idxs(a.i);
        for (const i of list) {
          const tr = f.trees[i]; if (!tr || now < treeReady(tr)) continue;
          const t = TREES[tr.k];
          if (invCount(f) + t.y > f.cap) { full = true; continue; }
          const ty = t.y + (weatherAt(now).k === 'sunce' ? 1 : 0);
          if (invCount(f) + ty > f.cap) { full = true; continue; }
          put(f, t.it, ty); got[t.it] = (got[t.it] || 0) + ty; xp += t.xp; tr.t = now; f.st.h++;
          luck(t.it, t.y, got);
        }
        if (!Object.keys(got).length) return { err: full ? 'Spremište je puno!' : 'Plodovi još nisu zreli.' };
        return done(full ? 'Spremište je puno, dio je ostao na stablima.' : null, got);
      }
      case 'animal': {
        const an = ANIMALS[a.k];
        if (!an) return { err: 'Nepoznata životinja.' };
        if (an.lv > L) return { err: `${an.n} se otključava na razini ${an.lv}.` };
        if (f.pens.length >= pensMax(L)) return { err: L < 2 ? 'Štala se otvara na razini 2.' : 'Za više životinja treba viša razina.' };
        if (!fits(f, a.x, a.y, 1, 1)) return { err: 'Tu nema mjesta.' };
        if (f.c < an.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= an.c; f.pens.push({ k: a.k, t: an.f ? 0 : now }); f.pos.a.push([a.x, a.y]);
        return done(`Kupljeno: ${an.n}.`);
      }
      case 'feed': {
        const list = a.i === 'all' ? f.pens.map((_, i) => i) : idxs(a.i);
        let n = 0, short = null;
        for (const i of list) {
          const pn = f.pens[i]; if (!pn) continue;
          const an = ANIMALS[pn.k]; if (!an.f || pn.t) continue;
          if (!has(f, an.f)) { short = short || an; continue; }
          take(f, an.f); pn.t = now; n++;
        }
        if (!n) return { err: short ? `Za hranu treba ${fmtNeed(short.f)} (${short.n}).` : 'Nitko nije gladan.' };
        return done(short ? 'Za ostale nema dovoljno hrane.' : null);
      }
      case 'collect': {
        const got = {}; let full = false;
        const list = a.i === 'all' ? f.pens.map((_, i) => i) : idxs(a.i);
        for (const i of list) {
          const pn = f.pens[i]; if (!pn) continue;
          const an = ANIMALS[pn.k], r = penReady(pn);
          if (!r || now < r) continue;
          if (invCount(f) + an.y > f.cap) { full = true; continue; }
          put(f, an.it, an.y); got[an.it] = (got[an.it] || 0) + an.y; xp += an.xp;
          pn.t = an.f ? 0 : now;
          luck(an.it, an.y, got);
        }
        if (!Object.keys(got).length) return { err: full ? 'Spremište je puno!' : 'Još ništa za skupiti.' };
        return done(full ? 'Spremište je puno, dio je ostao u štali.' : null, got);
      }
      case 'remove': {
        // makni stablo, životinju, ukras ili prazno polje (bez povrata novca)
        const w = a.what, i = Math.floor(+a.i);
        if (w === 'c') { if (!f.gr || !f.gr.r[i]) return { err: 'Toga više nema.' }; f.gr.r.splice(i, 1); return done(); }
        if (w === 'g') {
          const id = String(a.i), b = f.gr && own(f.gr.b, id) ? f.gr.b[id] : null;
          if (!b) return { err: 'Toga više nema.' };
          if (b.k === 'vijecnica') return { err: 'Vijećnica se ne može srušiti, ali se može premjestiti.' };
          for (const it in b.s || {}) put(f, it, b.s[it]); // roba s polica se vraća
          const c = Math.floor(b.c || 0); f.c += c; delete f.gr.b[id];
          return done(c ? `Iz blagajne trgovine: +${c} 🪙` : null);
        }
        if (w === 'o') { if (!f.vb || !f.vb.o || !f.vb.o[i]) return { err: 'Toga više nema.' }; f.vb.o.splice(i, 1); return done(); }
        const arr = w === 't' ? f.trees : w === 'a' ? f.pens : w === 'p' ? f.plots : w === 'd' ? f.pos.d : null;
        if (!arr || !arr[i]) return { err: 'Toga više nema.' };
        if (w === 'p' && arr[i].c) return { err: 'Prvo poberi ili iskopaj usjev.' };
        arr.splice(i, 1);
        if (w !== 'd') f.pos[w].splice(i, 1);
        return done();
      }
      case 'build': {
        const b = BUILDINGS[a.b];
        if (!b) return { err: 'Nepoznata zgrada.' };
        if (f.bld[a.b]) return { err: 'Već je izgrađeno.' };
        if (b.lv > L) return { err: `${b.n} se otključava na razini ${b.lv}.` };
        if (!fits(f, a.x, a.y, 2, 2)) return { err: 'Tu nema mjesta (zgrada treba 2 × 2).' };
        if (f.c < b.c) return { err: 'Nemaš dovoljno novčića.' };
        f.c -= b.c; f.bld[a.b] = { q: [] }; f.pos.b[a.b] = [a.x, a.y];
        return done(`Izgrađeno: ${b.n}! 🎉`);
      }
      case 'make': {
        const r = RECIPES[a.r];
        if (!r) return { err: 'Nepoznat recept.' };
        const b = f.bld[r.b];
        if (!b) return { err: `Prvo izgradi: ${BUILDINGS[r.b].n}.` };
        if (b.br) return { err: `${BUILDINGS[r.b].n} je oštećen/a u oluji. Prvo popravi.` };
        if (r.lv > L) return { err: `${ITEMS[a.r].n} se otključava na razini ${r.lv}.` };
        if (b.q.length >= qMaxOf(b)) return { err: 'Red je pun, pričekaj da se nešto napravi.' };
        if (!has(f, r.in)) return { err: `Treba ${fmtNeed(r.in)}.` };
        take(f, r.in);
        const last = b.q.length ? b.q[b.q.length - 1].e : 0;
        b.q.push({ r: a.r, e: slowEnd(Math.max(now, last), Math.round(r.m * MIN * bSpeed(b) * (law(f, 'rad') ? 0.85 : 1) * (arHas(f, 5) ? 0.95 : 1))) });
        return done();
      }
      case 'unmake': {
        // v2.32.1 (Ivan): otkaži preradu koja još nije gotova, sirovine se vraćaju, ostatak reda se pomakne naprijed
        const b = own(f.bld, a.b) ? f.bld[a.b] : null, j = Math.floor(+a.j);
        if (!b || !(j >= 0) || !b.q[j]) return { err: 'Toga nema u redu.' };
        if (now >= b.q[j].e) return { err: 'To je već gotovo, izvadi ga.' };
        const from = Math.max(now, j ? b.q[j - 1].e : now), rk = b.q[j].r, r = RECIPES[rk];
        let old = b.q[j].e, at = from; // poslovi iza njega počnu ranije (trajanje se preračuna, jer mećava usporava)
        b.q.splice(j, 1);
        for (let x = j; x < b.q.length; x++) { const w = slowWork(old, b.q[x].e); old = b.q[x].e; at = b.q[x].e = slowEnd(at, w); }
        for (const it in r.in) put(f, it, r.in[it]);
        return done(`Otkazano: ${ITEMS[rk].n}. Sirovine su vraćene.`);
      }
      case 'takeOut': {
        const got = {}; let full = false;
        const keys = a.b === 'all' ? Object.keys(f.bld) : own(f.bld, a.b) ? [a.b] : [];
        for (const k of keys) {
          const b = f.bld[k]; if (!b || b.br) continue;
          while (b.q.length && now >= b.q[0].e) {
            const r = RECIPES[b.q[0].r];
            if (invCount(f) + r.y > f.cap) { full = true; break; }
            const by = r.y + (k === 'mlin' && weatherAt(now).k === 'bura' ? 1 : 0); // 💨 bura okreće mlin
            put(f, b.q[0].r, by); got[b.q[0].r] = (got[b.q[0].r] || 0) + by; xp += r.xp; b.q.shift();
          }
        }
        if (!Object.keys(got).length) return { err: full ? 'Spremište je puno!' : 'Još ništa nije gotovo.' };
        return done(full ? 'Spremište je puno, ostatak čeka u radionici.' : null, got);
      }
      case 'catch': {
        // hvatanje divlje životinje: q = koliko je dobro pogođen trenutak (0 promašaj, 1 dobro, 2 savršeno)
        const w = f.wild;
        if (!w || now >= w.u) return { err: 'Pobjegla je…' };
        const W = WILD[w.k], l = wildTier(w), R = RARITY[l], q = Math.max(0, Math.min(2, Math.floor(+a.q) || 0));
        w.n++;
        if (rnd() < (q ? R.p + HUNT.q[q] : R.p * 0.5) + (weatherAt(now).k === 'magla' ? 0.1 : 0)) {
          const alb = f.alb || (f.alb = {}), first = !alb[w.k], best = f.alt || (f.alt = {});
          alb[w.k] = (alb[w.k] || 0) + 1;
          const top = !first && l > (best[w.k] || 0);
          best[w.k] = Math.max(best[w.k] || 0, l);
          const c = wildCoins(w.k, l) * (first ? 2 : 1); f.c += c; xp += R.xp * (first ? 2 : 1);
          f.wild = null; f.wn = now + HUNT.gapMin + rnd() * (HUNT.gapMax - HUNT.gapMin);
          const so = (f.sp || []).find(o => o.k === 'w' && o.w === w.k && o.wait == null && !o.ok); if (so) so.ok = 1;
          const r = done(`${W.e} Uhvatio/la si: ${W.n} (${R.n})! +${c} 🪙${first ? ' · 📖 Novo u albumu!' : top ? ' · 📖 Nova najbolja razina u albumu!' : ''}${so ? ' · 📋 Zoološki vrt je dobio što je tražio, preuzmi nagradu u Narudžbama!' : ''}`);
          r.caught = w.k; r.first = first; r.l = l; return r;
        }
        if (w.n >= HUNT.tries) { f.wild = null; f.wn = now + HUNT.gapMin + rnd() * (HUNT.gapMax - HUNT.gapMin); return Object.assign(done(`${W.e} ${W.n} je pobjegla u šumu. Drugi put!`), { fled: w.k }); }
        return Object.assign(done(`${W.e} Promašaj! Još ${HUNT.tries - w.n} ${HUNT.tries - w.n === 1 ? 'pokušaj' : 'pokušaja'}.`), { miss: true });
      }
      case 'cast': {
        // 🎣 baci udicu: server odmah odluči koja je riba zagrizla (razina određuje težinu izvlačenja)
        if (L < FISHING.lv) return { err: `Pecanje se otključava na razini ${FISHING.lv}.` };
        if (f.fh && now < f.fh.u) return done(null);
        if (baitOf(f, now).n < 1) return { err: 'Nema više mamaca. Novi stižu sami.' };
        baitUse(f, now);
        const l = pickW([0, 1, 2, 3, 4], i => RARITY[i].w * (weatherAt(now).k === 'kisa' && i >= 2 ? 1.5 : 1), rnd);
        const ks = FISH.filter(k => ITEMS[k].r === l), k = ks[Math.floor(rnd() * ks.length)];
        f.fh = { k, l, t: now, u: now + FISHING.stay };
        return done(null);
      }
      case 'reel': {
        // izvlačenje: q 0 = riba je pobjegla, 1 = izvučena, 2 = savršeno (sigurno)
        const h = f.fh;
        if (!h || now >= h.u) { f.fh = null; return { err: 'Riba je otišla…' }; }
        f.fh = null;
        const q = Math.max(0, Math.min(2, Math.floor(+a.q) || 0)), I0 = ITEMS[h.k], R = RARITY[h.l];
        if (!q || (q === 1 && rnd() > 0.9)) return Object.assign(done(`${I0.e} ${I0.n} (${R.n}) se otkačila. Probaj opet!`), { lost: h.k });
        const ra = f.ralb || (f.ralb = {}), first = !ra[h.k];
        ra[h.k] = (ra[h.k] || 0) + 1;
        xp += R.xp * (first ? 2 : 1);
        if (invCount(f) + 1 > f.cap) { f.c += I0.p; f.st.s += I0.p; return Object.assign(done(`${I0.e} Upecao/la si: ${I0.n} (${R.n})! Spremište je puno, pa je odmah prodana za ${I0.p} 🪙.${first ? ' 📖 Nova u albumu!' : ''}`), { fish: h.k, l: h.l }); }
        put(f, h.k, 1);
        const r = done(`${I0.e} Upecao/la si: ${I0.n} (${R.n})! Vrijedi ${I0.p} 🪙 u spremištu.${first ? ' 📖 Nova u albumu!' : ''}`, { [h.k]: 1 });
        r.fish = h.k; r.l = h.l; return r;
      }
      case 'house': { const r = houseUp(f); return r.err ? r : done(r.msg); }
      case 'name': { // v2.44 (Ivan): svoje ime imanja, kao da osnuješ selo ili grad
        const n = farmName(a.n);
        if (n === (f.nm || '')) return { err: 'Imanje se već tako zove.' };
        if (n) f.nm = n; else delete f.nm;
        return done(n ? `🏷️ Imanje se sad zove ${n}!` : `🏷️ Imanje se opet zove ${NAME}.`);
      }
      case 'orderSlot': {
        const S = ORDER_SLOTS[f.os || 0];
        if (!S) return { err: 'Imaš sva mjesta za narudžbe.' };
        if (L < S.lv) return { err: `Novo mjesto za narudžbu otključava se na razini ${S.lv}.` };
        if (f.c < S.c) return { err: `Za to treba ${S.c} 🪙.` };
        f.c -= S.c; f.os = (f.os || 0) + 1;
        return done(`📋 Novo mjesto za narudžbe! Sad ih imaš ${ordersOf(f)}.`);
      }
      case 'up': {
        // 👷 nadogradnja (ili gradnja skladišta): k = 'b:<radionica>' | 's' | 'z'
        const k = String(a.k || '');
        if (!(k === 's' || k === 'v' || UPS_PLAIN[k] || (k.startsWith('b:') && BUILDINGS[k.slice(2)]))) return { err: 'Krivo.' };
        const U = upInfo(f, k);
        if (!U) return { err: k === 'v' ? 'Prvo izgradi tvrđavu.' : 'Prvo izgradi radionicu.' };
        if (U.max) return { err: `${upName(k)} je već na najvišoj razini.` };
        if (U.lock) return { err: U.lock === 'veća kuća' ? `Za razinu ${U.l} treba veća kuća (nadogradi kuću).` : `${upName(k)} se otključava na ${U.lock}.` };
        const ups = upsOf(f);
        if (ups.some(u => u.k === k)) return { err: 'Majstor to već gradi.' };
        if (ups.length >= builders(f)) return { err: builders(f) > 1 ? 'Oba majstora su zauzeta.' : 'Majstor je zauzet. Pričekaj da završi (ili zaposli drugog).' };
        if (k === 's' && !f.pos.s) {
          if (!fits(f, a.x, a.y, 2, 2)) return { err: 'Tu nema mjesta (skladište treba 2 × 2).' };
        }
        if (f.c < U.c) return { err: `Za to treba ${U.c} 🪙.` };
        f.c -= U.c;
        if (k === 's' && !f.pos.s) f.pos.s = [a.x, a.y];
        (f.ups || (f.ups = [])).push({ k, l: U.l, e: slowEnd(now, U.m * MIN), s: now });
        xp += Math.max(2, Math.round(U.c / 150));
        return done(`👷 Majstor gradi: ${upName(k)} (razina ${U.l}). Gotovo za ${U.m < 60 ? U.m + ' min' : U.m / 60 + ' h'}.`);
      }
      case 'majstor': {
        if (f.mj) return { err: 'Već imaš dva majstora.' };
        if (L < UP.mj.lv) return { err: `Drugi majstor dolazi na razini ${UP.mj.lv}.` };
        if (f.c < UP.mj.c) return { err: `Za to treba ${UP.mj.c} 🪙.` };
        f.c -= UP.mj.c; f.mj = 1;
        return done('👷👷 Zaposlen je drugi majstor: sad se grade dvije stvari odjednom!');
      }
      case 'repair': {
        const b = own(f.bld, a.b) ? f.bld[a.b] : null;
        if (!b || !b.br) return { err: 'Ništa za popraviti.' };
        const c = repairCost(a.b);
        if (f.c < c) return { err: `Popravak košta ${c} 🪙.` };
        f.c -= c; delete b.br;
        return done(`🔨 ${BUILDINGS[a.b].n} je popravljen/a.`);
      }
      case 'sell': {
        const it = String(a.it), n = Math.floor(+a.n);
        if (!ITEMS[it] || !(n > 0)) return { err: 'Krivo.' };
        if ((f.inv[it] || 0) < n) return { err: 'Nemaš toliko.' };
        const c = sellValue(f, it, n, now);
        take(f, { [it]: n }); f.c += c; f.st.s += c;
        const mk = f.mk || (f.mk = {}); const q = mkSrc(f, it); mk[it] = { s: Math.min(q.free + q.drop, mkSat(f, it, now, q) + n), t: now }; // najviše q.rec do pune cijene
        for (const k in mk) if (k !== it && mkSat(f, k, now) <= 0) delete mk[k];
        const after = Math.round(priceMul(f, it, now) * 100);
        return done(`Prodano ${n} ${ITEMS[it].e} za ${c} 🪙${after < 100 ? ` · tržnica je zasićena, ${ITEMS[it].n.toLowerCase()} sad vrijedi ${after} % cijene` : ''}${after < 50 ? '. Probaj prodati nešto drugo!' : ''}`);
      }
      case 'deliver': {
        const o = f.ord.find(x => x.id === +a.id && x.need);
        if (!o) return { err: 'Te narudžbe više nema.' };
        if (!has(f, o.need)) return { err: 'Nemaš sve što treba.' };
        const oc = Math.round(o.c * orderBonus(f)); // v2.34: selo (stupanj i sajam) diže zaradu
        take(f, o.need); f.c += oc; xp += o.xp; f.st.o++;
        o.need = null; o.wait = now + ORDER_WAIT;
        return done(`Narudžba isporučena: +${oc} 🪙 i +${o.xp} iskustva!`);
      }
      case 'spDeliver': {
        const o = (f.sp || []).find(x => x.id === +a.id && x.wait == null);
        if (!o) return { err: 'Te narudžbe više nema.' };
        if (o.k === 'r') { if (!has(f, o.need)) return { err: 'Nemaš svu ribu koja treba.' }; take(f, o.need); }
        else if (!o.ok) return { err: `Prvo uhvati: ${WILD[o.w].e} ${WILD[o.w].n}.` };
        f.c += o.c; xp += o.xp; f.st.o++;
        const i = f.sp.indexOf(o); f.sp[i] = { id: o.id, k: o.k, wait: now + SPECIAL[o.k].wait };
        return done(`Posebna narudžba: +${o.c} 🪙 i +${o.xp} iskustva!`);
      }
      case 'spSkip': {
        const o = (f.sp || []).find(x => x.id === +a.id && x.wait == null);
        if (!o) return { err: 'Te narudžbe više nema.' };
        const i = f.sp.indexOf(o); f.sp[i] = { id: o.id, k: o.k, wait: now + ORDER_SKIP_WAIT };
        return done('Nova posebna narudžba stiže za 10 minuta.');
      }
      case 'skip': {
        const o = f.ord.find(x => x.id === +a.id && x.need);
        if (!o) return { err: 'Te narudžbe više nema.' };
        o.need = null; o.wait = now + ORDER_SKIP_WAIT;
        return done('Nova narudžba stiže za 10 minuta.');
      }
      case 'openBox': {
        if (!f.box.length) return { err: 'Nema darova.' };
        const got = {}, from = []; let coins = 0, n = 0;
        while (f.box.length) {
          const b = f.box[0];
          if (b.f && !from.includes(b.f)) from.push(b.f);
          if (b.it === 'c') { coins += b.n; f.c += b.n; }
          else { if (invCount(f) + b.n > f.cap) break; put(f, b.it, b.n); got[b.it] = (got[b.it] || 0) + b.n; }
          f.box.shift(); n++;
        }
        if (!n) return { err: 'Spremište je puno!' };
        return done(`🎁 ${n === 1 ? 'Dar' : 'Darovi'} od: ${from.join(', ') || 'susjeda'}.` + (coins ? ` +${coins} 🪙` : ''), got);
      }
    }
    return { err: 'Nepoznata radnja.' };
  }

  // ---------- susjedi ----------
  // dan (po hrvatskom vremenu) dolazi sa servera
  function helpLeft(visitor, ownerId, day) {
    const h = visitor.help;
    return HELP_DAY - (h && h.d === day ? h.m[ownerId] || 0 : 0);
  }
  // koja polja susjed može zaliti (rastu i nisu zalivena)
  const waterable = (owner, now) => owner.plots.map((p, i) => p && p.c && !p.w && plotState(p, now) === 'grow' ? i : -1).filter(i => i >= 0);
  /** susjed (visitor, uid vid, ime vname) zalije polja na imanju owner (uid oid); vraća { err } ili { n } */
  function water(owner, oid, visitor, vid, vname, list, now, day) {
    if (oid === vid) return { err: 'Svoje usjeve zalijevaju susjedi.' };
    let left = helpLeft(visitor, oid, day);
    if (left <= 0) return { err: 'Danas si ovom susjedu već dovoljno pomogao/la. Dođi sutra!' };
    const ok = waterable(owner, now);
    let n = 0;
    for (const i of (Array.isArray(list) ? list : [list]).map(x => Math.floor(+x))) {
      if (left <= 0 || !ok.includes(i) || owner.plots[i].w) continue;
      owner.plots[i].w = vid; left--; n++;
    }
    if (!n) return { err: 'Tu nema ništa za zaliti.' };
    if (!visitor.help || visitor.help.d !== day) visitor.help = { d: day, m: {} };
    visitor.help.m[oid] = (visitor.help.m[oid] || 0) + n;
    visitor.c += HELP_PAY.c * n;
    const lvUp = addXp(visitor, HELP_PAY.xp * n);
    logAdd(owner, { t: now, n: vname, a: 'w', k: n });
    return { n, lvUp };
  }
  /** susjed hrani gladne životinje svojom hranom (prijedlog #39): ista dnevna granica kao zalijevanje, dvostruka nagrada */
  function feedFor(owner, oid, visitor, vid, vname, list, now, day) {
    if (oid === vid) return { err: 'Svoje životinje hraniš sam/a.' };
    let left = helpLeft(visitor, oid, day);
    if (left <= 0) return { err: 'Danas si ovom susjedu već dovoljno pomogao/la. Dođi sutra!' };
    let n = 0, short = null;
    for (const i of (Array.isArray(list) ? list : [list]).map(x => Math.floor(+x))) {
      const pn = owner.pens[i]; if (left <= 0 || !pn) continue;
      const an = ANIMALS[pn.k]; if (!an.f || pn.t) continue;
      if (!has(visitor, an.f)) { short = short || an; continue; }
      take(visitor, an.f); pn.t = now; left--; n++;
    }
    if (!n) return { err: short ? `Nemaš hrane: treba ${fmtNeed(short.f)}.` : 'Tu nitko nije gladan.' };
    if (!visitor.help || visitor.help.d !== day) visitor.help = { d: day, m: {} };
    visitor.help.m[oid] = (visitor.help.m[oid] || 0) + n;
    visitor.c += HELP_PAY.c * 2 * n;
    const lvUp = addXp(visitor, HELP_PAY.xp * 2 * n);
    logAdd(owner, { t: now, n: vname, a: 'f', k: n });
    return { n, lvUp };
  }
  /** gost (visitor, uid vid) dođe na priredbu u Areni susjeda owner (uid oid); vraća { err } ili { ok, c, lvUp, E } */
  function arenaVisit(owner, oid, visitor, vid, vname, now, day) {
    if (oid === vid) return { err: 'Na svojoj priredbi si domaćin.' };
    const ev = owner.ar && owner.ar.ev, E = ev && EVENTS[ev.k];
    if (!E || now >= ev.e) return { err: 'Kod ovog susjeda sad nema priredbe.' };
    if (visitor.lv < EVENT.minLv) return { err: `Na priredbe možeš od razine ${EVENT.minLv}.` };
    if (ev.v.includes(vid)) return { err: 'Na ovoj priredbi si već bio/la.' };
    if (ev.v.length >= EVENT.guests) return { err: 'Arena je puna, sva mjesta su zauzeta.' };
    const d = visitor.evd && visitor.evd.d === day ? visitor.evd : (visitor.evd = { d: day, n: 0 });
    if (d.n >= EVENT.perDay) return { err: `Danas si već bio/la na ${EVENT.perDay} priredbe. Dođi sutra!` };
    d.n++; ev.v.push(vid); visitor.c += E.v;
    const lvUp = addXp(visitor, E.vx);
    logAdd(owner, { t: now, n: vname, a: 'e', k: 1 });
    return { ok: true, c: E.v, lvUp, E };
  }
  function logAdd(f, e) {
    const last = f.log[f.log.length - 1];
    // isti susjed isti dan: zbroji
    if (last && last.n === e.n && last.a === e.a && e.t - last.t < 6 * H) { last.k += e.k; last.t = e.t; }
    else { f.log.push(e); if (f.log.length > LOG_MAX) f.log.splice(0, f.log.length - LOG_MAX); }
  }
  /** može li att (id aid) danas napraviti nepodopštinu susjedu vic (id vid)? vraća razlog ili null */
  function raidCheck(vic, vid, att, aid, now, day) {
    if (aid === vid) return 'Sebi ne možeš.';
    if (att.lv < RAID.minLv) return `Nepodopštine se otključavaju na razini ${RAID.minLv}.`;
    if (vic.lv < RAID.minLv) return `Susjed je još početnik (razina ${vic.lv}). Pusti ga da naraste do razine ${RAID.minLv}.`;
    const r = att.raid && att.raid.d === day ? att.raid : { to: [] };
    if (r.to.includes(vid)) return 'Ovom susjedu si danas već napravio/la nepodopštinu.';
    if (r.to.length >= RAID.perDay) return `Danas si napravio/la dosta nepodopština (${RAID.perDay}). Dođi sutra.`;
    const h = vic.hit && vic.hit.d === day ? vic.hit : { n: 0 };
    if (h.n >= RAID.hitDay) return 'Ovaj susjed je danas već dovoljno stradao.';
    if (vic.hit && now - vic.hit.at < RAID.shield) return 'Susjed se još oporavlja od zadnje nepodopštine. Pokušaj za koji sat.';
    return null;
  }
  /** nepodopština: vraća { err } ili { ok, blocked, n, guard } (n = koliko je uništeno) */
  function raid(vic, vid, att, aid, aname, k, now, day, rnd) {
    rnd = rnd || Math.random;
    const R = RAIDS[k];
    if (!R) return { err: 'Nepoznato.' };
    const why = raidCheck(vic, vid, att, aid, now, day);
    if (why) return { err: why };
    if (att.lv < R.lv) return { err: `${R.n} se otključava na razini ${R.lv}.` };
    if (att.c < R.c) return { err: `Za to treba ${R.c} 🪙.` };
    const growing = vic.plots.map((p, i) => i).filter(i => { const st = plotState(vic.plots[i], now); return st === 'grow' || st === 'ready'; });
    const stock = Object.keys(vic.inv).filter(it => vic.inv[it] > 0 && !noSteal(it));
    const ok = R.bld ? Object.keys(vic.bld).some(b => !vic.bld[b].br) : R.steal || R.eat ? stock.length : growing.length || (R.run && vic.pens.length);
    if (!ok) return { err: R.bld ? 'Susjed nema radionicu koju bi oluja pokvarila.' : R.steal || R.eat ? 'Susjedovo spremište je prazno.' : 'Kod susjeda sad ništa ne raste.' };
    att.c -= R.c;
    if (!att.raid || att.raid.d !== day) att.raid = { d: day, to: [] };
    att.raid.to.push(vid);
    vic.hit = { d: day, n: (vic.hit && vic.hit.d === day ? vic.hit.n : 0) + 1, at: now };
    const guard = Object.keys(DECOS).find(g => DECOS[g].g === k && vic.pos.d.some(d => d[0] === g) && guardReady(vic, g, now));
    const push = e => { vic.log.push(e); if (vic.log.length > LOG_MAX) vic.log.splice(0, vic.log.length - LOG_MAX); };
    upTick(vic, now);
    // 🧱 obrambeni zid (v2.32): uvijek spreman, otjera ZID[l].b nepodopština
    if (vic.zid && rnd() < ZID[vic.zid].b) { push({ t: now, n: aname, a: 'z', x: k, k: vic.zid }); return { ok: true, blocked: true, n: 0, wall: vic.zid }; }
    if (vic.sel && vic.sel.z === 'straza' && vic.sel.n >= 1 && rnd() < 0.2) { push({ t: now, n: aname, a: 's', x: k, k: 0 }); return { ok: true, blocked: true, n: 0, straza: 1 }; } // v2.34 seoska straža
    if (guard && rnd() < RAID.guard) { guardRest(vic, guard, now); push({ t: now, n: aname, a: 'b', x: k, k: 0 }); return { ok: true, blocked: true, n: 0, guard }; }
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const out = { ok: true, blocked: false, n: 0, loot: {}, lost: {}, bl: [], run: 0 };
    const loot = (it, n) => { if (n > 0) out.loot[it] = (out.loot[it] || 0) + n; };
    // polja (vrane, vepar, oluja, skakavci, nutrije)
    const kill = R.all ? Math.min(R.all, growing.length) : R.kill || 0;
    if (kill) {
      const pick = R.all ? growing.filter(i => plotState(vic.plots[i], now) === 'grow').concat(growing.filter(i => plotState(vic.plots[i], now) !== 'grow')).slice(0, kill)
        : R.ripe ? shuffle(growing.filter(i => plotState(vic.plots[i], now) === 'ready')).concat(shuffle(growing.filter(i => plotState(vic.plots[i], now) !== 'ready'))).slice(0, kill) // nutrije: najprije zrelo
        : shuffle(growing.slice()).slice(0, kill);
      for (const i of pick) {
        const p = vic.plots[i];
        if (R.loot && p.c) loot(p.c, Math.round(CROPS[p.c].y * R.loot) || 1);
        vic.plots[i] = { r: k === 'vepar' ? 'v' : k === 'skakavci' ? 's' : k === 'oluja' ? 'o' : k === 'nutrije' ? 'n' : 'c' };
      }
      out.n = pick.length;
    }
    // radionice (oluja): pokvarene, a posao koji se radi propadne
    if (R.bld) for (const b of shuffle(Object.keys(vic.bld).filter(b => !vic.bld[b].br)).slice(0, R.bld)) { vic.bld[b].br = 1; out.bl.push(b); }
    // životinje pobjegnu (vepar): opet su gladne, a proizvod je izgubljen
    if (R.run) for (const pn of shuffle(vic.pens.filter(pn => pn && ANIMALS[pn.k].f && pn.t)).slice(0, R.run)) { pn.t = 0; out.run++; }
    // spremište (lisica krade, štakori jedu)
    if (R.steal) {
      let left = R.steal;
      for (const it of shuffle(stock.slice()).sort((a, b) => ITEMS[b].p - ITEMS[a].p).slice(0, 3)) { const n = Math.min(left, vic.inv[it], Math.max(1, Math.ceil(R.steal / 3))); if (n < 1) continue; take(vic, { [it]: n }); out.lost[it] = n; loot(it, n); left -= n; }
    }
    if (R.eat) {
      let left = Math.min(R.max, Math.max(3, Math.round(invCount(vic) * R.eat)));
      for (const it of shuffle(stock.slice())) { if (left <= 0) break; const n = Math.min(left, vic.inv[it], Math.max(1, Math.ceil(vic.inv[it] * R.eat * 1.5))); take(vic, { [it]: n }); out.lost[it] = n; left -= n; }
    }
    // plijen ide napadaču u darove (🎁), da ne pretrpa spremište
    for (const it in out.loot) { if (att.box.length < BOX_MAX + 5) att.box.push({ f: R.e + ' ' + R.n, it, n: out.loot[it] }); else put(att, it, out.loot[it]); }
    const fmt = o => Object.keys(o).map(it => `${o[it]} × ${ITEMS[it].e}`).join(', ');
    const parts = [out.n ? `uništeno ${out.n} ${out.n === 1 ? 'polje' : 'polja'}` : '', out.bl.length ? 'pokvareno: ' + out.bl.map(b => BUILDINGS[b].n).join(', ') : '', out.run ? `pobjeglo ${out.run} ${out.run === 1 ? 'životinja' : 'životinje'}` : '', Object.keys(out.lost).length ? (R.steal ? 'ukradeno: ' : 'pojedeno: ') + fmt(out.lost) : ''].filter(Boolean);
    out.txt = parts.join(' · ') || 'ništa važno';
    out.lootTxt = Object.keys(out.loot).length ? fmt(out.loot) : '';
    out.b = out.bl[0] || null;
    push({ t: now, n: aname, a: 'x', x: k, k: out.n, b: out.b || undefined, d: out.txt });
    return out;
  }
  /** dar: pošiljatelj šalje prijatelju jedan dar na dan (sadržaj bira server, ništa se ne uzima pošiljatelju) */
  function gift(from, fid, fname, to, tid, now, day, rnd) {
    rnd = rnd || Math.random;
    if (fid === tid) return { err: 'Sebi ne možeš slati dar.' };
    if (!from.gift || from.gift.d !== day) from.gift = { d: day, to: [], rcv: from.gift && from.gift.d === day ? from.gift.rcv : 0 };
    if (from.gift.to.includes(tid)) return { err: 'Ovom susjedu si danas već poslao/la dar.' };
    if (!to.gift || to.gift.d !== day) to.gift = { d: day, to: [], rcv: 0 };
    if (to.gift.rcv >= GIFT_RCV || to.box.length >= BOX_MAX) return { err: 'Susjed je danas dobio previše darova. Pokušaj sutra!' };
    const pool = producible(Math.max(1, Math.min(to.lv, 6))).filter(it => ITEMS[it].p <= 25);
    const b = rnd() < 0.3 ? { f: fname, it: 'c', n: 20 + Math.floor(rnd() * 21) } : (() => { const it = pool[Math.floor(rnd() * pool.length)]; return { f: fname, it, n: Math.max(2, Math.round(30 / ITEMS[it].p)) }; })();
    from.gift.to.push(tid); to.gift.rcv++;
    to.box.push(b);
    const lvUp = addXp(from, 1);
    logAdd(to, { t: now, n: fname, a: 'g', k: 1 });
    return { ok: true, lvUp };
  }

  // ---------- 🔄 razmjena s prijateljima (v2.28, od razine 12) ----------
  // Ponuda stoji kod primatelja (f.ti), a pošiljatelj ima kopiju (f.tout). Ništa se ne uzima unaprijed:
  // kad primatelj prihvati, server provjeri da obojica još imaju ono što daju i mjesta u spremištu, pa zamijeni.
  const TRADE = { lv: 12, perDay: 5, out: 3, inbox: 10, kinds: 4, n: 200, coins: 5000, ttl: 24 * H };
  const tradeLive = (o, now) => now < o.t + TRADE.ttl;
  function tradeClean(f, now) {
    if (f.ti) f.ti = f.ti.filter(o => tradeLive(o, now));
    if (f.tout) f.tout = f.tout.filter(o => tradeLive(o, now));
  }
  // očisti popis stvari iz preglednika: { stvar: broj } (samo stvari iz kataloga, cijeli brojevi)
  function tradeItems(x) {
    const out = {};
    if (!x || typeof x !== 'object') return out;
    for (const it of Object.keys(x).slice(0, 20)) { const n = Math.floor(+x[it]); if (ITEMS[it] && n > 0) out[it] = Math.min(TRADE.n, n); }
    return out;
  }
  const tradeCoins = c => Math.max(0, Math.min(TRADE.coins, Math.floor(+c) || 0));
  const tradeDone = (f, day) => f.trd && f.trd.d === day ? f.trd.n : 0;
  const tradeTxt = (it, c) => [Object.keys(it).map(k => `${it[k]} ${ITEMS[k].e}`).join(' '), c ? c + ' 🪙' : ''].filter(Boolean).join(' + ') || 'ništa';
  /** zašto ova dvojica (još) ne mogu mijenjati; null ako mogu */
  function tradeWhy(a, b, day) {
    if (a.lv < TRADE.lv) return `Razmjena se otključava na razini ${TRADE.lv}.`;
    if (b.lv < TRADE.lv) return `Susjed još nije na razini ${TRADE.lv}, tek tada može mijenjati.`;
    if (tradeDone(a, day) >= TRADE.perDay) return `Danas si već napravio/la ${TRADE.perDay} razmjena. Dođi sutra.`;
    if (tradeDone(b, day) >= TRADE.perDay) return 'Susjed je danas već napravio dosta razmjena.';
    return null;
  }
  /** nova ponuda: from (uid fid, ime fname) nudi to (uid tid) give + gc, a traži want + wc */
  function tradeOffer(from, fid, fname, to, tid, tname, o, now, day) {
    if (fid === tid) return { err: 'Sa sobom ne možeš mijenjati.' };
    tradeClean(from, now); tradeClean(to, now);
    const why = tradeWhy(from, to, day); if (why) return { err: why };
    const give = tradeItems(o && o.give), want = tradeItems(o && o.want), gc = tradeCoins(o && o.gc), wc = tradeCoins(o && o.wc);
    if (Object.keys(give).length > TRADE.kinds || Object.keys(want).length > TRADE.kinds) return { err: `Najviše ${TRADE.kinds} vrste stvari sa svake strane.` };
    if (!Object.keys(give).length && !gc) return { err: 'Odaberi što daješ.' };
    if (!Object.keys(want).length && !wc) return { err: 'Odaberi što tražiš zauzvrat.' };
    if (gc && wc) return { err: 'Novčiće stavi samo na jednu stranu.' };
    if (!Object.keys(give).length && !Object.keys(want).length) return { err: 'Razmjena mora imati barem jednu stvar.' };
    // novčići ne smiju biti puno više od vrijednosti stvari s druge strane (da se novčići ne prelijevaju s računa na račun)
    const val = x => Object.keys(x).reduce((v, it) => v + ITEMS[it].p * x[it], 0);
    if (gc > Math.max(50, 3 * val(want)) || wc > Math.max(50, 3 * val(give))) return { err: 'Previše novčića za te stvari (najviše 3 × njihova cijena u spremištu).' };
    if (!has(from, give) || from.c < gc) return { err: 'Nemaš to što nudiš.' };
    const out = from.tout || (from.tout = []), inb = to.ti || (to.ti = []);
    if (out.length >= TRADE.out) return { err: `Najviše ${TRADE.out} ponude mogu čekati odjednom. Povuci neku.` };
    if (out.some(x => x.to === tid)) return { err: 'Ovom susjedu već čeka tvoja ponuda.' };
    if (inb.length >= TRADE.inbox) return { err: 'Susjed ima previše ponuda na čekanju.' };
    const id = fid + '.' + now;
    const T = { id, from: fid, fn: String(fname).slice(0, 40), to: tid, tn: String(tname).slice(0, 40), give, gc, want, wc, t: now };
    inb.push(T); out.push(T);
    return { ok: true, offer: T };
  }
  /** primatelj (to, tid) odgovori na ponudu id; yes = prihvati. from je pošiljateljevo imanje (uid fid) */
  function tradeAnswer(to, tid, from, fid, id, yes, now, day) {
    tradeClean(to, now); if (from) tradeClean(from, now);
    const T = (to.ti || []).find(x => x.id === id && x.from === fid);
    if (!T) return { err: 'Te ponude više nema.' };
    const drop = () => { to.ti = to.ti.filter(x => x !== T); if (from && from.tout) from.tout = from.tout.filter(x => x.id !== id); };
    if (!yes) { drop(); return { ok: true, no: true, T }; }
    if (!from) { drop(); return { err: 'Susjed više nema Stanciju.' }; }
    const why = tradeWhy(to, from, day); if (why) return { err: why };
    if (!has(to, T.want) || to.c < T.wc) return { err: 'Nemaš sve što susjed traži.' };
    if (!has(from, T.give) || from.c < T.gc) { drop(); return { err: 'Susjed više nema ono što je nudio, ponuda je povučena.', gone: true, T }; }
    const sum = x => Object.values(x).reduce((a, b) => a + b, 0);
    if (invCount(to) - sum(T.want) + sum(T.give) > to.cap) return { err: 'Nemaš mjesta u spremištu za to.' };
    if (invCount(from) - sum(T.give) + sum(T.want) > from.cap) return { err: 'Susjed nema mjesta u spremištu.' };
    take(to, T.want); take(from, T.give);
    for (const it in T.give) put(to, it, T.give[it]);
    for (const it in T.want) put(from, it, T.want[it]);
    to.c += T.gc - T.wc; from.c += T.wc - T.gc;
    for (const f of [to, from]) f.trd = { d: day, n: tradeDone(f, day) + 1 };
    drop();
    return { ok: true, T };
  }
  /** pošiljatelj povuče svoju ponudu */
  function tradeCancel(from, fid, to, id) {
    const T = (from.tout || []).find(x => x.id === id);
    if (!T) return { err: 'Te ponude više nema.' };
    from.tout = from.tout.filter(x => x !== T);
    if (to && to.ti) to.ti = to.ti.filter(x => x.id !== id);
    return { ok: true, T };
  }

  /** prijedlog #42: što se sve dobije i otključa na razini L → { reward: [{ e, n }], open: [{ e, n, s }] } */
  function unlocksAt(L) {
    const open = [], at = (C, fn) => { for (const k in C) if (C[k].lv === L) open.push(fn(k, C[k])); };
    const top = Object.keys(CROPS).filter(k => CROPS[k].lv <= L).pop();
    const reward = [{ e: '🪙', n: `${lvCoins(L)} novčića` }, { e: '💰', n: `${LEVEL_DUK} dukata` }, { e: '🎁', n: `${4 + Math.floor(L / 3)} × ${ITEMS[top].e} ${ITEMS[top].n} (u darovima)` }];
    at(CROPS, k => ({ e: ITEMS[k].e, n: ITEMS[k].n, s: 'novi usjev' }));
    at(TREES, (k, T) => ({ e: T.e, n: T.n, s: 'novo stablo' }));
    at(ANIMALS, (k, A) => ({ e: A.e, n: A.n, s: 'nova životinja' }));
    at(BUILDINGS, (k, B) => ({ e: B.e, n: B.n, s: 'nova radionica' }));
    at(RECIPES, (k, R) => ({ e: ITEMS[k].e, n: ITEMS[k].n, s: 'novi proizvod · ' + BUILDINGS[R.b].n }));
    at(DECOS, (k, D) => ({ e: D.e, n: D.n, s: D.g ? 'nova zaštita' : D.st ? `kuća za ${D.st} stanovnika` : 'novi ukras' }));
    if (L === SELO.lv) open.push({ e: '🏘️', n: 'Selo i stanovnici', s: 'porez, zalihe i vijeće sa zakonima' });
    at(RAIDS, (k, R) => ({ e: R.e, n: R.n, s: 'nova nepodopština za susjede' }));
    const more = (fn, e, n) => { const d = fn(L) - fn(L - 1); if (d > 0) open.push({ e, n: `+${d} ${n}`, s: `sad najviše ${fn(L)}` }); };
    more(plotsMax, '🟫', 'polja'); more(treesMax, '🌳', L === 4 ? 'stabla (otvara se voćnjak)' : 'stablo'); more(pensMax, '🐓', L === 2 ? 'mjesta u štali (otvara se štala)' : 'mjesta u štali');
    if (L === HUNT.lv) open.push({ e: '🦊', n: 'Lov na divlje životinje', s: 'dok usjevi rastu, na imanje zalutaju životinje' });
    if (L === FISHING.lv) open.push({ e: '🎣', n: 'Pecanje', s: 'riba ide u spremište' });
    if (L === SPECIAL.w.lv) open.push({ e: '🦁', n: 'Narudžbe zoološkog vrta', s: 'posebne narudžbe' });
    if (L === SPECIAL.r.lv) open.push({ e: '🐟', n: 'Narudžbe ribarnice', s: 'posebne narudžbe' });
    if (L === RAID.minLv) open.push({ e: '😈', n: 'Nepodopštine', s: 'i susjedi ih sad mogu raditi tebi' });
    if (L === TRADE.lv) open.push({ e: '🔄', n: 'Razmjena sa susjedima', s: 'u Susjedima' });
    ORDER_SLOTS.forEach(S => { if (S.lv === L) open.push({ e: '➕', n: 'Novo mjesto za narudžbu', s: `kupuje se u Narudžbama (${S.c} 🪙)` }); });
    HOUSE.forEach(Hs => { if (Hs.lv === L) open.push({ e: Hs.e, n: Hs.n, s: 'nadogradnja kuće' }); });
    if (L === UP.skl) open.push({ e: '📦', n: 'Skladište', s: 'zgrada koja se nadograđuje: puno više mjesta' });
    if (L === UP.zid) open.push({ e: '🧱', n: 'Obrambeni zid', s: 'sam tjera nepodopštine susjeda' });
    if (L === UP.mj.lv) open.push({ e: '👷', n: 'Drugi majstor', s: 'dvije nadogradnje odjednom' });
    if (L === UP.bun) open.push({ e: '💧', n: 'Cisterna', s: 'nadogradnja kod majstora: usjevi rastu brže' });
    if (L === UP.luk) open.push({ e: '⚓', n: 'Lučica', s: 'nadogradnja kod majstora: više mamaca za pecanje' });
    if (L === ISLE.lv) open.push({ e: '🏝️', n: 'Otok Školjić', s: 'nova zemlja preko mosta, u 🛒 Gradi → Zemlja' });
    for (let n = ISLE.start; n < ISLE.max; n += ISLE.step) if (isleLv(n) === L) open.push({ e: '🏝️', n: `Školjić ${n + ISLE.step} × ${n + ISLE.step}`, s: 'u 🛒 Gradi → Zemlja' });
    if (L === NOVI.lv) open.push({ e: '🏙️', n: 'Otok Novigrad', s: 'gradiš vlastiti grad, u 🛒 Gradi → Zemlja' });
    for (let n = NOVI.start; n < NOVI.max; n += NOVI.step) if (noviLv(n) === L) open.push({ e: '🏙️', n: `Novigrad ${n + NOVI.step} × ${n + NOVI.step}`, s: 'u 🛒 Gradi → Zemlja' });
    if (L === BRIJUN.lv) open.push({ e: '🏝️', n: 'Otok Brijun', s: 'Arena, luka i turisti, u 🛒 Gradi → Zemlja' });
    for (let n = BRIJUN.start; n < BRIJUN.max; n += BRIJUN.step) if (brijunLv(n) === L) open.push({ e: '🏝️', n: `Brijun ${n + BRIJUN.step} × ${n + BRIJUN.step}`, s: 'u 🛒 Gradi → Zemlja' });
    if (ARENA[L - 30]) open.push({ e: '🏛️', n: `Arena: ${ARENA[L - 30].n}`, s: ARENA[L - 30].b });
    at(SAFARI, (k, Z) => ({ e: Z.e, n: `Safari: ${Z.n}`, s: 'nastamba na Brijunu, u 🛒 Gradi → Brijun' }));
    at(BRG, (k, B) => ({ e: B.e, n: B.n, s: 'na Brijunu, u 🛒 Gradi → Brijun' }));
    at(ZB, (k, Z) => ({ e: Z.e, n: `Zbirka: ${Z.n}`, s: 'predmeti u iskopinama na Brijunu' }));
    at(PORTS, (k, P) => ({ e: '⛵', n: `Plovidba: ${P.n}`, s: `${P.h} h · ${Object.keys(P.m).map(it => ITEMS[it].n.toLowerCase()).join(', ')}` }));
    BROD.buy.forEach((B, i) => { if (i && B.lv === L) open.push({ e: '⛵', n: `${i + 1}. brod`, s: 'kupuje se u luci na Brijunu' }); });
    if (L === VB.lv) open.push({ e: '🏯', n: 'Tvrđava na Školjiću', s: 'vojska, obrane i napadi na tuđe tvrđave' });
    TVR.forEach((T, l) => { if (T && l > 1 && T.lv === L) open.push({ e: '🏯', n: `Tvrđava razine ${l}`, s: 'nadogradnja kod majstora' }); });
    if (L % 5 === 0) reward.push({ e: '🟫', n: `${PLOT5} besplatnih polja`, s: 'postavi ih u 🛒 Gradi' });
    for (let n = LAND.start; n < LAND.max; n += LAND.step) if (landLv(n) === L) open.push({ e: '🗺️', n: `Proširenje zemlje na ${n + LAND.step} × ${n + LAND.step}`, s: 'u 🛒 Gradi → Zemlja' });
    return { reward, open };
  }

  /** dio imanja koji vidi susjed */
  function publicView(f) {
    return { nm: f.nm || '', lv: f.lv, xp: f.xp, hl: f.hl || 0, gcd: f.gcd || {}, zid: f.zid || 0, skl: f.skl || 0, bun: f.bun || 0, luk: f.luk || 0, ups: f.ups || [], plots: f.plots, trees: f.trees, pens: f.pens, land: f.land, i2: f.i2 || 0, i3: f.i3 || 0, i4: f.i4 || 0, gr: f.gr ? { n: Math.floor(f.gr.n), z: f.gr.z, r: f.gr.r, b: Object.fromEntries(Object.keys(f.gr.b).map(k => [k, { k: f.gr.b[k].k, p: f.gr.b[k].p, l: f.gr.b[k].l, e: f.gr.b[k].e }])) } : null, ar: f.ar ? { l: f.ar.l, e: f.ar.e || 0, ev: f.ar.ev ? { k: f.ar.ev.k, t: f.ar.ev.t, e: f.ar.ev.e, n: (f.ar.ev.v || []).length } : null } : null, br: f.br ? { v: f.br.v.map(b => b ? { to: b.to, t: b.t, e: b.e } : null) } : null, sel: f.sel ? { n: Math.floor(f.sel.n), z: f.sel.z } : null, pos: f.pos, kam: f.kam ? { p: f.kam.p, l: f.kam.l, j: f.kam.j ? { e: f.kam.j.e } : null } : null, isk: f.isk ? { p: f.isk.p } : null, muz: f.muz ? { p: f.muz.p, l: f.muz.l, n: artN(f) } : null, sf: f.sf ? { z: Object.fromEntries(Object.keys(f.sf.z).map(k => { const Z = f.sf.z[k]; return [k, { p: Z.p, v: Z.v, g: Z.g }]; })) } : null, vb: vbPublic(f.vb), bld: Object.fromEntries(Object.keys(f.bld).map(k => [k, { l: f.bld[k].l, q: f.bld[k].q.map(j => ({ r: j.r, e: j.e })) }])) };
  }

  // sigurnost: tablice u koje se gleda po ključu iz preglednika nemaju prototip, pa npr. CROPS.constructor ne postoji
  // (inače bi se "constructor" prihvatio kao usjev, cijena bi bila undefined, a novčići NaN = beskonačno)
  for (const T of [ITEMS, CROPS, TREES, ANIMALS, BUILDINGS, RECIPES, DECOS, TAX, LAWS, RAIDS, WILD, TROOPS, DEF, VOJARNE, SIZE, SPECIAL, UPS_PLAIN, WEATHER, EVENTS, PORTS, SAFARI, BRG, SMJENE, ZB, ART, TIPOVI, GRAD]) Object.setPrototypeOf(T, null);

  const api = {
    NAME, NAME_MAX, farmName, feedFor, WEATHER, weatherAt, SNOW, snowSeason, snowAt, slowEnd, slowWork, setWeather: k => { fixedW = k || null; }, GUARD_REST, guardReady, RAIN, HAIL, FROST, hailTick, GROW_RATE, FERT, fertCost, lvCoins, LEVEL_DUK_OLD, DAILY, WILD, RARITY, HUNT, wildTick, wildTier, wildCoins, FISH, FISHING, baitOf, TRADE, tradeOffer, tradeAnswer, tradeCancel, tradeClean, tradeTxt, tradeWhy, RAIDS, RAID, raid, ORDER_SLOTS, ordersOf, SPECIAL, makeSpecial, raidCheck, repairCost, HOUSE, houseOf, houseUp, capOf, ITEMS, CROPS, TREES, ANIMALS, BUILDINGS, RECIPES, DECOS, DECO_MAX, LAND, SIZE, landCost, landLv, ISLE, isleCost, isleLv, NOVI, noviCost, noviLv, onNovi, GR, GRSTUP, GRAD, GRKUCA, GRSHOP, grItems, grCount, grMax, grNet, grCap, grNear, grStock, grRate, grTax, grUpInfo, grCash, grTick, BRIJUN, brijunCost, brijunLv, onBrijun, ARENA_AT, PORT_AT, ARENA, arLv, arHas, arNext, arLuck, EVENTS, EVENT, evPay, arenaVisit, SAFARI, BOJE, SF, sfAlbum, sfRate, sfBuy, sfFood, sfSell, sfOdds, sfCash, sfReady, TUR, TIPOVI, TUR_LOST, tuStars, tuMax, tuGuides, tuWhy, tuPay, tuReady, onBrijunRect, BRG, brgOf, SMJENE, kamUp, KAM, kamY, ZB, ART, artFull, artN, artDup, ISK, iskLop, MUZ, MUZ_H, muzShow, muzRate, muzCash, PORTS, BROD, brodHold, brodMs, portAsk, brodDeal, brodReady, noSteal, xpAll, bldMax, LV_OLD, MARKET, mkCap, mkSrc, mkSat, mkFullLeft, priceMul, sellValue, SLOW, SELO, RANKS, TAX, LAWS, selOf, housing, prosperity, popWant, rankOf, happy, taxRate, selTick, supplyMax, orderBonus, BUNAR, LUKA, baitMax, lands, inLand, onIsle, PLOT5, freePlots, objects, fits, freeSpot, migrate, QMAX, LV_MAX, START, MAX, CAP_STEP, WATER, HELP_DAY, HELP_PAY, GIFT_RCV, BOX_MAX, ORDERS, LEVEL_DUK, MIN, H,
    xpAt, levelOf, cropMs, wiltMs, readyAt, plotState, treeReady, penReady, plotsMax, treesMax, pensMax, plotCost, treeSlotCost, penCost, capCost,
    invCount, has, fmtNeed, producible, newFarm, tick, act, bldJobs, helpLeft, waterable, water, gift, publicView, addXp, unlocksAt,
    VB, TVR, TROOPS, DEF, VOJARNE, NUKE, nukeWhy, BURZA, burzaStep, burzaNew, burzaTrade, KRIPTO, kriptoNew, kriptoFix, kriptoStep, kriptoDay, kriptoLeft, kriptoCost, kriptoVal, kriptoCan, kriptoTrade, KLAN, klanName, klanPayLeft, vojQMax, vbClosed, vbClosedCount, defMul, defUpCost, wallRow, TV_UPTIME, vbLv, onIsleRect, armySpace, queueSpace, armyCount, defCount, vbTick, vbDay, vbHits, vbStructs, posada, vbCheck, lootMax, ugledDelta, npcBase, npcCoins, vbPublic,
    BK, TVR_BK, bkInit, bkCanDrop, bkDeploy, bkStep, bkPct, bkRes, bkRun, bkAuto, attackStart, attackEnd, attackNpcStart, attackNpcEnd,
    B_SPEED, B_UPTIME, SKL, ZID, UP, upMax, bLv, bSpeed, qMaxOf, bUpCost, builders, upsOf, upInfo, upTick, upName,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Farma = api;
})(typeof window !== 'undefined' ? window : globalThis);
