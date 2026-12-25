// Stancija (imanje): pravila (sadnja, rast, berba, uvenuće, spremište, životinje, radionice, narudžbe, razine)
// i server (stanje na računu, vrijeme mjeri server, zalijevanje i darovi među prijateljima, ljestvica, dukati za razinu).
'use strict';
process.env.PORT = 0; process.env.BRK_FARMA_SCALE = '600'; // minuta traje 0,1 s
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const F = require('../public/farma.js');
// sreća (dupli urod) je slučajna: u ostalim testovima je isključena, a posebno se provjerava s rnd = 0
const act0 = F.act; F.act = (f, a, t, r) => act0(f, a, t, r || (() => 0.999));
const MIN = F.MIN;
F.setWeather('oblak'); // vrijeme (kiša, sunce) se posebno provjerava

{ // sadnja, rast, berba
  let t = 1e12;
  const f = F.newFarm(t);
  assert.strictEqual(f.c, F.START.c); assert.strictEqual(f.plots.length, F.START.plots);
  assert.strictEqual(F.plotState(f.plots[0], t), 'ready', 'prvo polje je odmah zrelo');
  assert(F.act(f, { type: 'harvest', i: [0, 1] }, t).ok);
  assert.strictEqual(f.inv.psenica, 2, 'ubrano samo zrelo polje'); assert(f.plots[1].c, 'nezrelo ostaje');
  assert(F.act(f, { type: 'plant', i: [0, 2, 3], c: 'mrkva' }, t).ok);
  assert.strictEqual(f.c, F.START.c - 3 * F.CROPS.mrkva.c);
  assert(F.act(f, { type: 'plant', i: [0], c: 'mrkva' }, t).err, 'zauzeto polje');
  assert(F.act(f, { type: 'plant', i: [4], c: 'lubenica' }, t).err, 'lubenica je zaključana');
  assert(F.act(f, { type: 'harvest', i: [0] }, t + F.cropMs('mrkva') - 1000).err, 'mrkva još raste');
  const r = F.act(f, { type: 'harvest', i: f.plots.map((_, i) => i) }, t + F.cropMs('mrkva'));
  assert(r.ok); assert.strictEqual(r.got.mrkva, 6); assert.strictEqual(r.got.psenica, 2);
  // uvenuće
  F.act(f, { type: 'plant', i: [0], c: 'psenica' }, t);
  assert.strictEqual(F.plotState(f.plots[0], t + 2 * MIN + F.wiltMs('psenica') + 1), 'wilt');
  const w = F.act(f, { type: 'harvest', i: [0] }, t + 2 * MIN + F.wiltMs('psenica') + 1);
  assert(w.ok && !w.got.psenica && !f.plots[0].c, 'uvenulo se samo očisti');
  // prodaja
  const c0 = f.c;
  assert(F.act(f, { type: 'sell', it: 'mrkva', n: 6 }, t).ok);
  assert.strictEqual(f.c, c0 + F.sellValue({}, 'mrkva', 6, t)); assert(f.c - c0 > 5 * F.ITEMS.mrkva.p, 'malo prodaje skoro puna cijena'); assert(!f.inv.mrkva);
  assert(F.act(f, { type: 'sell', it: 'mrkva', n: 1 }, t).err);
  assert(F.act(f, { type: 'sell', it: 'psenica', n: -3 }, t).err, 'negativna prodaja');
  console.log('stancija: sadnja, berba, uvenuće, prodaja ok');
}
{ // spremište, razine, životinje, radionice, stabla, narudžbe
  const t = 1e12;
  const f = F.newFarm(t);
  f.c = 100000;
  f.inv = { psenica: F.START.cap };
  F.act(f, { type: 'plant', i: [2], c: 'psenica' }, t);
  assert(/puno/.test(F.act(f, { type: 'harvest', i: [0, 2] }, t + 3 * MIN).err), 'puno spremište');
  assert(F.act(f, { type: 'upCap' }, t).ok); assert.strictEqual(f.cap, F.START.cap + F.CAP_STEP);
  // razine i otključavanje
  assert.strictEqual(F.levelOf(0), 1); assert.strictEqual(F.levelOf(F.xpAt(5)), 5); assert.strictEqual(F.levelOf(F.xpAt(5) - 1), 4);
  assert(F.act(f, { type: 'buyPlot', x: 5, y: 5 }, t).err, 'na razini 1 nema novih polja');
  const lvUp = F.addXp(f, F.xpAt(10));
  assert.strictEqual(f.lv, 10); assert.strictEqual(lvUp, 9);
  for (let i = 0; i < 4; i++) assert(F.act(f, { type: 'buyPlot', x: 4 + i, y: 3 }, t).ok);
  assert.strictEqual(f.plots.length, F.START.plots + 4);
  assert(F.act(f, { type: 'buyPlot', x: 4, y: 3 }, t).err, 'zauzeto mjesto');
  assert(F.act(f, { type: 'buyPlot', x: 1, y: 1 }, t).err, 'na kući');
  assert(F.act(f, { type: 'buyPlot', x: f.land, y: 0 }, t).err, 'izvan zemlje');
  // životinje: kokoš jede pšenicu i nese jaja
  assert(F.act(f, { type: 'animal', k: 'kokos', x: 6, y: 6 }, t).ok);
  assert(F.act(f, { type: 'collect', i: [0] }, t).err, 'gladna kokoš ne nese');
  assert(F.act(f, { type: 'feed', i: 'all' }, t).ok);
  assert(F.act(f, { type: 'collect', i: 'all' }, t + (F.ANIMALS.kokos.m - 1) * MIN).err);
  assert.strictEqual(F.act(f, { type: 'collect', i: 'all' }, t + F.ANIMALS.kokos.m * MIN).got.jaje, 2);
  assert.strictEqual(f.pens[0].t, 0, 'nakon jaja opet gladna');
  // košnica ne treba hranu
  assert(F.act(f, { type: 'animal', k: 'kosnica', x: 7, y: 6 }, t).ok);
  assert.strictEqual(F.act(f, { type: 'collect', i: [1] }, t + 180 * MIN).got.med, 2);
  // stablo
  assert(F.act(f, { type: 'tree', k: 'loza', x: 6, y: 8 }, t).ok);
  assert(F.act(f, { type: 'pick', i: 'all' }, t + F.TREES.loza.h * F.H - 1000).err);
  assert.strictEqual(F.act(f, { type: 'pick', i: 'all' }, t + F.TREES.loza.h * F.H).got.grozde, 3);
  // radionica: mlin, red poslova
  assert(F.act(f, { type: 'make', r: 'brasno' }, t).err, 'bez mlina');
  assert(F.act(f, { type: 'build', b: 'mlin', x: 7, y: 6 }, t).err, 'zgrada 2 × 2 preko košnice');
  assert(F.act(f, { type: 'build', b: 'mlin', x: 9, y: 8 }, t).ok);
  f.inv.psenica = 20;
  for (let i = 0; i < 3; i++) assert(F.act(f, { type: 'make', r: 'brasno' }, t).ok);
  assert(/Red je pun/.test(F.act(f, { type: 'make', r: 'brasno' }, t).err));
  assert.strictEqual(f.inv.psenica, 11);
  { // otkazivanje prerade: sirovine natrag, red se pomakne naprijed
    const q = f.bld.mlin.q, M = F.RECIPES.brasno.m * MIN, e2 = q[2].e;
    assert.strictEqual(e2, t + 3 * M);
    assert(F.act(f, { type: 'unmake', b: 'mlin', j: 1 }, t + M / 2).ok);
    assert.strictEqual(f.inv.psenica, 11 + F.RECIPES.brasno.in.psenica, 'sirovine vraćene');
    assert.strictEqual(q.length, 2); assert.strictEqual(q[1].e, t + 2 * M, 'sljedeći posao kreće ranije');
    assert(F.act(f, { type: 'unmake', b: 'mlin', j: 0 }, t + M / 2).ok);
    assert.strictEqual(q[0].e, t + M / 2 + M, 'trenutni otkazan, idući kreće odmah');
    assert(F.act(f, { type: 'unmake', b: 'mlin', j: 0 }, t + 2 * M).err, 'gotovo se ne otkazuje');
    assert(F.act(f, { type: 'unmake', b: 'mlin', j: 5 }, t).err);
    f.bld.mlin.q.length = 0; f.inv.psenica = 20;
    for (let i = 0; i < 3; i++) F.act(f, { type: 'make', r: 'brasno' }, t);
  }
  assert.strictEqual(F.act(f, { type: 'takeOut', b: 'mlin' }, t + 2 * F.RECIPES.brasno.m * MIN).got.brasno, 2, 'dva su gotova nakon dva posla');
  assert.strictEqual(f.bld.mlin.q.length, 1);
  // narudžbe
  F.tick(f, t, () => 0.5);
  assert.strictEqual(f.ord.length, F.ORDERS); assert(f.ord.every(o => o.need));
  const o = f.ord[0];
  for (const it in o.need) f.inv[it] = (f.inv[it] || 0) + o.need[it];
  const c0 = f.c, x0 = f.xp;
  assert(F.act(f, { type: 'deliver', id: o.id }, t).ok);
  assert.strictEqual(f.c, c0 + o.c); assert.strictEqual(f.xp, x0 + o.xp);
  assert(f.ord[0].wait > t && !f.ord[0].need);
  F.tick(f, t + 4 * MIN); assert(f.ord[0].need, 'nova narudžba stigla');
  // karta: premještanje, ukrasi, uklanjanje, širenje
  assert(F.act(f, { type: 'move', what: 'b', i: 'mlin', x: 9, y: 9 }, t).ok, 'zgrada se pomakne i preko sebe');
  assert.deepStrictEqual(f.pos.b.mlin, [9, 9]);
  assert(F.act(f, { type: 'move', what: 'h', i: 0, x: 9, y: 8 }, t).err, 'kuća ne može na mlin');
  assert(F.act(f, { type: 'move', what: 'p', i: 0, x: 0, y: 11 }, t).ok);
  assert(F.act(f, { type: 'deco', k: 'cempres', x: 0, y: 10 }, t).ok);
  const nd = f.pos.d.length;
  assert(F.act(f, { type: 'remove', what: 'd', i: nd - 1 }, t).ok); assert.strictEqual(f.pos.d.length, nd - 1);
  { // v2.57.3 (prijedlog #52): do DECO_MAX ukrasa, a od puno cvijeća ljepota (napredak) više ne raste
    const g = JSON.parse(JSON.stringify(f)); g.land = F.LAND.max; g.c = 1e6; assert(F.DECO_MAX >= 400);
    const add = () => { const q = F.freeSpot(g, 1, 1); return F.act(g, { type: 'deco', k: 'staza', x: q[0], y: q[1] }, t); };
    while (g.pos.d.length < 120) assert(add().ok);
    const p120 = F.prosperity(g);
    while (g.pos.d.length < F.DECO_MAX) assert(add().ok);
    assert.strictEqual(F.prosperity(g), p120, 'više ukrasa ne diže napredak');
    const c = g.c; assert(add().err, 'preko granice ne ide'); assert.strictEqual(g.c, c); assert.strictEqual(g.pos.d.length, F.DECO_MAX);
  }
  const nt = f.trees.length;
  assert(F.act(f, { type: 'remove', what: 't', i: 0 }, t).ok); assert.strictEqual(f.trees.length, nt - 1); assert.strictEqual(f.pos.t.length, nt - 1);
  F.act(f, { type: 'plant', i: [1], c: 'psenica' }, t);
  assert(F.act(f, { type: 'remove', what: 'p', i: 1 }, t).err, 'polje s usjevom se ne uklanja');
  const land = f.land;
  assert(F.act(f, { type: 'expand' }, t).ok); assert.strictEqual(f.land, land + F.LAND.step);
  assert(F.act(f, { type: 'buyPlot', x: land, y: land }, t).ok, 'nova zemlja je slobodna');
  // stara imanja bez karte dobiju raspored
  const old = { plots: [{}, {}, { c: 'psenica', t }], trees: [null, { k: 'loza', t }], pens: [{ k: 'kokos', t: 0 }, null], bld: { mlin: { q: [] } } };
  assert(F.migrate(old)); assert.strictEqual(old.trees.length, 1); assert.strictEqual(old.pens.length, 1);
  assert.strictEqual(old.pos.p.length, 3); assert(old.pos.b.mlin);
  const os = F.objects(old); for (const a of os) for (const b of os) if (a !== b) assert(!(a.x < b.x + b.sw && b.x < a.x + a.sw && a.y < b.y + b.sh && b.y < a.y + a.sh), 'bez preklapanja');
  console.log('stancija: spremište, razine, štala, voćnjak, radionice, narudžbe, karta ok');
}
{ // v2.26: sadržaj za više razine i dodatna mjesta za narudžbe
  const t = 1e12;
  // katalog je ispravan: svaki recept ima radionicu, sastojke iz spremišta i otključava se nakon radionice i sastojaka
  const lvOf = it => F.CROPS[it] ? F.CROPS[it].lv : (Object.values(F.TREES).find(T => T.it === it) || Object.values(F.ANIMALS).find(A => A.it === it) || {}).lv || (F.RECIPES[it] && F.RECIPES[it].lv) || Math.min(...Object.values(F.PORTS).filter(P => P.m[it]).map(P => P.lv)); // građa (m_) stiže brodom
  for (const k in F.RECIPES) {
    const R = F.RECIPES[k]; assert(F.ITEMS[k] && F.BUILDINGS[R.b], k);
    assert(R.lv >= F.BUILDINGS[R.b].lv, k + ' prije radionice');
    for (const it in R.in) { assert(F.ITEMS[it], k + ': ' + it); assert(lvOf(it) <= R.lv, `${k}: ${it} se otključava kasnije`); }
  }
  for (const k in F.TREES) assert(F.ITEMS[F.TREES[k].it], k);
  for (const k in F.ANIMALS) { assert(F.ITEMS[F.ANIMALS[k].it], k); for (const it in F.ANIMALS[k].f || {}) assert(F.CROPS[it] && F.CROPS[it].lv <= F.ANIMALS[k].lv, k + ' hrana'); }
  for (const k in F.CROPS) assert(F.ITEMS[k], k);
  // nešto novo se otključava i na višim razinama
  const unl = L => [F.CROPS, F.TREES, F.ANIMALS, F.BUILDINGS, F.RECIPES, F.DECOS].reduce((a, o) => a + Object.values(o).filter(x => x.lv === L).length, 0);
  for (let L = 13; L <= 27; L++) assert(unl(L) > 0 || unl(L - 1) > 0, 'razina ' + L + ' nešto donosi');
  assert(F.producible(25).includes('ajvar') && !F.producible(21).includes('ajvar'), 'narudžbe traže nove stvari tek kad ih možeš napraviti');
  // dodatna mjesta za narudžbe (za novčiće Stancije)
  const f = F.newFarm(t); F.tick(f, t);
  assert.strictEqual(f.ord.length, F.ORDERS);
  assert(/razini 8/.test(F.act(f, { type: 'orderSlot' }, t).err), 'zaključano');
  f.lv = 8; f.c = 1000;
  assert(F.act(f, { type: 'orderSlot' }, t).err, 'premalo novčića');
  f.c = 7000;
  assert(F.act(f, { type: 'orderSlot' }, t).ok); assert.strictEqual(f.c, 5500); assert.strictEqual(f.os, 1);
  F.tick(f, t); assert.strictEqual(f.ord.length, F.ORDERS + 1); assert(f.ord[F.ORDERS].need, 'nova narudžba odmah stiže');
  assert(/razini 15/.test(F.act(f, { type: 'orderSlot' }, t).err));
  f.lv = 15; assert(F.act(f, { type: 'orderSlot' }, t).ok); assert.strictEqual(f.c, 500);
  F.tick(f, t); assert.strictEqual(f.ord.length, F.ORDERS + 2);
  assert(F.act(f, { type: 'orderSlot' }, t).err, 'najviše 5');
  // nove zgrade se grade i rade (kužina: maneštra)
  const g = F.newFarm(t); g.lv = 16; g.c = 10000; g.inv = { krumpir: 3, kukuruz: 2, patlidzan: 2 };
  const sp = F.freeSpot(g, 2, 2); assert(F.act(g, { type: 'build', b: 'kuzina', x: sp[0], y: sp[1] }, t).ok);
  assert(F.act(g, { type: 'make', r: 'manestra' }, t).ok);
  assert(F.act(g, { type: 'takeOut', b: 'kuzina' }, t + F.RECIPES.manestra.m * MIN).ok); assert.strictEqual(g.inv.manestra, 1);
  console.log('stancija: sadržaj za više razine i dodatna mjesta za narudžbe ok');
}
{ // v2.52: razine 31–40, otok Brijun, Arena, brodovi i priredbe
  const t = 1e12, B = F.BRIJUN;
  // stari igrači na razini 30 kreću od 30, a višak iskustva ostaje za ljestvicu
  { const f = F.newFarm(t); delete f.xv; f.lv = 30; f.xp = 60000; F.migrate(f); assert.strictEqual(f.lv, 30); assert.strictEqual(f.xp, F.xpAt(30)); assert.strictEqual(F.xpAll(f), 60000); F.addXp(f, 1); assert.strictEqual(f.lv, 30); F.migrate(f); assert.strictEqual(F.xpAll(f), 60001, 'samo jednom'); F.addXp(f, 6000); assert.strictEqual(f.lv, 31); }
  { const f = F.newFarm(t); delete f.xv; f.lv = 12; f.xp = F.xpAt(12) + 5; F.migrate(f); assert.strictEqual(f.xp, F.xpAt(12) + 5); assert(!f.xo); }
  for (let L = 2; L <= F.LV_MAX; L++) assert(F.xpAt(L) > F.xpAt(L - 1), 'xp ' + L);
  assert.strictEqual(F.levelOf(1e9), 40);
  for (let L = 31; L <= 40; L++) { assert(F.unlocksAt(L).open.length >= 4, 'razina ' + L); assert(F.plotsMax(L) > F.plotsMax(L - 1)); }
  assert.strictEqual(F.plotsMax(40), F.MAX.plots); assert.strictEqual(F.treesMax(40), F.MAX.trees); assert.strictEqual(F.pensMax(40), F.MAX.pens); assert.strictEqual(F.plotsMax(30), 86);
  const f = F.newFarm(t); f.c = 1e7; f.cap = 5000; f.lv = 30; f.xp = F.xpAt(30);
  assert(/razini 31/.test(F.act(f, { type: 'brijun' }, t).err)); assert(F.act(f, { type: 'arena', c: 5 }, t).err); assert(F.act(f, { type: 'brod', to: 'trst', cargo: { vino: 20 } }, t).err); assert(F.act(f, { type: 'istovar' }, t).err); assert(F.act(f, { type: 'kupiBrod' }, t).err); assert(F.act(f, { type: 'priredbaKraj' }, t).err); assert(F.act(f, { type: 'priredba', k: 'koncert' }, t).err);
  f.lv = 31; f.xp = F.xpAt(31);
  let c = f.c; assert(F.act(f, { type: 'brijun' }, t).ok); assert.strictEqual(f.c, c - B.c); assert.strictEqual(f.i3, B.start);
  assert(F.inLand(f, B.x, B.y) && !F.inLand(f, B.x + B.start, B.y), 'zemlja na Brijunu');
  assert(!F.fits(f, F.ARENA_AT[0] + 1, F.ARENA_AT[1] + 1, 1, 1), 'na Areni se ne gradi'); assert(!F.fits(f, F.PORT_AT[0], F.PORT_AT[1], 1, 1));
  assert(F.act(f, { type: 'deco', k: 'fontana', x: B.x + 1, y: B.y + 1 }, t).ok, 'ukras na Brijunu');
  assert(F.act(f, { type: 'move', what: 'r', i: 0, x: B.x, y: B.y }, t).err, 'Arena se ne miče'); assert(/razini 33/.test(F.act(f, { type: 'brijun' }, t).err));
  // Arena: prilozi
  const P1 = F.ARENA[1]; c = f.c;
  for (const x of [NaN, -5, 0, '1e', null]) assert(F.act(f, { type: 'arena', c: x }, t).err, 'krivi iznos ' + x);
  assert(F.act(f, { type: 'arena', it: 'constructor', n: 1 }, t).err); assert(F.act(f, { type: 'arena', it: 'psenica', n: 1 }, t).err); assert(F.act(f, { type: 'arena', it: 'kruh', n: 5 }, t).err, 'nemaš kruha'); assert.strictEqual(f.c, c);
  assert(F.act(f, { type: 'arena', c: 1000 }, t).ok); assert.strictEqual(f.ar.c, 1000); assert.strictEqual(f.c, c - 1000);
  assert(F.act(f, { type: 'arena', c: Infinity }, t).ok); assert.strictEqual(f.c, c - P1.c, 'ne uzima više nego treba'); assert(F.act(f, { type: 'arena', c: 10 }, t).err);
  for (const it in P1.need) f.inv[it] = P1.need[it] + 3;
  for (const it in P1.need) assert(F.act(f, { type: 'arena', it, n: 999 }, t).ok);
  for (const it in P1.need) assert.strictEqual(f.inv[it], 3);
  assert.strictEqual(f.ar.e, t + P1.h * F.H); assert(F.act(f, { type: 'arena', c: 1 }, t).err, 'radovi traju');
  const ob = F.orderBonus(f); F.tick(f, t + P1.h * F.H - 1); assert.strictEqual(f.ar.l, 0); F.tick(f, t + P1.h * F.H); assert.strictEqual(f.ar.l, 1); assert(Math.abs(F.orderBonus(f) - ob - 0.05) < 1e-9);
  assert(f.upd.some(u => u.k === 'r' && u.l === 1)); f.lv = 31; assert(/razina 32/.test(F.act(f, { type: 'arena', c: 1 }, t).err), 'druga faza traži razinu 32');
  // sve faze: roba postoji i otključana je do tada
  F.ARENA.forEach((P, l) => { if (P) for (const it in P.need) { assert(F.ITEMS[it], it); const R = F.RECIPES[it]; assert(!R || R.lv <= F.arLv(l), `faza ${l}: ${it}`); if (it.startsWith('m_')) assert(Object.values(F.PORTS).some(q => q.m[it] && q.lv <= F.arLv(l)), `faza ${l}: ${it}`); } });
  for (const k in F.EVENTS) for (const it in F.EVENTS[k].need) assert(F.RECIPES[it], it);
  // brodovi
  const t2 = t + 5 * F.H; f.inv = { vino: 30, psenica: 50 }; f.lv = 31; f.xp = F.xpAt(31);
  assert(F.act(f, { type: 'brod', to: 'trst', cargo: {} }, t2).err); assert(F.act(f, { type: 'brod', to: 'trst', cargo: { psenica: 20 } }, t2).err, 'samo proizvodi'); assert(/najviše 20/.test(F.act(f, { type: 'brod', to: 'trst', cargo: { vino: 21 } }, t2).err));
  assert(F.act(f, { type: 'brod', to: 'trst', cargo: { vino: -3, ulje: 5 } }, t2).err); assert(F.act(f, { type: 'brod', to: 'constructor', cargo: { vino: 20 } }, t2).err); assert(F.act(f, { type: 'brod', to: 'venecija', cargo: { vino: 20 } }, t2).err, 'Venecija od 32'); assert.strictEqual(f.inv.vino, 30);
  const D = F.brodDeal('trst', { vino: 20 }, t2); assert(D.v >= 20 * F.ITEMS.vino.p && D.m.m_mramor >= 1);
  assert(F.act(f, { type: 'brod', to: 'trst', cargo: { vino: 20 } }, t2, () => 0.5).ok); assert.strictEqual(f.inv.vino, 10); assert(F.act(f, { type: 'brod', to: 'trst', cargo: { vino: 10 } }, t2).err, 'nema slobodnog broda');
  assert(F.act(f, { type: 'istovar' }, t2 + F.H).err); c = f.c; const u1 = F.act(f, { type: 'istovar' }, t2 + 2 * F.H); assert(u1.ok); assert.strictEqual(f.c, c + D.c); assert.strictEqual(f.inv.m_mramor, D.m.m_mramor); assert.strictEqual(f.br.v[0], null); assert(F.act(f, { type: 'istovar' }, t2 + 2 * F.H).err, 'samo jednom');
  f.inv.vino = 20; F.act(f, { type: 'brod', to: 'trst', cargo: { vino: 20 } }, t2, () => 0.01); f.cap = 1; assert(/puno/.test(F.act(f, { type: 'istovar' }, t2 + 2 * F.H).err)); f.cap = 5000; c = f.c; assert(/Gusari/.test(F.act(f, { type: 'istovar' }, t2 + 2 * F.H).msg)); assert.strictEqual(f.c, c + Math.round(D.c * 0.8));
  f.lv = 31; assert(/razini 33/.test(F.act(f, { type: 'kupiBrod' }, t2).err)); f.lv = 36; assert(F.act(f, { type: 'kupiBrod' }, t2).ok); assert(F.act(f, { type: 'kupiBrod' }, t2).ok); assert(F.act(f, { type: 'kupiBrod' }, t2).err); assert.strictEqual(f.br.v.length, 3);
  for (const k in F.PORTS) { const q = F.portAsk(k, t); assert.strictEqual(q.length, 3); assert.strictEqual(new Set(q).size, 3); assert.deepStrictEqual(q, F.portAsk(k, t)); }
  // priredba i gosti
  assert(/fazo|faze/.test(F.act(f, { type: 'priredba', k: 'koncert' }, t2).err)); f.ar.l = 3; assert.strictEqual(F.housing(f), F.SELO.base + 30);
  const E = F.EVENTS.koncert; assert(F.act(f, { type: 'priredba', k: 'koncert' }, t2).err, 'nema robe'); f.inv = Object.assign({}, E.need); assert(F.act(f, { type: 'priredba', k: 'koncert' }, t2).ok); assert(!f.inv.vino);
  const g = F.newFarm(t); assert(F.arenaVisit(f, 1, g, 2, 'Gost', t2, 'd1').err, 'gost premale razine'); g.lv = 6; g.xp = F.xpAt(6); const gc = g.c;
  assert(F.arenaVisit(f, 1, g, 2, 'Gost', t2, 'd1').ok); assert.strictEqual(g.c, gc + E.v); assert(F.arenaVisit(f, 1, g, 2, 'Gost', t2, 'd1').err, 'jednom'); assert(F.arenaVisit(f, 1, f, 1, 'Ja', t2, 'd1').err);
  g.evd.n = F.EVENT.perDay; f.ar.ev.v = [9]; assert(F.arenaVisit(f, 1, g, 2, 'Gost', t2, 'd1').err, 'dnevna granica');
  assert(F.act(f, { type: 'priredbaKraj' }, t2).err); c = f.c; assert(F.act(f, { type: 'priredbaKraj' }, t2 + E.h * F.H).ok); assert.strictEqual(f.c, c + Math.round(E.c * 1.05)); f.inv = Object.assign({}, E.need); assert(/čisti/.test(F.act(f, { type: 'priredba', k: 'koncert' }, t2 + E.h * F.H).err)); assert(F.act(f, { type: 'priredba', k: 'koncert' }, t2 + E.h * F.H + F.EVENT.cd).ok);
  const pv = F.publicView(f); assert.strictEqual(pv.i3, B.start); assert.strictEqual(pv.ar.l, 3); assert(!pv.ar.g && !pv.ar.ev.v, 'susjed ne vidi popis gostiju');
  // građu ne kradu i ne jede je selo
  { const v = F.newFarm(t), a2 = F.newFarm(t); v.lv = a2.lv = 20; a2.c = 1e4; v.inv = { m_mramor: 50 }; assert(F.raid(v, 1, a2, 2, 'A', 'lisica', t, 'd', () => 0.5).err, 'građa se ne krade'); }
  f.sel = { n: 5, t: t2, b: 0, s: 0, x: 'srednji', z: null, zt: 0 }; f.inv = { m_mramor: 5 }; assert(F.act(f, { type: 'opskrba', it: 'm_mramor', n: 1 }, t2).err);
  // vila, dvorac i radionice do ★7
  { const h = F.newFarm(t); h.c = 1e6; h.lv = 40; h.xp = F.xpAt(40); h.hl = 3; h.bld.mlin = { q: [], l: 5 }; h.pos.b.mlin = [8, 8]; assert(F.upInfo(h, 'b:mlin').lock); assert(F.act(h, { type: 'house' }, t).ok); assert(!F.upInfo(h, 'b:mlin').lock); assert(F.act(h, { type: 'up', k: 'b:mlin' }, t).ok); F.tick(h, t + 10 * F.H); assert.strictEqual(h.bld.mlin.l, 6); assert(F.upInfo(h, 'b:mlin').lock); assert(F.act(h, { type: 'house' }, t).ok); assert(F.act(h, { type: 'house' }, t).err); assert(!F.upInfo(h, 'b:mlin').lock); assert(F.B_SPEED[7] && F.B_UPTIME[7]); }
  console.log('stancija: razine 31–40, Brijun, Arena, brodovi i priredbe ok');
}
{ // v2.53: safari park
  const t = 1e12, B = F.BRIJUN, H = F.H, act = (f, a, at, x) => F.act(f, a, at, () => x == null ? 0.999 : x);
  const f = F.newFarm(t); f.lv = 40; f.xp = F.xpAt(40); f.c = 1e6; f.cap = 9999; for (const k in F.ITEMS) f.inv[k] = 200;
  const at = { x: B.x + 7, y: B.y + 7 };
  assert(/Brijunu/.test(act(f, { type: 'nastamba', k: 'zebra', ...at }, t).err));
  f.i3 = 10; f.ar = { l: 0, c: 0, g: {}, e: 0 }; f.br = { v: [null] };
  for (const k of ['constructor', '__proto__', 'nema']) for (const type of ['nastamba', 'safKupi', 'safPar', 'safMlado', 'safHrani']) assert(act(f, { type, k, ...at }, t).err, type + ' ' + k);
  assert(act(f, { type: 'nastamba', k: 'zebra', x: 10, y: 15 }, t).err, 'samo na Brijunu'); assert(act(f, { type: 'nastamba', k: 'zebra', x: B.x + 8, y: B.y + 8 }, t).err, 'izvan kupljenog');
  f.lv = 32; assert(/razina 33/.test(act(f, { type: 'nastamba', k: 'zebra', ...at }, t).err)); f.lv = 40;
  let c = f.c; assert(act(f, { type: 'nastamba', k: 'zebra', ...at }, t).ok); assert.strictEqual(f.c, c - F.SAFARI.zebra.c + F.SAFARI.zebra.a * F.BOJE[0].r);
  assert(act(f, { type: 'nastamba', k: 'zebra', x: B.x + 1, y: B.y + 1 }, t).err); assert(!F.fits(f, at.x + 1, at.y + 1, 1, 1));
  assert(act(f, { type: 'move', what: 'n', i: 'zebra', x: 10, y: 15 }, t).err); assert(act(f, { type: 'move', what: 'n', i: '__proto__', x: 1, y: 1 }, t).err);
  // ulaznice: najviše za vrijeme dok su site, i kupnja ne diže zaradu unatrag
  const r1 = F.sfRate(f, 'zebra'); assert(act(f, { type: 'safPar', k: 'zebra' }, t).err, 'treba par');
  assert(act(f, { type: 'safKupi', k: 'zebra' }, t + H).ok); assert(Math.abs(f.sf.c - r1) < 1e-6);
  assert(Math.abs(F.sfCash(f, t + 99 * H) - (r1 + 11 * F.sfRate(f, 'zebra'))) < 1e-6, 'gladne ne zarađuju');
  assert(/site/.test(act(f, { type: 'safHrani' }, t + H).err)); assert(act(f, { type: 'safPar', k: 'zebra' }, t + 2 * H).ok); assert(act(f, { type: 'safPar', k: 'zebra' }, t + 2 * H).err);
  assert(act(f, { type: 'safMlado', k: 'zebra', keep: 1 }, t + 3 * H).err); assert(f.sf.z.zebra.b.v == null, 'boja se ne zna unaprijed');
  c = f.c; const m = act(f, { type: 'safMlado', k: 'zebra', keep: 1 }, t + 12 * H); assert(m.ok && /zlatna/.test(m.msg), m.msg); assert.deepStrictEqual(f.sf.z.zebra.v, [0, 0, 3]); assert.strictEqual(f.c, c + F.SAFARI.zebra.a * 400);
  c = f.c; const cash = Math.floor(f.sf.c); assert(act(f, { type: 'safBlagajna' }, t + 12 * H).ok); assert.strictEqual(f.c, c + cash); assert(act(f, { type: 'safBlagajna' }, t + 12 * H).err);
  assert(act(f, { type: 'safPar', k: 'zebra' }, t + 13 * H).err, 'gladne'); assert(act(f, { type: 'safHrani', k: 'zebra' }, t + 13 * H).ok); assert.strictEqual(f.inv.psenica, 200 - 20 - 30);
  // puna nastamba: zadržano mladunče mijenja najobičniju životinju
  f.sf.z.zebra.v = [0, 1, 1, 1, 1, 1]; assert(act(f, { type: 'safKupi', k: 'zebra' }, t + 13 * H).err);
  f.sf.z.zebra.b = { e: t, v: 0 }; assert(act(f, { type: 'safMlado', k: 'zebra', keep: 1 }, t + 13 * H).err); f.sf.z.zebra.b.v = 2; assert(act(f, { type: 'safMlado', k: 'zebra', keep: 1 }, t + 13 * H).ok); assert.deepStrictEqual(f.sf.z.zebra.v, [1, 1, 1, 1, 1, 2]);
  assert(F.sfOdds([3, 3])[3] > F.sfOdds([0, 0])[3]); assert(Math.abs(F.sfOdds([1, 2]).reduce((a, b) => a + b) - 1) < 1e-9);
  const pv = F.publicView(f); assert.strictEqual(pv.sf.z.zebra.v.length, 6); assert(!('c' in pv.sf)); assert(F.objects(pv).some(o => o.w === 'n'));
  console.log('stancija: safari park ok');
}
{ // 🏙️ v2.61: grad na Novigradu
  const t = 1e12, H = F.H, N = F.NOVI, act = (f, a, at) => F.act(f, a, at || t, () => 0.999);
  const f = F.newFarm(t); f.lv = 24; f.xp = F.xpAt(24); f.c = 1e7; f.cap = 99999; for (const k in F.ITEMS) f.inv[k] = 500;
  assert(/razini 25/.test(act(f, { type: 'novigrad' }).err)); for (const type of ['grCesta', 'grGradi', 'grUp', 'grPuni', 'grUzmi']) assert(act(f, { type, k: 'kuca', id: 1, x: N.x, y: N.y }).err, type);
  f.lv = 40; f.xp = F.xpAt(40); assert(act(f, { type: 'novigrad' }).ok); assert.strictEqual(f.c, 1e7 - N.c); assert.strictEqual(f.i4, N.start); assert.strictEqual(F.objects(f).filter(o => o.w === 'g').length, 1);
  while (f.i4 < N.max) assert(act(f, { type: 'novigrad' }).ok); assert(act(f, { type: 'novigrad' }).err);
  const X = N.x, Y = N.y + 6, B = (k, x, y) => act(f, { type: 'grGradi', k, x, y }), last = () => f.gr.b[f.gr.q];
  for (const k of ['constructor', '__proto__', 'nema', 'vijecnica', 'skola']) assert(B(k, X, Y + 1).err, k);
  assert(act(f, { type: 'grCesta', x: 2, y: 2 }).err, 'samo u Novigradu'); assert(B('kuca', N.x - 1, Y + 1).err); assert(B('kuca', X + 4, N.y + 4).err, 'zauzeto');
  for (let x = X; x < X + 16; x++) if (F.fits(f, x, Y, 1, 1)) assert(act(f, { type: 'grCesta', x, y: Y }).ok);
  // nespojena kuća nema građana, spojena ima
  assert(/Spoji/.test(B('kuca', X, Y + 5).msg)); F.tick(f, t + 5 * H); assert.strictEqual(f.gr.n, 0); assert(act(f, { type: 'move', what: 'g', i: f.gr.q, x: 5, y: 5 }).err); assert(act(f, { type: 'move', what: 'g', i: f.gr.q, x: X, y: Y + 1 }).ok);
  let now = t + 5 * H; const adv = h => { now += h * H; F.tick(f, now); };
  assert(B('kuca', X + 2, Y + 1).ok); assert(B('kuca', X, Y - 2).ok); assert(B('kuca', X + 2, Y - 2).ok); assert(/narasti/.test(B('kuca', X + 6, Y + 1).err)); adv(10); assert.strictEqual(f.gr.n, 24); assert.strictEqual(f.gr.z, 1);
  assert(f.gr.c >= F.GRSTUP[1].c); let c = f.c; const cash = F.grCash(f); assert(act(f, { type: 'grUzmi' }, now).ok); assert.strictEqual(f.c, c + cash); assert(act(f, { type: 'grUzmi' }, now).err);
  adv(100); assert(f.gr.c <= 24 * F.GR.tax * F.GR.bank + 1e-6, 'porez se skuplja najviše 12 h');
  // nadogradnja kuće: treba vodotoranj blizu, roba i vrijeme
  assert(/Vodotoranj/.test(act(f, { type: 'grUp', id: 2 }, now).err)); assert(B('vodotoranj', X + 4, Y + 1).ok); assert(act(f, { type: 'grUp', id: 2 }, now).ok); assert(act(f, { type: 'grUp', id: 2 }, now).err); assert.strictEqual(f.inv.kruh, 494);
  F.tick(f, now + 5 * F.MIN - 1); assert.strictEqual(f.gr.b[2].l, 1); F.tick(f, now + 5 * F.MIN); assert.strictEqual(f.gr.b[2].l, 2); now += 5 * F.MIN;
  { const g = JSON.parse(JSON.stringify(f)); g.gr.b[6].p = [X + 14, Y + 1]; assert(/Vodotoranj/.test(act(g, { type: 'grUp', id: 3 }, now).err), 'predaleko'); }
  // trgovina: samo svoja roba, polica, prodaja s vremenom, ništa se ne stvara ni ne gubi
  assert(B('pekarnica', X + 8, Y + 1).ok); const id = f.gr.q; for (const it of ['vino', 'psenica', 'constructor', '__proto__']) assert(act(f, { type: 'grPuni', id, it, n: 5 }, now).err, it);
  for (const n of [0, -5, NaN, 'x']) assert(act(f, { type: 'grPuni', id, it: 'kruh', n }, now).err); assert(act(f, { type: 'grPuni', id, it: 'kruh', n: 999 }, now).ok); assert.strictEqual(f.gr.b[id].s.kruh, 30); assert.strictEqual(f.inv.kruh, 464); assert(act(f, { type: 'grPuni', id, it: 'kruh', n: 1 }, now).err);
  adv(5); const sh = f.gr.b[id]; assert(F.grStock(sh) < 30 && F.grStock(sh) > 0); assert(Math.abs(sh.c - (30 - F.grStock(sh)) * F.ITEMS.kruh.p * F.GR.mul) < 1e-6);
  { const g = JSON.parse(JSON.stringify(f)), h = JSON.parse(JSON.stringify(f)); F.grTick(g, now + 9 * H); for (let i = 1; i <= 9; i++) F.grTick(h, now + i * H); assert(Math.abs(g.gr.c - h.gr.c) < 1e-6 && Math.abs(g.gr.b[id].c - h.gr.b[id].c) < 1e-6, 'isto je i kad igrač nije bio tu'); }
  adv(99); assert.strictEqual(F.grStock(sh), 0); assert(Math.abs(sh.c - 30 * F.ITEMS.kruh.p * F.GR.mul) < 1e-6);
  act(f, { type: 'grPuni', id, it: 'torta', n: 3 }, now); const tor = f.inv.torta; assert(act(f, { type: 'remove', what: 'g', i: id }, now).ok); assert.strictEqual(f.inv.torta, tor + 3); assert(!f.gr.b[id]); assert(act(f, { type: 'remove', what: 'g', i: 1 }, now).err, 'vijećnica ostaje');
  // kuća preseljena s farme: njezini stanovnici su u gradu, ne u selu
  { f.pos.d = [['palaca', 1, 1]]; const h0 = F.housing(f), c0 = F.grCap(f, F.grNet(f)); assert(act(f, { type: 'move', what: 'd', i: 0, x: X + 10, y: Y + 1 }, now).ok); assert.strictEqual(F.housing(f), h0 - 16); assert.strictEqual(F.grCap(f, F.grNet(f)), c0 + 16); }
  // bez ceste sve stane; najveći grad je dostižan i stane na otok
  const r0 = f.gr.r; f.gr.r = []; F.tick(f, now + 48 * H); assert.strictEqual(Math.round(f.gr.n), 0); assert.strictEqual(f.gr.z, 1, 'stupanj ostaje'); f.gr.r = r0;
  for (let z = 1; z < F.GRSTUP.length; z++) { const S = F.GRSTUP[z - 1], l = [2, 3, 4, 5][z - 1]; assert(S.k * F.GRKUCA[l].cap >= F.GRSTUP[z].p, 'stupanj ' + z); }
  for (let i = 2; i < F.GRKUCA.length; i++) for (const k of F.GRKUCA[i].u) assert(F.GRAD[k].z <= F.GRKUCA[i].z);
  for (let i = 2; i < F.GRKUCA.length; i++) for (const it in F.GRKUCA[i].need) assert(F.RECIPES[it].lv <= N.lv, it);
  assert.strictEqual(F.publicView(f).gr.c, undefined);
  console.log('stancija: grad na Novigradu ok');
}
{ // 🧳 v2.59: turisti na Brijunu
  const t = 1e12, H = F.H, U = F.TUR, B = F.BRIJUN;
  const mk = () => { const f = F.newFarm(t); f.lv = 40; f.xp = F.xpAt(40); f.c = 0; f.cap = 99999; f.bld = { pekara: { q: [] } }; for (const k in F.ITEMS) f.inv[k] = 500; return f; };
  { const f = mk(); F.tick(f, t); assert(!f.tu, 'bez Brijuna nema turista'); for (const type of ['tuDaj', 'tuVodi', 'tuGotov', 'tuNasao', 'tuOtpravi']) assert(F.act(f, { type, id: 1 }, t).err); }
  const isl = f => { f.i3 = 16; f.ar = { l: 1, c: 0, g: {}, e: 0 }; f.br = { v: [null] }; f.sf = { t, c: 0, al: {}, z: { zebra: { p: [B.x + 1, B.y + 9], v: [0], g: t + 9 * H, b: null } } }; return f; };
  const f = isl(mk()); F.tick(f, t); assert.strictEqual(f.tu.g.length, 1);
  F.tick(f, t + U.every); assert.strictEqual(f.tu.g.length, 2); F.tick(f, t + 99 * H); assert.strictEqual(f.tu.g.length, U.max, 'ne odlaze i ne gomilaju se');
  // zalihe: novi stiže tek nakon čekanja, a "Isprati" traje dulje
  let now = t + 99 * H; F.act(f, { type: 'tuOtpravi', id: f.tu.g[0].id }, now); F.tick(f, now + U.skip - 1); assert.strictEqual(f.tu.g.length, U.max - 1); F.tick(f, now + U.skip); assert.strictEqual(f.tu.g.length, U.max);
  const one = g => { const f = isl(mk()); f.tu = { t: t + 99 * H, q: 1, b: 0, n: 0, g: [Object.assign({ id: 1, k: 'izletnik', i: 0, c: 100, xp: 20 }, g)] }; return f; };
  { // roba
    const f = one({ w: 'r', need: { kruh: 3 } }); f.inv.kruh = 2; assert(/Nedostaje/.test(F.act(f, { type: 'tuDaj', id: 1 }, t).err)); assert(F.act(f, { type: 'tuGotov', id: 1 }, t).err); assert(F.act(f, { type: 'tuNasao', id: 1 }, t).err); assert(F.act(f, { type: 'tuVodi', id: 1 }, t).err);
    f.inv.kruh = 5; assert(F.act(f, { type: 'tuDaj', id: 1 }, t).ok); assert.strictEqual(f.inv.kruh, 2); assert.strictEqual(f.c, 100); assert.strictEqual(f.tu.b, 1); assert(F.act(f, { type: 'tuDaj', id: 1 }, t).err, 'samo jednom');
  }
  { // izgubljena stvar
    const f = one({ w: 'i', x: B.x + 2, y: B.y + 3, o: 0 }); assert(F.act(f, { type: 'tuNasao', id: 1, x: B.x, y: B.y }, t).err); assert(F.act(f, { type: 'tuNasao', id: 1 }, t).err); assert(F.act(f, { type: 'tuNasao', id: 1, x: B.x + 2, y: B.y + 3 }, t).ok); assert.strictEqual(f.c, 100);
  }
  { // obilazak: sita životinja, jedan vodič, čekanje
    const f = one({ w: 's', z: 'zebra' }); f.tu.g.push({ id: 2, k: 'izletnik', i: 1, c: 100, xp: 20, w: 'a' }); f.tu.q = 2;
    f.sf.z.zebra.g = t; assert(/nahrani/.test(F.act(f, { type: 'tuVodi', id: 1 }, t).err)); f.sf.z.zebra.g = t + H; assert(F.act(f, { type: 'tuVodi', id: 1 }, t).ok); assert(F.act(f, { type: 'tuVodi', id: 1 }, t).err); assert(F.act(f, { type: 'tuOtpravi', id: 1 }, t).err);
    assert(/Vodič/.test(F.act(f, { type: 'tuVodi', id: 2 }, t).err)); assert(F.act(f, { type: 'tuGotov', id: 1 }, t + U.tour - 1).err); assert.strictEqual(F.tuReady(f, t + U.tour), 1); assert(F.act(f, { type: 'tuVodi', id: 2 }, t + U.tour).ok); assert(F.act(f, { type: 'tuGotov', id: 1 }, t + U.tour).ok); assert.strictEqual(f.tu.g.length, 1);
  }
  { // zvjezdice: nagrada jednom, bolja plaća, više mjesta
    const f = one({ w: 'r', need: { kruh: 1 } }); f.tu.b = U.stars[1] - 1; const m = f.inv.m_mramor; assert(/zvjezdic/.test(F.act(f, { type: 'tuDaj', id: 1 }, t).msg)); assert.strictEqual(f.c, 100 + U.gift[1]); assert.strictEqual(f.inv.m_mramor, m + 2); assert.strictEqual(F.tuStars(f), 1); assert.strictEqual(F.tuPay(f, { c: 100 }), 108);
    f.tu.b = 1e6; assert.strictEqual(F.tuStars(f), 5); assert.strictEqual(F.tuMax(f), 6);
  }
  { // puno nasumičnih turista: svaka želja je ispunjiva i ima ispravne brojke
    const f = isl(mk()); f.isk = { p: [B.x + 5, B.y + 9] }; const seen = new Set(); let now = t;
    for (let i = 0; i < 1500; i++) {
      now += U.every; f.sf.z.zebra.g = now + H; F.tick(f, now, Math.random);
      for (const g of f.tu.g.slice()) {
        seen.add(g.w); assert(g.c > 0 && g.xp > 0 && Number.isInteger(g.c), JSON.stringify(g));
        if (g.w === 'i') { assert(F.fits(f, g.x, g.y, 1, 1)); assert(F.act(f, { type: 'tuNasao', id: g.id, x: g.x, y: g.y }, now).ok); }
        else if (g.w === 'r') { const it = Object.keys(g.need)[0]; assert.strictEqual(F.RECIPES[it].b, 'pekara'); f.inv[it] = 500; assert(F.act(f, { type: 'tuDaj', id: g.id }, now).ok); }
        else { assert(F.act(f, { type: 'tuVodi', id: g.id }, now).ok, g.w); now += U.tour; assert(F.act(f, { type: 'tuGotov', id: g.id }, now).ok); }
      }
    }
    assert.deepStrictEqual([...seen].sort(), ['a', 'i', 'j', 'r', 's']);
  }
  console.log('stancija: turisti na Brijunu ok');
}
{ // v2.54: kamenolom, iskopine i muzej
  const t = 1e12, B = F.BRIJUN, H = F.H; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, act = (f, a, at) => F.act(f, a, at, rnd);
  const f = F.newFarm(t); f.lv = 40; f.xp = F.xpAt(40); f.c = 5e6; f.cap = 99999; for (const k in F.ITEMS) f.inv[k] = 1000;
  assert(/Brijun/.test(act(f, { type: 'gradiB', k: 'kam', x: B.x, y: B.y + 9 }, t).err)); f.i3 = 16; f.ar = { l: 0, c: 0, g: {}, e: 0 }; f.br = { v: [null] };
  for (const type of ['smjena', 'kamUzmi', 'kamUp', 'muzUp', 'kopaj', 'nalaziste', 'lopatice', 'artProdaj', 'muzBlagajna']) assert(act(f, { type, k: 'kratka', i: 0 }, t).err, type);
  for (const k of ['__proto__', 'constructor', 'c', undefined]) assert(act(f, { type: 'gradiB', k, x: B.x, y: B.y + 9 }, t).err);
  assert(act(f, { type: 'gradiB', k: 'kam', x: 2, y: 2 }, t).err, 'samo Brijun');
  let c = f.c; assert(act(f, { type: 'gradiB', k: 'kam', x: B.x, y: B.y + 9 }, t).ok); assert.strictEqual(f.c, c - F.BRG.kam.c); assert(act(f, { type: 'gradiB', k: 'kam', x: B.x + 4, y: B.y + 9 }, t).err);
  assert(act(f, { type: 'gradiB', k: 'isk', x: B.x + 1, y: B.y + 10 }, t).err, 'preklapanje'); assert(act(f, { type: 'gradiB', k: 'isk', x: B.x + 4, y: B.y + 9 }, t).ok); assert(act(f, { type: 'gradiB', k: 'muz', x: B.x + 8, y: B.y + 9 }, t).ok);
  assert(act(f, { type: 'move', what: 'q', i: 0, x: 5, y: 5 }, t).err); assert(act(f, { type: 'move', what: 'q', i: 0, x: B.x + 1, y: B.y + 12 }, t).ok, 'pomak preko sebe'); assert.deepStrictEqual(f.kam.p, [B.x + 1, B.y + 12]);
  // smjene se isplate i idu redom
  for (const k in F.SMJENE) { const S = F.SMJENE[k], v = S.y * F.ITEMS.m_kamen.p + S.m * F.ITEMS.m_mramor.p; assert(v > Object.keys(S.need).reduce((a, it) => a + S.need[it] * F.ITEMS[it].p, 0), k); }
  let k0 = f.inv.m_kamen; assert(act(f, { type: 'smjena', k: 'constructor' }, t).err); assert(act(f, { type: 'smjena', k: 'duga' }, t).ok); assert(act(f, { type: 'smjena', k: 'duga' }, t).err); assert(act(f, { type: 'kamUzmi' }, t + 11 * H).err); assert(act(f, { type: 'kamUzmi' }, t + 12 * H).ok); assert.strictEqual(f.inv.m_kamen, k0 + 18);
  while (f.kam.l < F.KAM.max) assert(act(f, { type: 'kamUp' }, t).ok); assert(act(f, { type: 'kamUp' }, t).err); assert.strictEqual(F.kamY(f, 'duga').y, 36);
  // kopanje: krivi ulazi, potrošnja lopatica i cijela nalazišta
  for (const i of [-1, 25, 1.5, NaN, null, 'x', '__proto__']) if (i !== null) assert(act(f, { type: 'kopaj', i }, t).err, String(i));
  for (let i = 0; i < 12; i++) assert(act(f, { type: 'kopaj', i }, t).ok); assert(/lopatica/.test(act(f, { type: 'kopaj', i: 12 }, t).err)); assert(act(f, { type: 'kopaj', i: 3 }, t + H).err, 'već iskopano');
  assert.strictEqual(F.iskLop(f, t + H).n, 2); assert.strictEqual(F.iskLop(f, t + 99 * H).n, F.ISK.max); assert(act(f, { type: 'lopatice' }, t + H).ok); assert.strictEqual(f.isk.s, 5);
  let at = t; for (let s = 0; s < 400; s++) { at += 20 * H; f.isk.s = 25; assert.strictEqual(f.isk.h.a.length, F.ISK.arts); const cl = f.isk.h.a.flatMap(q => q.c); assert.strictEqual(new Set(cl).size, cl.length); for (const q of f.isk.h.a) assert.strictEqual(q.c.length, F.ZB[F.ART[q.k].z].s.length); for (const p of cl) if (f.isk.g[p] == null) assert(act(f, { type: 'kopaj', i: p }, at).ok); k0 = f.inv.m_kamen; assert(act(f, { type: 'nalaziste' }, at).ok); assert.strictEqual(f.inv.m_kamen, k0); }
  k0 = f.inv.m_kamen; assert(act(f, { type: 'nalaziste' }, at).ok); assert.strictEqual(f.inv.m_kamen, k0 - 5, 'preskakanje stoji kamen');
  assert.strictEqual(F.artN(f), 20); for (const z in F.ZB) assert(F.artFull(f, z)); { const g = JSON.parse(JSON.stringify(f)); g.art = {}; assert(F.orderBonus(f) > F.orderBonus(g) && F.arLuck(f) > F.arLuck(g) && F.brodHold(f) === F.brodHold(g) + 5); }
  c = f.c; const du = F.artDup(f); assert(du > 0 && act(f, { type: 'artProdaj' }, at).ok); assert.strictEqual(f.c, c + du); assert.strictEqual(F.artDup(f), 0); assert(act(f, { type: 'artProdaj' }, at).err); assert.strictEqual(F.artN(f), 20);
  // muzej: izlaže najbolje, blagajna staje nakon 24 h
  assert.strictEqual(F.muzShow(f).length, 7); act(f, { type: 'muzBlagajna' }, at); const rt = F.muzRate(f); c = f.c; const day = F.muzCash(f, at + 24 * H); assert(Math.abs(F.muzCash(f, at + 999 * H) - 24 * rt) < 1e-6 && day <= 24 * rt + 1e-6);
  assert(act(f, { type: 'muzBlagajna' }, at + 999 * H).ok); assert.strictEqual(f.c, c + Math.floor(24 * rt)); assert(act(f, { type: 'muzUp' }, at).ok && act(f, { type: 'muzUp' }, at).ok); assert(act(f, { type: 'muzUp' }, at).err); assert(F.muzRate(f) > rt);
  const pv = JSON.stringify(F.publicView(f)); assert(!pv.includes('"h":{"a"'), 'raspored nalazišta je tajan'); assert.strictEqual(F.objects(JSON.parse(pv)).filter(o => F.brgOf(o.w)).length, 3);
  console.log('stancija: kamenolom, iskopine i muzej ok');
}
{ // v2.31.1 (prijedlog #42): popis otključanog za svaku razinu
  for (let L = 2; L <= F.LV_MAX; L++) {
    const u = F.unlocksAt(L);
    assert.strictEqual(u.reward.length, L % 5 ? 3 : 4); assert(u.reward[0].n.includes(String(F.lvCoins(L))));
    for (const x of u.open) assert(x.e && x.n, 'razina ' + L);
  }
  const n = L => F.unlocksAt(L).open.map(x => x.n).join('|');
  assert(/Mlin/.test(n(3)) && /Pecanje/.test(n(3)), n(3));
  assert(/Vinova loza/.test(n(4)) && /voćnjak/.test(n(4)), n(4));
  assert(/Razmjena/.test(n(12)) && /Kaštel/.test(n(12)), n(12));
  assert(!/Mlin/.test(n(4)));
  console.log('stancija: popis otključanog po razinama ok');
}
{ // v2.27: jeftinija polja i posebne narudžbe (riba, divljač)
  const t = 1e12;
  assert(F.plotCost(F.MAX.plots - 1) <= 600, 'zadnje polje nije preskupo');
  const f = F.newFarm(t); f.lv = 1; F.tick(f, t);
  assert(!f.sp.length, 'na razini 1 nema posebnih narudžbi');
  f.lv = 3; F.tick(f, t);
  const r = f.sp.find(o => o.k === 'r'), w = f.sp.find(o => o.k === 'w');
  assert(r && r.need && Object.keys(r.need).every(it => F.FISH.includes(it)), 'ribarnica traži ribu');
  assert(w && F.WILD[w.w] && F.WILD[w.w].r <= 1, 'zoološki vrt traži životinju koju je lako naći');
  assert(F.act(f, { type: 'spDeliver', id: r.id }, t).err, 'nema ribe');
  for (const it in r.need) f.inv[it] = r.need[it];
  const c0 = f.c;
  assert(F.act(f, { type: 'spDeliver', id: r.id }, t).ok); assert.strictEqual(f.c, c0 + r.c);
  assert(!Object.keys(r.need).some(it => f.inv[it]), 'riba je uzeta');
  assert(f.sp.find(o => o.k === 'r').wait > t); F.tick(f, t + 4 * MIN); assert(f.sp.find(o => o.k === 'r').need, 'nova stiže');
  // divljač: tek kad je uhvatiš
  assert(/uhvati/.test(F.act(f, { type: 'spDeliver', id: w.id }, t).err));
  f.wild = { k: w.w, l: 0, x: 0, y: 0, t, u: t + MIN, n: 0 };
  const cr = F.act(f, { type: 'catch', q: 2 }, t, () => 0.01); assert(cr.caught && /Zoološki/.test(cr.msg));
  const c1 = f.c; assert(F.act(f, { type: 'spDeliver', id: w.id }, t).ok); assert(f.c >= c1 + w.c);
  const w2 = f.sp.find(o => o.k === 'w'); assert(w2.wait); F.tick(f, t + 4 * MIN);
  const w3 = f.sp.find(o => o.k === 'w'); assert(F.act(f, { type: 'spSkip', id: w3.id }, t + 4 * MIN).ok); assert(f.sp.find(o => o.k === 'w').wait);
  console.log('stancija: jeftinija polja i posebne narudžbe ok');
}
{ // v2.28: razmjena s prijateljima (od razine 12)
  const t = 1e12, day = 'd1';
  const a = F.newFarm(t), b = F.newFarm(t);
  a.lv = 11; b.lv = 12;
  assert(/razini 12/.test(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t, day).err), 'zaključano');
  a.lv = 12; a.inv = { psenica: 10, jaje: 4 }; b.inv = { mrkva: 6 }; a.c = 1000; b.c = 1000;
  assert(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 20 }, want: { mrkva: 1 } }, t, day).err, 'nema toliko');
  assert(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: {} }, t, day).err, 'mora nešto tražiti');
  assert(/Previše/.test(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { gc: 900, want: { mrkva: 1 } }, t, day).err), 'novčići ograničeni vrijednošću');
  assert(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { zlato: 5 }, want: { mrkva: 1 } }, t, day).err, 'nepoznata stvar');
  const o = F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 5, jaje: 2 }, want: { mrkva: 4 }, gc: 10 }, t, day);
  assert(o.ok && b.ti.length === 1 && a.tout.length === 1);
  assert(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t, day).err, 'jedna ponuda po susjedu');
  assert(F.tradeAnswer(b, 2, a, 1, 'krivo', true, t, day).err);
  const r = F.tradeAnswer(b, 2, a, 1, o.offer.id, true, t, day);
  assert(r.ok, r.err);
  assert.deepStrictEqual([a.inv.psenica, a.inv.jaje, a.inv.mrkva, a.c], [5, 2, 4, 990]);
  assert.deepStrictEqual([b.inv.psenica, b.inv.jaje, b.inv.mrkva, b.c], [5, 2, 2, 1010]);
  assert(!b.ti.length && !a.tout.length, 'ponuda je potrošena');
  // pošiljatelj je u međuvremenu potrošio stvari: ponuda propada
  const o2 = F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 5 }, want: { mrkva: 1 } }, t, day);
  a.inv.psenica = 1;
  const r2 = F.tradeAnswer(b, 2, a, 1, o2.offer.id, true, t, day); assert(r2.gone && !b.ti.length && !a.tout.length);
  // odbijanje, povlačenje, istek
  a.inv.psenica = 10;
  const o3 = F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t, day);
  assert(F.tradeAnswer(b, 2, a, 1, o3.offer.id, false, t, day).no && !b.ti.length);
  const o4 = F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t, day);
  assert(F.tradeCancel(a, 1, b, o4.offer.id).ok && !b.ti.length && !a.tout.length);
  F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t, day);
  F.tradeClean(b, t + F.TRADE.ttl + 1); assert(!b.ti.length, 'ponuda istekne');
  // najviše 5 razmjena na dan
  a.trd = { d: day, n: F.TRADE.perDay }; assert(/Danas/.test(F.tradeOffer(a, 1, 'Ana', b, 2, 'Bo', { give: { psenica: 1 }, want: { mrkva: 1 } }, t + 2 * F.TRADE.ttl, day).err));
  console.log('stancija: razmjena ok');
}
{ // kiša pomaže rijetkoj divljači i ribama (prije se uspoređivalo krivo pa nije radilo)
  const t = 1e12, avg = k => { F.setWeather(k); let s = 0; for (let i = 0; i < 4000; i++) { const p = F.newFarm(t); p.lv = 3; F.act(p, { type: 'cast' }, t, Math.random); s += p.fh.l >= 2 ? 1 : 0; } return s / 4000; };
  const dry = avg('sunce'), wet = avg('kisa'); F.setWeather('oblak');
  assert(wet > dry + 0.03, `kiša: ${wet} > ${dry}`);
  console.log('stancija: kiša i rijetke ribe ok');
}
{ // susjedi: zalijevanje i darovi
  const t = 1e12;
  const a = F.newFarm(t), b = F.newFarm(t);
  F.act(a, { type: 'plant', i: [2, 3, 4, 5], c: 'mrkva' }, t);
  assert(F.water(a, 1, a, 1, 'Ana', [2], t, 'd').err, 'svoje ne zalijevaš');
  const w = F.water(a, 1, b, 2, 'Bruno', [0, 1, 2, 3], t + Math.round(0.65 * F.cropMs('mrkva')), 'd');
  assert.strictEqual(w.n, 2, 'zalijevaju se samo usjevi koji rastu (ne zreli ni prazna polja)');
  assert.strictEqual(F.readyAt(a.plots[2]), t + 0.75 * F.cropMs('mrkva'), 'zalijevanje ubrza rast');
  assert(F.water(a, 1, b, 2, 'Bruno', [2], t + Math.round(0.65 * F.cropMs('mrkva')), 'd').err, 'već zalijevano');
  F.water(a, 1, b, 2, 'Bruno', [4, 5], t + Math.round(0.65 * F.cropMs('mrkva')), 'd');
  assert.strictEqual(F.helpLeft(b, 1, 'd'), 1);
  b.help.m[1] = F.HELP_DAY;
  F.act(a, { type: 'harvest', i: [0] }, t); F.act(a, { type: 'plant', i: [0], c: 'mrkva' }, t);
  assert(/dovoljno/.test(F.water(a, 1, b, 2, 'Bruno', [0], t + Math.round(0.65 * F.cropMs('mrkva')), 'd').err), 'dnevna granica');
  assert.strictEqual(F.helpLeft(b, 1, 'e'), F.HELP_DAY, 'novi dan');
  assert.strictEqual(a.log.length, 1); assert.strictEqual(a.log[0].k, 4, 'isti susjed se zbraja u jedan zapis');
  assert(F.gift(b, 2, 'Bruno', a, 1, t, 'd').ok);
  assert(F.gift(b, 2, 'Bruno', a, 1, t, 'd').err, 'jedan dar na dan');
  assert.strictEqual(a.box.length, 1);
  const c0 = a.c;
  { const r = F.act(a, { type: 'openBox' }, t); assert(r.ok); assert(/Bruno/.test(r.msg), 'otvoreni dar kaže tko ga je poslao'); } assert(!a.box.length);
  assert.strictEqual(a.log[a.log.length - 1].n, 'Bruno'); assert.strictEqual(a.log[a.log.length - 1].a, 'g');
  assert(a.c > c0 || F.invCount(a) > 0);
  console.log('stancija: zalijevanje i darovi ok');
}

// ---------- sreća i kuća (prijedlog #37) ----------
{
  const t = 1e12, f = F.newFarm(t); F.migrate(f);
  f.plots[0] = { c: 'psenica', t: t - F.cropMs('psenica') };
  // rnd 0 = uvijek sreća: dupli urod i vrećica novčića
  const c0 = f.c, r = F.act(f, { type: 'harvest', i: [0] }, t, () => 0);
  assert.strictEqual(r.got.psenica, 2 * F.CROPS.psenica.y, 'dupli urod'); assert(f.c > c0 && /Sreća/.test(r.msg) && /vrećicu/.test(r.msg));
  f.plots[0] = { c: 'psenica', t: t - F.cropMs('psenica') };
  const r2 = F.act(f, { type: 'harvest', i: [0] }, t, () => 0.99);
  assert.strictEqual(r2.got.psenica, F.CROPS.psenica.y, 'bez sreće običan urod'); assert(!r2.msg);
  // kuća
  assert(F.houseUp(f).err, 'kuća s konobom traži razinu 4');
  f.xp = F.xpAt(12); f.lv = 12; f.c = 1000;
  assert(/treba/.test(F.houseUp(f).err), 'kuća košta novčiće'); f.c = 20000;
  const cap0 = f.cap;
  for (let i = 1; i <= 3; i++) assert(F.houseUp(f).ok);
  assert.strictEqual(f.hl, 3); assert.strictEqual(f.cap, cap0 + F.HOUSE[3].cap); assert.strictEqual(f.c, 20000 - F.HOUSE[1].c - F.HOUSE[2].c - F.HOUSE[3].c); assert(F.houseUp(f).err, 'najveća');
  assert.strictEqual(F.houseOf(f).n, 'Kaštel');
  console.log('stancija: sreća i nadogradnja kuće ok');
}

// ---------- v2.32 (prijedlog #41): majstor, nadogradnje radionica, skladište i obrambeni zid ----------
{
  const t = 1e12, d = '2026-12-10';
  const f = F.newFarm(t); f.lv = 10; f.xp = F.xpAt(10); f.c = 100000; F.tick(f, t);
  assert.strictEqual(Math.max(...Object.values(F.RECIPES).map(r => r.m)), Math.round(30 * F.SLOW), 'najduža prerada 30 min × 1,35 (v2.35)');
  assert(F.RECIPES.brasno.m <= 3 && F.RECIPES.vino.m <= 31, 'radionice: ' + F.RECIPES.brasno.m + '/' + F.RECIPES.vino.m);
  const sp = F.freeSpot(f, 2, 2); assert(F.act(f, { type: 'build', b: 'mlin', x: sp[0], y: sp[1] }, t).ok);
  assert.strictEqual(F.bLv(f.bld.mlin), 1); assert.strictEqual(F.qMaxOf(f.bld.mlin), F.QMAX);
  // razina 2: majstor gradi 5 min, onda je mlin brži
  const c0 = f.c, r = F.act(f, { type: 'up', k: 'b:mlin' }, t);
  assert(r.ok, r.err); assert.strictEqual(f.c, c0 - F.bUpCost('mlin', 2));
  assert(/zauzet/.test(F.act(f, { type: 'up', k: 'z' }, t).err), 'jedan majstor, jedna gradnja');
  assert(/već gradi/.test(F.act(f, { type: 'up', k: 'b:mlin' }, t).err));
  F.tick(f, t + (F.B_UPTIME[2] - 1) * MIN); assert.strictEqual(F.bLv(f.bld.mlin), 1, 'još se gradi');
  F.tick(f, t + F.B_UPTIME[2] * MIN); assert.strictEqual(F.bLv(f.bld.mlin), 2); assert(!F.upsOf(f).length); assert.strictEqual(f.upd[0].k, 'b:mlin');
  { // v2.45.3: dva majstora, oba gotova u istom ticku → f.upd poredan po t (inače obavijest iskače stalno)
    const g = { ups: [{ k: 'z', l: 1, e: 500, s: 0 }, { k: 'n', l: 1, e: 200, s: 100 }], upd: [] };
    F.upTick(g, 1000); assert.deepStrictEqual(g.upd.map(u => u.t), [200, 500]); assert.strictEqual(g.zid, 1); assert.strictEqual(g.bun, 1);
  }
  f.inv = { psenica: 30 };
  const t2 = t + 12 * MIN; assert(F.act(f, { type: 'make', r: 'brasno' }, t2).ok);
  assert.strictEqual(f.bld.mlin.q[0].e, t2 + Math.round(F.RECIPES.brasno.m * MIN * 0.85));
  // kamena kuća dopušta samo razinu 2
  assert(/veća kuća/.test(F.act(f, { type: 'up', k: 'b:mlin' }, t2).err));
  f.hl = 3; f.cap += F.HOUSE[3].cap; // kaštel: do 5
  for (let l = 3, tt = t2; l <= 5; l++) { assert(F.act(f, { type: 'up', k: 'b:mlin' }, tt).ok); tt += F.B_UPTIME[l] * MIN; F.tick(f, tt); assert.strictEqual(F.bLv(f.bld.mlin), l); }
  assert.strictEqual(F.qMaxOf(f.bld.mlin), F.QMAX + 2); assert.strictEqual(F.bSpeed(f.bld.mlin), 0.5);
  assert(/veća kuća/.test(F.act(f, { type: 'up', k: 'b:mlin' }, t + 9 * F.H).err));
  // skladište: gradi se na karti, pa daje mjesta
  const T = t + 10 * F.H, cap0 = f.cap, ss = F.freeSpot(f, 2, 2);
  assert(F.act(f, { type: 'up', k: 's', x: ss[0], y: ss[1] }, T).ok);
  assert.deepStrictEqual(f.pos.s, ss); assert(!F.fits(f, ss[0], ss[1], 1, 1), 'skladište zauzima mjesto');
  assert(F.act(f, { type: 'majstor' }, T).ok); assert.strictEqual(F.builders(f), 2);
  assert(F.act(f, { type: 'up', k: 'z' }, T).ok, 'drugi majstor gradi zid');
  F.tick(f, T + Math.max(F.SKL[1].m, F.ZID[1].m) * MIN); assert.strictEqual(f.skl, 1); assert.strictEqual(f.cap, cap0 + F.SKL[1].cap); assert.strictEqual(f.zid, 1);
  assert(F.act(f, { type: 'move', what: 's', i: 0, x: ss[0], y: ss[1] }, T).ok);
  F.migrate(f); assert.strictEqual(f.cap, cap0 + F.SKL[1].cap, 'migrate ne mijenja');
  // zid: zaustavi nepodopštinu bez odmora
  const a = F.newFarm(t); a.lv = 10; a.c = 5000;
  f.plots.forEach((p, i) => { f.plots[i] = { c: 'psenica', t: T }; });
  const rb = F.raid(f, 2, a, 1, 'Ana', 'vrane', T + 3 * MIN, d, () => 0.01);
  assert(rb.ok && rb.blocked && rb.wall === 1, JSON.stringify(rb)); assert.strictEqual(f.log[f.log.length - 1].a, 'z');
  const pv = F.publicView(f); assert.strictEqual(pv.zid, 1); assert.strictEqual(pv.bld.mlin.l, 5);
  // nisko: skladište i zid zaključani
  const g = F.newFarm(t); g.lv = 3; g.c = 9999; F.tick(g, t);
  assert(/razina 4/.test(F.act(g, { type: 'up', k: 's', x: 6, y: 6 }, t).err)); assert(/razina 5/.test(F.act(g, { type: 'up', k: 'z' }, t).err));
  assert(/razini 10/.test(F.act(g, { type: 'majstor' }, t).err));
  // v2.43.1 (prijedlog #46): skladište ide do razine 8 (6–8 traže kaštel i razinu igrača)
  {
    const h = F.newFarm(t); h.lv = 14; h.c = 999999; h.hl = 3; h.skl = 5; h.pos.s = F.freeSpot(h, 2, 2); h.mj = 1; F.migrate(h);
    assert.strictEqual(h.cap, F.capOf(0, 3, 5));
    assert(/razina 15/.test(F.act(h, { type: 'up', k: 's' }, t).err));
    h.lv = 21; h.xp = F.xpAt(21); const c0 = h.cap; let tt = t;
    for (let l = 6; l <= 8; l++) { assert(F.act(h, { type: 'up', k: 's' }, tt).ok, 'skl ' + l); tt += F.SKL[l].m * MIN; F.tick(h, tt); assert.strictEqual(h.skl, l); }
    assert.strictEqual(h.cap, c0 + F.SKL[8].cap - F.SKL[5].cap);
    assert(/najvišoj/.test(F.act(h, { type: 'up', k: 's' }, tt).err));
    const k2 = F.newFarm(t); k2.lv = 21; k2.c = 999999; k2.hl = 2; k2.skl = 5; k2.pos.s = F.freeSpot(k2, 2, 2);
    assert(/veća kuća/.test(F.act(k2, { type: 'up', k: 's' }, t).err), 'bez kaštela nema razine 6');
    // staro imanje (manje spremište) dobije novo veće
    const o = F.newFarm(t); o.capLv = 3; o.cap = 160 + 3 * 40; F.migrate(o); assert.strictEqual(o.cap, F.START.cap + 3 * F.CAP_STEP);
  }
  console.log('stancija: majstor, nadogradnje radionica, skladište i zid ok');
}
// ---------- v2.44: svoje ime imanja ----------
{
  const t = Date.now(), f = F.newFarm(t);
  assert(F.act(f, { type: 'name', n: '  Selo   <b>Bobovo</b>\n ' }, t).ok); assert.strictEqual(f.nm, 'Selo bBobovo/b');
  assert.strictEqual(F.publicView(f).nm, 'Selo bBobovo/b');
  assert(/već/.test(F.act(f, { type: 'name', n: 'Selo bBobovo/b' }, t).err));
  F.act(f, { type: 'name', n: 'x'.repeat(60) }, t); assert.strictEqual(f.nm.length, F.NAME_MAX);
  assert(F.act(f, { type: 'name', n: '   ' }, t).ok); assert(!('nm' in f)); assert.strictEqual(F.publicView(f).nm, '');
  console.log('stancija: ime imanja ok');
}

// ---------- nepodopštine ----------
{
  const t = 1e12, d = '2026-12-09';
  const mk = lv => { const f = F.newFarm(t - 10 * F.H); F.migrate(f); f.xp = F.xpAt(lv); f.lv = lv; f.c = 5000; f.plots.forEach((p, i) => { f.plots[i] = { c: 'psenica', t: t - 1000 }; }); return f; };
  const a = mk(10), v = mk(6), nov = mk(3);
  assert(/početnik/.test(F.raid(nov, 3, a, 1, 'Ana', 'vrane', t, d).err), 'početnici su zaštićeni');
  assert(/razini/.test(F.raid(a, 1, mk(4), 2, 'B', 'vrane', t, d).err), 'napadač treba razinu 5');
  const c0 = a.c, r = F.raid(v, 2, a, 1, 'Ana', 'vrane', t, d, () => 0.5);
  assert(r.ok && !r.blocked && r.n === F.RAIDS.vrane.kill, 'vrane unište 5 polja'); assert.strictEqual(a.c, c0 - F.RAIDS.vrane.c);
  assert.strictEqual(v.plots.filter(p => F.plotState(p, t) === 'ruin').length, F.RAIDS.vrane.kill);
  assert(a.box.some(b => b.it === 'psenica' && b.n >= 1), 'plijen u darovima napadača'); assert(r.txt && r.lootTxt);
  assert(/već/.test(F.raid(v, 2, a, 1, 'Ana', 'vepar', t, d).err), 'jednom po susjedu na dan');
  assert(/oporavlja/.test(F.raid(v, 2, mk(10), 5, 'C', 'vrane', t + 1000, d).err), 'zaštita nakon napada');
  // uređivanje uništenog polja i sadnja
  const ri = v.plots.findIndex(p => p.r);
  assert(F.act(v, { type: 'plant', i: [ri], c: 'psenica' }, t).err, 'na uništeno se ne sadi');
  assert(F.act(v, { type: 'clear', i: ri }, t).ok); assert(F.act(v, { type: 'plant', i: [ri], c: 'psenica' }, t).ok);
  // strašilo otjera vrane (rnd < 0.75), novčići su potrošeni
  const v2 = mk(6); v2.pos.d.push(['strasilo', 0, 0]);
  const b = F.raid(v2, 6, mk(10), 7, 'D', 'vrane', t, d, () => 0.1);
  assert(b.ok && b.blocked && v2.plots.every(p => !p.r)); assert.strictEqual(v2.log[v2.log.length - 1].a, 'b');
  // v2.31: strašilo se nakon obrane odmara i tada ne štiti; šansa je ispod 100 %
  assert(v2.gcd.strasilo > t && F.RAID.guard < 1);
  v2.hit = null; const b2 = F.raid(v2, 6, mk(10), 70, 'F', 'vrane', t + F.H, d, () => 0.1);
  assert(b2.ok && !b2.blocked, 'odmara se, pa vrane prođu');
  v2.hit = null; v2.plots.forEach((p, i) => { v2.plots[i] = { c: 'psenica', t: t + 9 * F.H }; });
  assert(F.raid(v2, 6, mk(10), 71, 'G', 'vrane', t + 9 * F.H, 'd2', () => 0.1).blocked, 'nakon odmora opet štiti');
  // oluja pokvari radionicu: ne radi dok se ne popravi
  const v3 = mk(6); v3.bld.mlin = { q: [{ r: 'brasno', e: t - 1 }] }; v3.pos.b.mlin = [10, 10];
  assert(F.raid(v3, 8, mk(10), 9, 'E', 'oluja', t, d, () => 0.5).ok); assert(v3.bld.mlin.br);
  assert(F.act(v3, { type: 'takeOut', b: 'mlin' }, t).err); v3.inv.psenica = 3; assert(F.act(v3, { type: 'make', r: 'brasno' }, t).err);
  const c3 = v3.c; assert(F.act(v3, { type: 'repair', b: 'mlin' }, t).ok); assert.strictEqual(v3.c, c3 - F.repairCost('mlin'));
  assert(F.act(v3, { type: 'takeOut', b: 'mlin' }, t).ok, 'nakon popravka radi');
  // dnevna granica napadača
  const z = mk(10); let ok = 0;
  for (let i = 0; i < 5; i++) if (F.raid(mk(6), 100 + i, z, 99, 'Z', 'vrane', t, d, () => 0.5).ok) ok++;
  assert.strictEqual(ok, F.RAID.perDay);
  // v2.35: nove i jače nepodopštine
  { const at = mk(14), vv = mk(9); vv.inv = { jaje: 10, mlijeko: 6, psenica: 30 }; vv.pens = [{ k: 'kokos', t: t - 1000 }, { k: 'koza', t: t - 1000 }];
    const rl = F.raid(vv, 20, at, 21, 'L', 'lisica', t, d, () => 0.5); assert(rl.ok && !rl.blocked);
    const stolen = Object.values(rl.lost).reduce((x, y) => x + y, 0); assert(stolen >= 1 && stolen <= F.RAIDS.lisica.steal, 'lisica krade');
    assert(at.box.some(b => b.f.includes('Lisica')), 'ukradeno ide napadaču');
    vv.hit = null; const rv = F.raid(vv, 20, mk(14), 22, 'V', 'vepar', t + 3 * F.H, d, () => 0.5); assert(rv.ok && rv.run >= 1 && vv.pens.some(pn => pn.t === 0), 'vepar rastjera životinje');
    const vs = mk(12); const rs = F.raid(vs, 23, mk(14), 24, 'S', 'skakavci', t, d, () => 0.5); assert.strictEqual(rs.n, vs.plots.length, 'skakavci pojedu sve');
    assert(/razini 11/.test(F.raid(mk(12), 25, mk(9), 26, 'X', 'skakavci', t, d).err));
    const vt = mk(9); vt.inv = { psenica: 40, mrkva: 20 }; const n0 = F.invCount(vt); const rt = F.raid(vt, 27, mk(14), 28, 'T', 'stakori', t, d, () => 0.5);
    assert(rt.ok && F.invCount(vt) < n0 && n0 - F.invCount(vt) <= F.RAIDS.stakori.max, 'štakori pojedu dio');
    const vg = mk(9); vg.inv = { jaje: 5 }; vg.pos.d.push(['guska', 0, 0]); assert(F.raid(vg, 29, mk(14), 30, 'G', 'lisica', t, d, () => 0.1).blocked, 'guska otjera lisicu');
    // v2.37 (prijedlog #45): raštika i nutrije
    assert(F.CROPS.rastika && F.ITEMS.rastika && F.CROPS.rastika.lv === 8, 'raštika postoji');
    const vn = mk(12); vn.plots = vn.plots.map((p, i) => i < 3 ? { c: 'psenica', t: t - F.H } : { c: 'lubenica', t: t - 1000 });
    assert(/razini 10/.test(F.raid(mk(12), 31, mk(9), 32, 'X', 'nutrije', t, d).err));
    const rn = F.raid(vn, 33, mk(14), 34, 'N', 'nutrije', t, d, () => 0.5);
    assert(rn.ok && rn.n === Math.min(F.RAIDS.nutrije.kill, vn.plots.length) && rn.n > 3, 'nutrije pojedu polja');
    assert(vn.plots.slice(0, 3).every(p => p.r === 'n'), 'nutrije najprije pojedu zrele usjeve');
    const vo = mk(12); vo.pos.d.push(['ograda', 0, 0]); assert(F.raid(vo, 35, mk(14), 36, 'O', 'nutrije', t, d, () => 0.1).blocked, 'ograda otjera nutrije');
  }
  console.log('stancija: nepodopštine, zaštita i popravci ok');
}

// ---------- divljač, vrijeme, hranjenje kod susjeda, nagrade za razine ----------
{
  const t = 1e12, d = '2026-12-09';
  const f = F.newFarm(t); F.migrate(f); f.xp = F.xpAt(3); f.lv = 3;
  F.tick(f, t, () => 0.01);
  assert(f.wild && F.WILD[f.wild.k], 'pojavi se divlja životinja');
  assert(F.act(f, { type: 'catch', q: 0 }, t, () => 0.99).miss, 'promašaj');
  const c0 = f.c, r = F.act(f, { type: 'catch', q: 2 }, t, () => 0.01);
  assert(r.caught && r.first && f.alb[r.caught] === 1 && f.c > c0 && !f.wild, 'uhvaćena, nova u albumu, dupla nagrada');
  assert(F.act(f, { type: 'catch', q: 2 }, t).err, 'nema je više');
  F.tick(f, t + 1000, () => 0.01); assert(!f.wild, 'nova tek nakon pauze');
  F.tick(f, t + F.HUNT.gapMax + 1, () => 0.01); assert(f.wild, 'nakon pauze nova');
  for (let i = 0; i < F.HUNT.tries - 1; i++) F.act(f, { type: 'catch', q: 0 }, t + F.HUNT.gapMax + 2, () => 0.99);
  assert(F.act(f, { type: 'catch', q: 0 }, t + F.HUNT.gapMax + 2, () => 0.99).fled, 'pobjegne nakon 3 promašaja');
  // razine divljači (v2.25): nikad ispod prirodne rijetkosti vrste, rjeđa = više novčića i teže
  { let seen = new Set(); for (let i = 0; i < 400; i++) { const h = F.newFarm(t); F.migrate(h); h.lv = 3; F.tick(h, t); assert(h.wild.l >= F.WILD[h.wild.k].r, 'razina ≥ prirodne'); seen.add(h.wild.l); } assert(seen.size >= 4, 'izvlače se razne razine'); }
  assert(F.wildCoins('zec', 4) > F.wildCoins('zec', 0) * 10, 'legendarna vrijedi puno više');
  for (let i = 1; i < F.RARITY.length; i++) assert(F.RARITY[i].p < F.RARITY[i - 1].p && F.RARITY[i].c > F.RARITY[i - 1].c, 'rjeđe: teže i vrijednije');
  { const h = F.newFarm(t); h.lv = 3; h.xp = F.xpAt(3); h.wild = { k: 'zec', l: 4, x: 0, y: 0, t, u: t + 1e6, n: 0 }; const c1 = h.c, rr = F.act(h, { type: 'catch', q: 2 }, t, () => 0.01); assert(rr.caught && rr.l === 4 && h.c - c1 === F.wildCoins('zec', 4) * 2 && h.alt.zec === 4); }
  { const h = F.newFarm(t); h.lv = 3; h.wild = { k: 'zec', x: 0, y: 0, t, u: t + 1e6, n: 0 }; assert.strictEqual(F.wildTier(h.wild), 0, 'stara pojava bez razine'); }
  // 🎣 pecanje: mamci, ulov u spremište, prodaja, album
  { const p = F.newFarm(t); F.migrate(p); p.lv = 2; assert(F.act(p, { type: 'cast' }, t).err, 'zaključano ispod razine 3');
    p.lv = 3; p.xp = F.xpAt(3); assert.strictEqual(F.baitOf(p, t).n, F.FISHING.max);
    assert(F.act(p, { type: 'cast' }, t, () => 0.01).ok && p.fh && F.FISH.includes(p.fh.k) && F.ITEMS[p.fh.k].r === p.fh.l);
    const k = p.fh.k, rr = F.act(p, { type: 'reel', q: 2 }, t + 5000);
    assert(rr.fish === k && p.inv[k] === 1 && p.ralb[k] === 1 && !p.fh, 'upecana riba u spremištu');
    const c1 = p.c; assert(F.act(p, { type: 'sell', it: k, n: 1 }, t).ok && p.c === c1 + F.ITEMS[k].p, 'riba se prodaje');
    F.act(p, { type: 'cast' }, t); assert(F.act(p, { type: 'reel', q: 0 }, t).lost && !p.fh, 'pobjegla');
    for (let i = 0; i < 20; i++) { F.act(p, { type: 'cast' }, t); F.act(p, { type: 'reel', q: 0 }, t); }
    assert.strictEqual(F.baitOf(p, t).n, 0); assert(F.act(p, { type: 'cast' }, t).err, 'nema mamaca');
    assert.strictEqual(F.baitOf(p, t + F.FISHING.regen * 3 + 1).n, 3, 'mamci se obnavljaju');
    assert.strictEqual(F.baitOf(p, t + F.FISHING.regen * 100).n, F.FISHING.max, 'najviše max');
    F.act(p, { type: 'cast' }, t + F.FISHING.regen); assert(F.act(p, { type: 'reel', q: 2 }, t + F.FISHING.regen + F.FISHING.stay + 1).err, 'riba ode ako se čeka');
    const tiers = new Set(); for (let i = 0; i < 2000; i++) { const q = F.newFarm(t); q.lv = 3; F.act(q, { type: 'cast' }, t, Math.random); tiers.add(q.fh.l); } assert.strictEqual(tiers.size, 5, 'sve razine riba');
    const o = F.newFarm(t); assert(!F.producible(20).some(x => x.startsWith('r_')), 'riba nije u narudžbama'); }
  console.log('stancija: razine divljači i pecanje ok');
  // vrijeme: kiša ubrzava posađeno, sunce daje plod više
  F.setWeather('kisa');
  const g = F.newFarm(t); g.plots[2] = {}; F.act(g, { type: 'plant', i: [2], c: 'mrkva' }, t);
  assert.strictEqual(F.readyAt(g.plots[2]), Math.round(t + F.cropMs('mrkva') / F.RAIN), 'po kiši raste brže');
  F.setWeather('oblak'); assert.strictEqual(F.readyAt(g.plots[2]), t + F.cropMs('mrkva'), 'bez kiše normalno');
  { // v2.30: bura, magla, tuča
    F.setWeather('bura'); const pb = { c: 'mrkva', t }; assert(F.readyAt(pb) > t + F.cropMs('mrkva'), 'bura usporava');
    F.setWeather(null);
    let T = 1e12; while (F.weatherAt(T).k !== 'tuca' || F.weatherAt(T - MIN).k === 'tuca') T += MIN;
    const mk = () => { const h = F.newFarm(T - 60 * MIN); h.plots = Array.from({ length: 8 }, () => ({ c: 'lubenica', t: T - 10 * MIN })); h.pos.p = h.plots.map((_, i) => [4 + i, 1]); h.hz = T - 5 * MIN; return h; };
    const h = mk(); F.tick(h, T + MIN, () => 0.5);
    assert.strictEqual(h.plots.filter(p => p.r === 't').length, 2, 'tuča uništi četvrtinu');
    assert(h.hx && h.hx.n === 2 && h.log.some(e => e.a === 'h'));
    F.tick(h, T + 2 * MIN, () => 0.5); assert.strictEqual(h.plots.filter(p => p.r === 't').length, 2, 'ista tuča samo jednom');
    assert(F.act(h, { type: 'clear', i: h.plots.findIndex(p => p.r) }, T + 3 * MIN).ok, 'uništeno se čisti');
    const h2 = mk(); h2.pos.d.push(['mreza', 0, 0]); F.tick(h2, T + MIN, () => 0.1);
    assert(!h2.plots.some(p => p.r) && h2.hx.g, 'mreža obrani');
    assert(h2.gcd.mreza > T, 'mreža se odmara nakon obrane'); assert(!F.guardReady(h2, 'mreza', T + F.H));
    const h4 = mk(); h4.pos.d.push(['mreza', 0, 0]); h4.gcd = { mreza: T + F.H }; F.tick(h4, T + MIN, () => 0.1);
    assert(h4.plots.some(p => p.r), 'mreža koja se odmara ne štiti');
    const h3 = F.newFarm(T); F.tick(h3, T + 10 * F.H); assert(!h3.plots.some(p => p.r), 'novo imanje bez tuče unatrag');
    let n = 0, pv = null; for (let x = 1e12; x < 1e12 + 30 * 24 * F.H; x += MIN) { const k = F.weatherAt(x).k; if (k === 'tuca' && pv !== 'tuca') n++; pv = k; }
    assert(n >= 2 && n <= 20, 'tuča je rijetka: ' + n);
    F.setWeather('oblak');
  }
  { // 🧪 gnojivo
    const c0 = g.c;
    assert(F.act(g, { type: 'fert', i: [2] }, t + 20000).ok); assert.strictEqual(g.c, c0 - F.fertCost('mrkva')); assert(g.plots[2].g);
    assert.strictEqual(F.readyAt(g.plots[2]), t + Math.round(F.cropMs('mrkva') * (1 - F.FERT)), 'brže raste');
    assert(F.act(g, { type: 'fert', i: [2] }, t + 20000).err, 'samo jednom');
    assert(F.act(g, { type: 'fert', i: [0] }, t).err, 'prazno ili zrelo polje ne');
    g.c = 0; g.plots[3] = { c: 'mrkva', t }; assert(/novčića/.test(F.act(g, { type: 'fert', i: [3] }, t).err));
    g.c = c0;
  }
  F.setWeather(null);
  { // pravo vrijeme: kiša ubrzava i ono što je posađeno prije nje, a kiše nije previše
    let rainT = 0, tt = 1e12, longest = 0, run = 0;
    for (let i = 0; i < 14 * 24 * 60; i++, tt += MIN) { const k = F.weatherAt(tt).k; if (k === 'kisa') { rainT++; run++; longest = Math.max(longest, run); } else run = 0; }
    assert(rainT / (14 * 24 * 60) < 0.3 && rainT > 0, 'kiše ' + rainT); assert(longest <= 120, 'kiša najviše 2 h');
    tt = 1e12; while (F.weatherAt(tt).k !== 'kisa') tt += MIN;
    const p0 = { c: 'lubenica', t: tt - 30 * MIN };
    assert(F.readyAt(p0) < p0.t + F.cropMs('lubenica'), 'kiša ubrzava usjev koji je već rastao');
  }
  { // 🌨️ mećava (v2.55): samo u svojoj sezoni, usporava usjeve, stabla, životinje, radionice i majstore
    const S = F.SNOW, M = 60000;
    F.setWeather(null);
    assert.strictEqual(S.from % (12 * F.H), 0); assert.strictEqual(S.to % (12 * F.H), 0); // ne mijenja vrijeme unatrag
    let n = 0, first = 0, run = 0, longest = 0;
    for (let x = S.from - 20 * 24 * F.H; x < S.to + 20 * 24 * F.H; x += M) {
      if (F.weatherAt(x).k !== 'mecava') { run = 0; continue; }
      assert(x >= S.from && x < S.to, 'mećave nema izvan sezone');
      if (!run) n++; if (!first) first = x; longest = Math.max(longest, ++run);
    }
    assert(n > 60 && n < 250 && longest <= 120, 'mećava je povremena i traje najviše 2 h (' + n + ', ' + longest + ' min)');
    assert(!F.snowSeason(S.to) && F.snowSeason(S.from), 'sezona');
    // pravo vrijeme: pola brzine samo dok mećava traje
    const w = F.weatherAt(first).end - first;
    assert.strictEqual(F.slowEnd(first, w), first + 1.5 * w, 'pola posla u mećavi, pola poslije nje');
    assert.strictEqual(F.slowWork(first, first + 1.5 * w), w, 'obrnuti račun');
    assert.strictEqual(F.slowEnd(S.to + 5, 7 * F.H), S.to + 5 + 7 * F.H, 'nakon sezone sve kao prije');
    assert.strictEqual(F.snowAt(first), 0); assert.strictEqual(F.snowAt(first + S.fall), 1); // snijeg napada pa se otopi
    assert.strictEqual(F.snowAt(S.to + S.melt), 0);
    // mraz: smrzne dio usjeva koji rastu, zrele ne dira, i to samo jednom po mećavi
    const fr = (n, c, t0) => { const h = F.newFarm(first - F.H); h.plots = Array.from({ length: n }, () => ({ c, t: t0 })); h.pos.p = h.plots.map((_, i) => [4 + i % 8, 1 + (i >> 3)]); h.hz = first - 5 * M; return h; };
    const frozen = h => h.plots.filter(p => p.r === 'm').length, half = () => 0.5;
    let h = fr(8, 'lubenica', first - 10 * M); F.tick(h, first + M, half);
    assert.strictEqual(frozen(h), 2, 'smrzne 15 %'); assert(h.hx.m && h.hx.n === 2 && h.log.some(e => e.a === 'mraz'));
    F.tick(h, first + 2 * M, half); assert.strictEqual(frozen(h), 2, 'ista mećava samo jednom');
    assert(F.act(h, { type: 'clear', i: h.plots.findIndex(p => p.r) }, first + 3 * M).ok, 'smrznuto se čisti');
    h = fr(60, 'lubenica', first - 10 * M); F.tick(h, first + M, half); assert.strictEqual(frozen(h), F.FROST.max, 'najviše 3 polja');
    h = fr(8, 'mrkva', first - 5 * F.H); F.tick(h, first + M, half); assert(!frozen(h) && !h.hx, 'zreli usjevi su sigurni');
    // stalna mećava: sve traje dvostruko
    F.setWeather('mecava');
    assert.strictEqual(F.readyAt({ c: 'mrkva', t }), t + 2 * F.cropMs('mrkva'), 'usjev');
    assert.strictEqual(F.treeReady({ k: 'maslina', t }), t + 2 * F.TREES.maslina.h * F.H, 'stablo');
    assert.strictEqual(F.penReady({ k: 'kokos', t }), t + 2 * F.ANIMALS.kokos.m * M, 'životinja');
    assert.strictEqual(F.penReady({ k: 'kokos', t: 0 }), 0, 'gladna životinja ostaje gladna');
    const q = F.newFarm(t), R = F.RECIPES.brasno; q.lv = 10; q.bld.mlin = { q: [] };
    for (const it in R.in) q.inv[it] = 9 * R.in[it];
    for (let i = 0; i < 3; i++) assert(!F.act(q, { type: 'make', r: 'brasno' }, t).err);
    const e = q.bld.mlin.q.map(j => j.e);
    assert.strictEqual(e[0], t + 2 * Math.round(R.m * M), 'radionica');
    assert(!F.act(q, { type: 'unmake', b: 'mlin', j: 0 }, t).err);
    assert.deepStrictEqual(q.bld.mlin.q.map(j => j.e), [e[0], e[1]], 'otkazivanje pomakne red');
    console.log('stancija: mećava ok');
  }
  F.setWeather('sunce');
  g.xp = F.xpAt(5); g.lv = 5; g.trees.push({ k: 'loza', t: t - 10 * F.H }); g.pos.t.push([0, 0]);
  assert.strictEqual(F.act(g, { type: 'pick', i: 'all' }, t).got.grozde, F.TREES.loza.y + 1);
  F.setWeather('oblak');
  const ks = {}; F.setWeather(null); for (let i = 0; i < 300; i++) ks[F.weatherAt(1.7e12 + i * 3 * F.H).k] = 1; F.setWeather('oblak');
  assert(ks.kisa && ks.sunce && ks.oblak, 'izmjenjuje se vrijeme');
  // susjed hrani gladne životinje svojom hranom
  const o = F.newFarm(t); o.pens.push({ k: 'kokos', t: 0 }); o.pos.a.push([1, 1]);
  const v = F.newFarm(t); v.inv.psenica = 4; const vc = v.c;
  const fr = F.feedFor(o, 1, v, 2, 'Vi', [0], t, d);
  assert(fr.n === 1 && o.pens[0].t === t && v.inv.psenica === 2 && v.c === vc + 2 * F.HELP_PAY.c);
  assert(F.feedFor(o, 1, v, 2, 'Vi', [0], t, d).err, 'nije više gladna');
  // nova razina: novčići i dar
  const L = F.newFarm(t), lc = L.c, lb = L.box.length; F.addXp(L, F.xpAt(2));
  assert.strictEqual(L.c, lc + F.lvCoins(2)); assert(L.box.length === lb + 1 && L.box[L.box.length - 1].it === 'blitva');
  console.log('stancija: divljač, vrijeme, hranjenje kod susjeda i nagrade za razine ok');
}

// ---------- Telegram obavijesti Stancije (bez pravog servera) ----------
{
  const FS = require('../server/farma.js');
  const docs = new Map(), sent = [], users = { 1: { id: 1, uname: 'a' }, 2: { id: 2, uname: 'b' } };
  let act = false, hour = 12;
  const fm = FS.create({ store: { docs, get: k => docs.get(k), put: (k, v) => docs.set(k, v) }, ACC: { user: id => users[id] }, send() {}, toUser() {}, userRow: x => x, newImgs: () => ({}), day: () => '2026-12-09',
    tg: { can: u => u.id === 1, active: () => act, send: (u, h) => sent.push([u.id, h]), hour: () => hour } });
  const t0 = fm.now();
  const mk = () => { const f = F.newFarm(t0 - 10 * F.H); F.migrate(f); f.plots[0] = { c: 'krumpir', t: t0 - F.cropMs('krumpir') - 1000 }; return f; };
  docs.set('farma:1', mk()); docs.set('farma:2', mk());
  docs.get('farma:1').tg = { s: t0 - 2 * F.H };
  act = true; assert.strictEqual(fm.tgSweep(), 0, 'na stranici: ništa');
  act = false; hour = 23; assert.strictEqual(fm.tgSweep(), 0, 'noću: ništa');
  hour = 12; assert.strictEqual(fm.tgSweep(), 1, 'samo igrač s Telegramom');
  assert(/Krumpir ×1/.test(sent[0][1]), sent[0][1]);
  assert.strictEqual(fm.tgSweep(), 0, 'ne ponavlja odmah');
  // sve gotovo prije zadnjeg posjeta: nema obavijesti
  const f2 = mk(); f2.tg = { s: fm.now() }; docs.set('farma:1', f2);
  assert.strictEqual(fm.tgSweep(), 0, 'već viđeno');
  // starija imanja dobiju veće spremište
  const old = F.newFarm(t0); old.cap = 150; old.capLv = 3; F.migrate(old);
  assert.strictEqual(old.cap, F.START.cap + 3 * F.CAP_STEP);
  console.log('stancija: telegram obavijesti i veće spremište ok');
}

// ---------- server ----------
const WebSocket = require('ws');
const server = require('../server/index.js');
const uniq = Math.random().toString(36).slice(2, 8);
function client(port, uname) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, waiters: [], acc: null, friends: [] };
  ws.on('message', d => {
    const m = JSON.parse(d);
    if (m.type === 'account' && m.user) { c.acc = m.user; c.friends = m.friends; }
    c.waiters = c.waiters.filter(w => !w(m));
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms || 10000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
  c.open = new Promise(r => {
    ws.on('open', () => { c.send({ type: 'hello', name: uname }); c.send({ type: 'register', uname, pass: 'tajna123', agree: true }); });
    ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'account' && m.user) r(); });
  });
  return c;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
{ // v2.33 (prijedlog #43): Školjić, besplatna polja svakih 5 razina, cisterna i lučica
  const t = 1e12, I = F.ISLE;
  const f = F.newFarm(t); f.c = 1e6;
  assert(/razini 14/.test(F.act(f, { type: 'isle' }, t).err), 'Školjić tek od razine 14');
  assert(!F.fits(f, I.x, I.y, 1, 1), 'bez otoka nema mjesta na njemu');
  f.xp = F.xpAt(14); f.lv = 14; F.migrate(f);
  assert.strictEqual(f.fp, 10, 'unatrag: razine 5 i 10 daju 10 besplatnih polja'); F.migrate(f); assert.strictEqual(f.fp, 10, 'samo jednom');
  const c0 = f.c; assert(F.act(f, { type: 'isle' }, t).ok); assert.strictEqual(f.i2, I.start); assert.strictEqual(f.c, c0 - I.c);
  assert(F.fits(f, I.x, I.y, 2, 2) && !F.fits(f, I.x + I.start - 1, I.y, 2, 2), 'zgrada mora cijela stati na otok');
  assert(!F.fits(f, F.LAND.max + 1, 0, 1, 1), 'more između otoka');
  const c1 = f.c; assert(F.act(f, { type: 'buyPlot', x: I.x, y: I.y }, t).ok); assert.strictEqual(f.c, c1, 'besplatno polje'); assert.strictEqual(f.fp, 9);
  assert(F.act(f, { type: 'build', b: 'mlin', x: I.x + 2, y: I.y + 2 }, t).ok, 'zgrada na Školjiću');
  assert(/razini 16/.test(F.act(f, { type: 'isle' }, t).err));
  f.xp = F.xpAt(16); f.lv = 15; F.addXp(f, 0); f.lv = 15; f.xp = F.xpAt(15); F.addXp(f, 1);
  assert.strictEqual(f.fpg, 15, 'razina 15 daje još 5');
  f.lv = 22; for (let i = 0; i < 4; i++) assert(F.act(f, { type: 'isle' }, t).ok); assert.strictEqual(f.i2, I.max);
  assert(F.act(f, { type: 'isle' }, t).err, 'najveći');
  assert(F.freeSpot(f, 1, 1, [I.x, I.y]), 'freeSpot nalazi i Školjić');
  assert.strictEqual(F.publicView(f).i2, I.max);
  // cisterna: usjev posađen poslije nadogradnje raste brže
  const g = F.newFarm(t); g.c = 1e6; g.lv = 8; g.xp = F.xpAt(8);
  assert(F.act(g, { type: 'up', k: 'n' }, t).ok); F.upTick(g, t + 3 * MIN); assert.strictEqual(g.bun, 1);
  g.plots[2] = {}; F.act(g, { type: 'plant', i: [2], c: 'kukuruz' }, t);
  F.setWeather('oblak'); assert.strictEqual(F.readyAt(g.plots[2]), t + Math.round(F.cropMs('kukuruz') * (1 - F.BUNAR[1].g)));
  // lučica: više mamaca, brža obnova
  assert(F.act(g, { type: 'up', k: 'l' }, t).ok); F.upTick(g, t + 3 * MIN); assert.strictEqual(g.luk, 1);
  assert.strictEqual(F.baitOf(g, t).n, F.FISHING.max + F.LUKA[1].b);
  F.setWeather(null);
  console.log('stancija: Školjić, besplatna polja, cisterna i lučica ok');
}
{ // v2.34 (Ivan): selo – stanovnici, porez, zalihe, zakoni
  const T = 1e12, H = F.H;
  const f = F.newFarm(T); f.c = 1e5; f.xp = F.xpAt(8); f.lv = 8; F.tick(f, T);
  assert(!f.sel, 'selo tek od razine 9'); assert(F.act(f, { type: 'porez' }, T).err);
  f.xp = F.xpAt(12); f.lv = 12; F.tick(f, T);
  assert(f.sel && f.sel.n === 0);
  for (let i = 0; i < 4; i++) assert(F.act(f, { type: 'deco', k: 'kucica', x: 8 + i, y: 9 }, T).ok);
  assert.strictEqual(F.housing(f), F.SELO.base + 16);
  for (let i = 0; i < 6; i++) f.pos.d.push(['lavanda', 2 + i, 11]);
  f.inv = { lubenica: 3 }; assert(F.act(f, { type: 'opskrba', it: 'lubenica', n: 3 }, T).ok); assert.strictEqual(f.sel.s, 200); assert.strictEqual(f.inv.lubenica, 1, 'samo koliko stane');
  assert(F.act(f, { type: 'opskrba', it: 'mrkva', n: 1 }, T).err, 'nemaš');
  F.tick(f, T + 12 * H);
  assert(f.sel.n >= 3, 'stanovnici dolaze: ' + f.sel.n); assert(f.sel.n <= F.popWant(f));
  assert(f.sel.b > 0 && f.sel.s < 200, 'plaćaju porez i jedu');
  const c0 = f.c, b0 = Math.floor(f.sel.b); assert(F.act(f, { type: 'porez' }, T + 12 * H).ok); assert.strictEqual(f.c, c0 + b0);
  // zakoni: stupanj i odmor vijeća
  assert(/Mjesto|selo/i.test(F.act(f, { type: 'law', k: 'straza' }, T + 12 * H).err), 'straža treba veće selo');
  assert(F.act(f, { type: 'law', k: 'rad' }, T + 12 * H).ok);
  assert(/sastaje/.test(F.act(f, { type: 'law', k: 'festa' }, T + 13 * H).err));
  f.bld.mlin = { q: [] }; f.inv.psenica = 3; F.act(f, { type: 'make', r: 'brasno' }, T + 13 * H);
  assert.strictEqual(f.bld.mlin.q[0].e, T + 13 * H + Math.round(F.RECIPES.brasno.m * F.MIN * 0.85), 'radna akcija ubrzava radionice');
  // bez hrane ljudi odlaze
  f.sel.s = 0; f.sel.x = 'visok'; const n1 = f.sel.n; F.tick(f, T + 40 * H);
  assert(F.happy(f).v < 35 && f.sel.n < n1, 'gladni i oporezivani odlaze');
  assert(F.act(f, { type: 'tax', k: 'nizak' }, T + 40 * H).ok && f.sel.x === 'nizak');
  // stupanj sela diže narudžbe
  f.sel.n = 45; assert.strictEqual(F.rankOf(f.sel.n), 2); assert(Math.abs(F.orderBonus(f) - 1.08) < 1e-9);
  assert(F.publicView(f).sel.n === 45);
  console.log('stancija: selo, porez, zalihe i vijeće ok');
}
{ // v2.35.2 (Ivan): tržnica se zasiti, pa se oporavi
  const T = 1e12, f = F.newFarm(T); f.inv = { mrkva: 300, kukuruz: 10 }; const c0 = f.c;
  assert(F.act(f, { type: 'sell', it: 'mrkva', n: 1 }, T).ok); assert.strictEqual(f.c, c0 + F.ITEMS.mrkva.p, 'prvi komad puna cijena');
  F.act(f, { type: 'sell', it: 'mrkva', n: 200 }, T); assert(Math.abs(F.priceMul(f, 'mrkva', T) - F.MARKET.min) < 1e-9, 'zasićeno');
  assert(f.c - c0 < 201 * F.ITEMS.mrkva.p * 0.8, 'mrkva se ne isplati u nedogled'); assert(F.MARKET.min >= 0.5, 'v2.38: blaži pad');
  assert.strictEqual(F.priceMul(f, 'kukuruz', T), 1, 'druga namirnica puna cijena');
  assert(F.priceMul(f, 'mrkva', T + 40 * F.MIN) > F.priceMul(f, 'mrkva', T + 20 * F.MIN), 'oporavlja se');
  assert.strictEqual(F.priceMul(f, 'mrkva', T + 61 * F.MIN), 1, 'v2.44: mrkva se oporavi za 1 h');
  assert.strictEqual(F.priceMul(f, 'mrkva', T + 30 * F.H), 1, 'nakon dovoljno vremena opet puna');
  const c1 = f.c; F.act(f, { type: 'sell', it: 'kukuruz', n: 2 }, T + 30 * F.H); assert.strictEqual(f.c, c1 + F.sellValue({ mk: {} }, 'kukuruz', 2, T)); assert(!f.mk.mrkva, 'staro se pobriše');
  console.log('stancija: tržnica se zasiti i oporavi ok');
}
{ // v2.44 (Ivan): jedna berba svih polja uvijek po punoj cijeni, pada tek višak
  const T = 1e12, f = F.newFarm(T); for (let i = 0; i < 54; i++) f.plots.push({}); // 60 polja
  const y = F.CROPS.dinja.y * 60; f.inv = { dinja: 3 * y }; const c0 = f.c;
  assert.strictEqual(F.mkFullLeft(f, 'dinja', T), y);
  assert(F.act(f, { type: 'sell', it: 'dinja', n: y }, T).ok); assert.strictEqual(f.c - c0, y * F.ITEMS.dinja.p, 'cijela berba puna cijena');
  assert.strictEqual(F.priceMul(f, 'dinja', T + F.CROPS.dinja.m * F.MIN), 1, 'do sljedeće berbe opet puna');
  const c1 = f.c; F.act(f, { type: 'sell', it: 'dinja', n: 2 * y }, T + F.CROPS.dinja.m * F.MIN);
  const got = f.c - c1, full = 2 * y * F.ITEMS.dinja.p; assert(got < full * 0.9 && got > full * 0.7, 'višak (zaliha) jeftiniji: ' + got / full);
  // stabla: berba svih stabala iste vrste puna cijena
  const g = F.newFarm(T); g.trees = [{ k: 'jabuka', t: 0 }, { k: 'jabuka', t: 0 }, null]; g.inv = { jabuke: 10 };
  assert.strictEqual(F.mkFullLeft(g, 'jabuke', T), 2 * F.TREES.jabuka.y);
  // stvari bez izvora (ribe, radionice) kao prije
  assert.strictEqual(F.mkFullLeft(g, 'vino', T), 0); assert.strictEqual(F.priceMul(g, 'vino', T), 1);
  console.log('stancija: v2.44 puna berba po punoj cijeni ok');
}
{ // v2.40 (Ivan): vojna baza na Školjiću – tvrđava, vojnici, obrane, bitka, plijen, štit, gusari
  const t = 1e12, I = F.ISLE, day = '2026-12-11';
  const mk = () => { const f = F.newFarm(t); f.c = 1e6; f.lv = 16; f.xp = F.xpAt(16); F.migrate(f); return f; };
  const a = mk();
  assert(/Školjić/.test(F.act(a, { type: 'tvrdava', x: I.x, y: I.y }, t).err), 'tvrđava traži Školjić');
  assert(F.act(a, { type: 'isle' }, t).ok);
  assert(F.act(a, { type: 'tvrdava', x: 2, y: 9 }, t).err, 'ne na glavnom otoku');
  const c0 = a.c; assert(F.act(a, { type: 'tvrdava', x: I.x + 3, y: I.y + 3 }, t).ok); assert.strictEqual(a.c, c0 - F.TVR[1].c);
  assert.strictEqual(a.vb.l, 1); assert(a.vb.sh > t, 'novi štit'); assert(F.act(a, { type: 'tvrdava', x: I.x, y: I.y }, t).err, 'samo jedna');
  assert(F.objects(a).some(o => o.w === 'v'), 'tvrđava je na karti');
  assert(!F.fits(a, I.x + 3, I.y + 3, 1, 1), 'zauzima mjesto');
  // obrane: samo na Školjiću, broj ovisi o razini tvrđave
  assert(F.act(a, { type: 'obrana', k: 'kula', x: 3, y: 9 }, t).err, 'obrana ne na glavnom otoku');
  assert(F.act(a, { type: 'obrana', k: 'kula', x: I.x, y: I.y }, t).ok);
  assert(F.act(a, { type: 'obrana', k: 'kula', x: I.x + 1, y: I.y }, t).ok);
  assert(/najviše/.test(F.act(a, { type: 'obrana', k: 'kula', x: I.x + 2, y: I.y }, t).err), 'najviše 2 kule na razini 1');
  assert(/razine 2/.test(F.act(a, { type: 'obrana', k: 'top', x: I.x + 2, y: I.y }, t).err), 'top od razine 2');
  assert(/razine 2/.test(F.act(a, { type: 'obranaUp', i: 0 }, t).err), 'obrana ne nadmašuje tvrđavu');
  assert(F.act(a, { type: 'move', what: 'o', i: 0, x: 2, y: 2 }, t).err, 'obrana se ne seli na glavni otok');
  assert(F.act(a, { type: 'move', what: 'v', i: 0, x: I.x + 4, y: I.y + 4 }, t).ok, 'tvrđava se seli po Školjiću');
  // nadogradnja tvrđave kod majstora
  assert(F.act(a, { type: 'up', k: 'v' }, t).ok); F.upTick(a, t + F.TV_UPTIME[2] * MIN); assert.strictEqual(a.vb.l, 2);
  assert(F.act(a, { type: 'obranaUp', i: 0 }, t).ok); assert.strictEqual(a.vb.o[0][3], 2);
  assert(F.act(a, { type: 'remove', what: 'o', i: 1 }, t).ok); assert.strictEqual(a.vb.o.length, 1);
  // vojnici: novčići + hrana s imanja, red, mjesto u vojsci
  // svaka vrsta vojnika ima svoju zgradu (vojarnu) na Školjiću
  assert(/Kasarn/.test(F.act(a, { type: 'vojnik', k: 'seljak', n: 1 }, t).err), 'bez kasarne nema seljaka');
  assert(F.act(a, { type: 'vojarna', k: 'seljak', x: 3, y: 9 }, t).err, 'vojarna ne na glavnom otoku');
  const vc = a.c; assert(F.act(a, { type: 'vojarna', k: 'seljak', x: I.x + 6, y: I.y + 1 }, t).ok); assert.strictEqual(a.c, vc - F.VOJARNE.seljak.c);
  assert(F.act(a, { type: 'vojarna', k: 'seljak', x: I.x + 6, y: I.y + 4 }, t).err, 'jedna kasarna');
  assert(F.objects(a).some(o => o.w === 'k' && o.i === 'seljak'), 'kasarna je na karti');
  assert(F.act(a, { type: 'vojarna', k: 'uskok', x: I.x + 6, y: I.y + 4 }, t).ok);
  assert(F.act(a, { type: 'move', what: 'k', i: 'uskok', x: 2, y: 2 }, t).err, 'vojarna se ne seli na glavni otok');
  assert(/krumpir|🥔/.test(F.act(a, { type: 'vojnik', k: 'seljak', n: 1 }, t).err), 'bez hrane nema vojnika');
  a.inv.krumpir = 100; a.inv.kukuruz = 100; a.inv.kruh = 40; a.cap = 1000;
  assert(/razine 3/.test(F.act(a, { type: 'vojnik', k: 'konjanik' }, t).err));
  assert(F.act(a, { type: 'vojnik', k: 'seljak', n: 5 }, t).ok); assert.strictEqual(a.inv.krumpir, 90); assert.strictEqual(a.vb.b.seljak.q.length, 5);
  assert(F.act(a, { type: 'vojnikX', k: 'seljak' }, t).ok); assert.strictEqual(a.inv.krumpir, 92, 'otkazivanje vraća hranu');
  assert(F.act(a, { type: 'vojnik', k: 'uskok', n: 20 }, t).ok);
  assert(F.armySpace(a.vb) + F.queueSpace(a.vb) <= F.TVR[2].cap, 'ne preko kapaciteta');
  assert(a.vb.b.uskok.q.length <= F.vojQMax(a.vb), 'red vojarne ograničen');
  F.tick(a, t + 2 * F.H); assert(!a.vb.b.seljak.q.length && !a.vb.b.uskok.q.length && a.vb.tr.seljak === 4 && a.vb.tr.uskok > 0, 'obučeni ulaze u vojsku');
  // zidine: zatvoreni krug štiti ono unutra, otvoren ne štiti ništa
  { const vb = { l: 2, p: [I.x + 5, I.y + 5], o: [], tr: {} };
    assert.strictEqual(F.vbClosedCount(vb).n, 0);
    for (let x = I.x + 4; x <= I.x + 7; x++) for (let y = I.y + 4; y <= I.y + 7; y++) if (x === I.x + 4 || x === I.x + 7 || y === I.y + 4 || y === I.y + 7) vb.o.push(['zid', x, y, 1]);
    const cl = F.vbClosed(vb); assert(cl.has((I.x + 5) + ',' + (I.y + 5)) && cl.has((I.x + 6) + ',' + (I.y + 6)), 'tvrđava unutar zidina');
    assert(!cl.has((I.x + 4) + ',' + (I.y + 4)) && !cl.has((I.x + 1) + ',' + (I.y + 1)));
    const open = JSON.parse(JSON.stringify(vb)); open.o.splice(1, 1); assert.strictEqual(F.vbClosed(open).size, 0, 'rupa u zidu = ništa zatvoreno');
    // v2.50 bitka uživo: pješak udari u zid i ruši ga, strijelac gađa preko zida
    const one = (k, v) => { const B = F.bkInit(v, { [k]: 1 }, false, 16); assert(F.bkDeploy(B, k, I.x + 5.5, I.y + 2.5), 'spuštanje izvan crvene zone'); for (let i = 0; i < 150 && !B.over; i++) F.bkStep(B); return B; };
    const Bs = one('seljak', vb), wallHit = Bs.S.some(s => s.wall && s.hp < s.mx);
    assert(wallHit && Bs.S[0].hp === Bs.S[0].mx, 'seljak ruši zid, do tvrđave ne dođe');
    const Bo = one('seljak', open); assert(!Bo.S.some(s => s.wall && s.hp < s.mx) && Bo.S[0].hp < Bo.S[0].mx, 'kroz rupu u zidu ide ravno na tvrđavu');
    const Ba = one('strijelac', vb); assert(Ba.S[0].hp < Ba.S[0].mx && !Ba.S.some(s => s.wall && s.hp < s.mx), 'strijelac gađa preko zidina');
    // crvena zona: ne uz zgradu i ne na zid; na rubu oko otoka uvijek; galija samo na moru
    const B0 = F.bkInit(vb, { seljak: 3, galija: 1 }, false, 16);
    assert(F.bkCanDrop(B0, 'seljak', I.x + 5.5, I.y + 3.5) && !F.bkCanDrop(B0, 'seljak', I.x + 5.5, I.y + 5.5) && !F.bkCanDrop(B0, 'seljak', I.x + 4.5, I.y + 4.5), 'crvena zona');
    assert(F.bkCanDrop(B0, 'seljak', I.x - 1.5, I.y + 5) && !F.bkCanDrop(B0, 'seljak', I.x - 3, I.y + 5), 'rub oko otoka');
    assert(!F.bkCanDrop(B0, 'galija', I.x + 1.5, I.y + 1.5) && F.bkCanDrop(B0, 'galija', I.x - 1, I.y + 3), 'galija na moru');
    assert(!F.bkDeploy(B0, 'uskok', I.x - 1, I.y) && !F.bkDeploy(B0, 'constructor', I.x - 1, I.y), 'samo vojnici iz vojske');
    for (let i = 0; i < 3; i++) assert(F.bkDeploy(B0, 'seljak', I.x - 1, I.y + i));
    assert(!F.bkDeploy(B0, 'seljak', I.x - 1, I.y + 4), 'ne više nego što imaš'); }
  { // v2.50 (Ivan): nadogradnja cijelog reda zidina
    const f = F.newFarm(t); f.c = 1e6; f.lv = 25; f.xp = F.xpAt(25); F.migrate(f); for (let i = 0; i < 4; i++) F.act(f, { type: 'isle' }, t);
    F.act(f, { type: 'tvrdava', x: I.x + 8, y: I.y + 8 }, t); f.vb.l = 3;
    for (let x = 0; x < 6; x++) f.vb.o.push(['zid', I.x + 1 + x, I.y + 1, 1]);
    f.vb.o.push(['zid', I.x + 1, I.y + 2, 1], ['zid', I.x + 1, I.y + 3, 1], ['zid', I.x + 9, I.y + 1, 1]);
    assert.strictEqual(F.wallRow(f.vb, 0, 'h').length, 6, 'vodoravni red bez rupe'); assert.strictEqual(F.wallRow(f.vb, 0, 'v').length, 3, 'okomiti red'); assert.strictEqual(F.wallRow(f.vb, 0, 'sve').length, 9);
    const c0 = f.c, r = F.act(f, { type: 'obranaUp', i: 2, row: 'h' }, t);
    assert(r.ok, r.err); assert.strictEqual(f.vb.o.filter(o => o[3] === 2).length, 6); assert.strictEqual(c0 - f.c, 6 * F.defUpCost('zid', 1));
    f.c = F.defUpCost('zid', 1) * 2; F.act(f, { type: 'obranaUp', i: 6, row: 'sve' }, t); assert.strictEqual(f.vb.o.filter(o => o[0] === 'zid' && o[3] === 2).length, 8, 'koliko novčića dopušta');
  }
  // bitka: čista funkcija, slabija baza pada, jaka izdrži; zamke se ne broje
  const fight = (army, vb, nuke) => F.bkRun(vb, army, F.bkAuto(vb, army, 10), null, nuke, 10);
  const weak = F.npcBase(1, () => 0.3); weak.o = weak.o.filter(o => o[0] === 'zid'); weak.tr = {};
  const r1 = fight({ uskok: 15, seljak: 5 }, weak);
  assert.strictEqual(r1.pct, 100); assert.strictEqual(r1.z, 3); assert(r1.tv);
  assert.deepStrictEqual(r1, fight({ uskok: 15, seljak: 5 }, weak), 'bitka je uvijek ista (deterministička)');
  const strong = F.npcBase(5, () => 0.4);
  const r2 = fight({ seljak: 10 }, strong);
  assert(r2.pct < 50 && r2.z === 0 && !r2.back.seljak, 'slaba vojska propadne');
  assert.deepStrictEqual(r2.lost, { seljak: 10 });
  { // preglednik (tik po tik, spušta usput) i server (bkRun iz popisa) dobiju isto
    const army = { uskok: 8, strijelac: 6, konjanik: 2 }, vb = F.npcBase(3, () => 0.6), dep = [], B = F.bkInit(vb, army, false, 10);
    const plan = F.bkAuto(vb, army, 10, 2).map((d, i) => [d[0] * 7 + (i % 3) * 11, d[1], d[2], d[3]]);
    let i = 0;
    while (!B.over) { while (i < plan.length && plan[i][0] <= B.t) { const d = plan[i++]; if (F.bkDeploy(B, d[1], d[2] / 10, d[3] / 10)) dep.push([B.t, d[1], d[2], d[3]]); } F.bkStep(B); if (B.t === 400) break; }
    assert.deepStrictEqual(F.bkRun(vb, army, dep, B.t, false, 10), F.bkRes(B), 'isti ishod u pregledniku i na serveru');
    assert.deepStrictEqual(F.bkRun(vb, army, [], null, false, 10), { pct: 0, tv: false, z: 0, sent: {}, lost: {}, back: {} }, 'bez spuštanja nema bitke');
  }
  // napad na igrača: plijen iznad riznice, izvještaji, štit, ugled, granice
  const b = mk(); F.act(b, { type: 'isle' }, t); F.act(b, { type: 'tvrdava', x: I.x + 1, y: I.y + 1 }, t);
  b.c = 20000; b.inv = { vino: 40, sir: 30 }; b.vb.u = 100;
  assert(/štitom/.test(F.vbCheck(b, 2, a, 1, t, day)), 'novi igrač ima štit');
  b.vb.sh = 0;
  assert(/sebe/i.test(F.vbCheck(a, 1, a, 1, t, day)));
  const lm = F.lootMax(b, a); assert.strictEqual(lm, Math.min(F.TVR[2].maxLoot, Math.floor((20000 - F.TVR[1].safe) * F.VB.loot)));
  const ac = a.c, bc = b.c;
  // v2.50: napad = attackStart (odmah se broji) + attackEnd (bitka iz popisa spuštanja)
  const attack = (vic, vid, vn, at, aid, an, tt, dd, osv, nk) => { const s0 = F.attackStart(vic, vid, at, aid, tt, dd, osv, nk); if (s0.err) return s0; return F.attackEnd(vic, vid, vn, at, aid, an, tt, s0.P, F.bkAuto(s0.P.snap, s0.P.army, s0.P.n), null); };
  const R = attack(b, 2, 'Bero', a, 1, 'Ana', t, day);
  assert(R.ok, R.err); assert(R.res.pct >= 50, 'jaka vojska ruši slabu tvrđavu: ' + R.res.pct);
  assert(R.coins > 0 && a.c === ac + R.coins && b.c === bc - R.coins, 'novčići prelaze');
  assert(Object.keys(R.items).length && a.box.some(x => x.f === '⚔️ Bero'), 'stvari idu napadaču u darove');
  assert(b.vb.sh > t, 'napadnuti dobije štit'); assert.strictEqual(a.vb.sh, 0, 'napadač gubi štit');
  assert(b.vb.sh <= t + 6 * F.H, 'štit najviše 6 h (v2.46)'); { const vb0 = b.vb.sh; b.vb.sh = t + 24 * F.H; F.vbTick(b, t); assert.strictEqual(b.vb.sh, t + 6 * F.H, 'stari dugi štit se skrati'); b.vb.sh = vb0; }
  assert(a.vb.u > 0 && b.vb.u < 100, 'ugled');
  assert.strictEqual(a.vb.rp[0].a, 1); assert.strictEqual(b.vb.rp[0].a, 0); assert.strictEqual(b.vb.rp[0].id, 1);
  assert(/danas|štit/.test(F.vbCheck(b, 2, a, 1, t + 1, day)), 'isti protivnik ne opet isti dan');
  // osveta ide preko štita
  b.vb.tr = { seljak: 20 };
  assert(F.vbCheck(a, 1, b, 2, t, day) === null || /štit/.test(F.vbCheck(a, 1, b, 2, t, day)));
  a.vb.sh = t + F.H; assert(/štit/.test(F.vbCheck(a, 1, b, 2, t, day))); assert.strictEqual(F.vbCheck(a, 1, b, 2, t, day, true), null, 'osveta preko štita');
  const R2 = attack(a, 1, 'Ana', b, 2, 'Bero', t + 10, day, true); assert(R2.ok);
  assert.strictEqual(b.vb.rp.find(r => !r.a).rv, 1, 'osveta je iskorištena');
  // obrana koja izdrži donese nagradu
  if (!R2.res.z) assert(R2.defPay > 0 && a.vb.rp[0].dp > 0);
  // tko nema tvrđavu, ne može biti napadnut
  const c = mk(); assert(/nema tvrđavu/.test(F.vbCheck(c, 3, a, 1, t, day)));
  // gusari: 3 na dan, samo novčići
  a.vb.tr = { uskok: 10 }; const g0 = a.c;
  const attackNpc = vb => { const s0 = F.attackNpcStart(a, vb, t, day); if (s0.err) return s0; return F.attackNpcEnd(a, s0.P, t, F.bkAuto(s0.P.snap, s0.P.army, 10), null); };
  const N = attackNpc(F.npcBase(1, () => 0.5)); assert(N.ok && a.c === g0 + N.coins);
  assert.strictEqual((a.vb.tr.uskok || 0), 10 - (N.res.lost.uskok || 0), 'poginuli se ne vraćaju');
  a.vb.tr = { uskok: 5 }; attackNpc(F.npcBase(1)); a.vb.tr = { uskok: 5 }; attackNpc(F.npcBase(1)); a.vb.tr = { uskok: 5 };
  assert(/3 puta/.test(attackNpc(F.npcBase(1)).err));
  // javni prikaz: bez vojske po vrstama
  const pv = F.publicView(a); assert(pv.vb && pv.vb.l === 2 && !pv.vb.tr && typeof pv.vb.n === 'number');
  console.log('stancija: tvrđava, vojska, obrane, bitke, plijen, štit, osveta i gusari ok');
}
{ // v2.40 na serveru: izviđanje, napad, obavijest branitelju
  const FS = require('../server/farma.js');
  const docs = new Map(), users = { 1: { id: 1, uname: 'a', friends: { 2: 'ok' } }, 2: { id: 2, uname: 'b', friends: { 1: 'ok' } }, 3: { id: 3, uname: 'c' } }, out = [], pushed = [];
  const fm = FS.create({ store: { docs, get: k => docs.get(k), put: (k, v) => docs.set(k, v) }, ACC: { user: id => users[id], addDuk: () => 0 }, send: (ws, m) => out.push(m), toUser: (uid, m) => pushed.push([uid, m]), userRow: x => x, newImgs: () => ({}), day: () => '2026-12-11' });
  const t0 = fm.now(), I = F.ISLE;
  const mk = (x) => { const f = F.newFarm(t0); f.c = 50000; f.lv = 18; f.xp = F.xpAt(18); F.migrate(f); F.act(f, { type: 'isle' }, t0); F.act(f, { type: 'tvrdava', x: I.x + x, y: I.y + 1 }, t0); f.vb.sh = 0; return f; };
  const A = mk(1), B = mk(3), C = mk(2); A.vb.tr = { uskok: 15, seljak: 5 }; A.vb.l = 2; B.inv = { vino: 10 };
  docs.set('farma:1', A); docs.set('farma:2', B); docs.set('farma:3', C);
  const c = {}, last = () => out[out.length - 1];
  fm.message({ type: 'farmaAttack' }, c, null, users[1]);
  assert(/isteklo/.test(last().msg), 'napad bez izviđanja ne ide');
  fm.message({ type: 'farmaVb', k: 'susjed', id: 3 }, c, null, users[1]);
  assert(/prijatelj/.test(last().msg), 'ne-prijatelj samo preko traženja');
  fm.message({ type: 'farmaVb', k: 'trazi' }, c, null, users[1]);
  assert.strictEqual(last().type, 'farmaScout'); assert([2, 3].includes(last().id)); assert(last().f.vb && last().loot > 0);
  const foe = last().id, coins = docs.get('farma:1').c;
  assert.strictEqual(coins, 50000 - F.TVR[1].c - F.isleCost(0) - F.VB.find * 2, 'traženje se plaća');
  // v2.50 bitka uživo: start → spuštanja → kraj
  const fight = (nuke) => {
    fm.message(nuke ? { type: 'farmaAttack', nuke: 1 } : { type: 'farmaAttack' }, c, null, users[1]);
    const go = last(); assert.strictEqual(go.type, 'farmaBattleGo', JSON.stringify(go)); assert(go.vb && go.vb.p && go.army && go.n > 0);
    const vb = Object.assign({}, go.vb, { tr: go.g }), dep = F.bkAuto(vb, go.army, go.n);
    fm.message({ type: 'farmaDeploy', d: dep }, c, null, users[1]);
    fm.message({ type: 'farmaAttackEnd', T: F.BK.T }, c, null, users[1]);
    return { go, dep, bt: last() };
  };
  const { go, dep, bt } = fight();
  assert.strictEqual(bt.type, 'farmaBattle'); assert.deepStrictEqual(bt.res, F.bkRun(Object.assign({}, go.vb, { tr: go.g }), go.army, dep, F.BK.T, false, go.n), 'server ponovi istu bitku');
  assert(Object.values(bt.res.sent).reduce((x, y) => x + y, 0) === dep.length, 'svi spušteni');
  assert(pushed.some(([uid, m]) => uid === foe && m.note && /tvrđav/.test(m.note)), 'branitelj dobije obavijest');
  assert(docs.get('farma:' + foe).vb.rp.length === 1);
  fm.message({ type: 'farmaAttack' }, c, null, users[1]);
  assert(/isteklo/.test(last().msg), 'jedno izviđanje = jedan napad');
  // gusari
  docs.get('farma:1').vb.tr = { uskok: 10 };
  fm.message({ type: 'farmaVb', k: 'gusari' }, c, null, users[1]);
  assert.strictEqual(last().type, 'farmaScout'); assert.strictEqual(last().kind, 'gusari'); assert.strictEqual(last().f.i2, 10);
  { const r = fight(); assert(r.bt.type === 'farmaBattle' && r.bt.npc && r.go.npc); }
  // spuštanje u prošlost (premotavanje bitke) se ne prima, a bitka se završi i kad veza ode
  docs.get('farma:1').vb.tr = { uskok: 10 }; docs.get('farma:1').vb.d.g = 0;
  fm.message({ type: 'farmaVb', k: 'gusari' }, c, null, users[1]); fm.message({ type: 'farmaAttack' }, c, null, users[1]);
  assert(c.vbA, 'bitka traje'); c.vbA.t0 -= 30e3;
  fm.message({ type: 'farmaDeploy', d: [[5, 'uskok', (I.x + 5) * 10, (I.y + 12) * 10], [295, 'uskok', (I.x + 5) * 10, (I.y + 11) * 10]] }, c, null, users[1]);
  assert.strictEqual(c.vbA.dep.length, 1, 'staro spuštanje odbijeno');
  const n0 = out.length; fm.leave(c);
  assert(!c.vbA && out.length === n0 && docs.get('farma:1').vb.rp[0].npc, 'odlazak završi bitku');
  // v2.47: nuklearka preko servera, burza
  const A2 = docs.get('farma:1'); A2.vb.tr = { uskok: 10 }; A2.vb.nk = 1; A2.vb.d = null;
  const foe2 = 2; docs.get('farma:2').vb.sh = 0; // samo prijatelj 2 se može izviđati preko 'susjed'; štit od prvog napada se makne
  fm.message({ type: 'farmaVb', k: 'susjed', id: foe2 }, c, null, users[1]);
  assert.strictEqual(last().type, 'farmaScout'); {
    const r = fight(true);
    assert.strictEqual(r.bt.type, 'farmaBattle'); { assert(last().nk === 1 && last().res.nk === 1, 'nuklearka ispaljena'); assert.strictEqual(docs.get('farma:1').vb.nk, 0, 'nuklearka potrošena'); assert(pushed.some(([uid, m]) => uid === foe2 && m.note && /NUKLEARKU/.test(m.note)), 'branitelj zna za nuklearku'); }
  }
  fm.message({ type: 'farmaBurza' }, c, null, users[1]);
  const bzm = last(); assert.strictEqual(bzm.type, 'farmaBurza'); assert(bzm.p.ulje > 0 && Array.isArray(bzm.h.ulje) && bzm.next > bzm.now - 1);
  assert(!docs.has('farma:stburza') && docs.has('stburza'), 'burza nije u ključu farma:');
  const c0 = docs.get('farma:1').c;
  fm.message({ type: 'farmaBurzaTrade', k: 'ulje', n: 10 }, c, null, users[1]);
  assert(docs.get('farma:1').bz.ulje.n === 10 && docs.get('farma:1').c < c0, 'kupnja dionica');
  fm.message({ type: 'farmaBurzaTrade', k: 'constructor', n: 10 }, c, null, users[1]);
  assert(out.some(m => m.type === 'farmaErr' && /Nepoznata/.test(m.msg)), 'samo prave dionice');
  fm.message({ type: 'farmaBurzaTrade', k: 'ulje', n: -10 }, c, null, users[1]);
  assert(!docs.get('farma:1').bz.ulje && docs.get('farma:1').c < c0, 'prodaja (provizija)');
  // v2.60: kripto preko servera
  const KT = x => fm.message(Object.assign({ type: 'farmaKriptoTrade' }, x), c, null, users[1]);
  fm.message({ type: 'farmaKripto' }, c, null, users[1]);
  const krm = last(); assert.strictEqual(krm.type, 'farmaKripto'); assert(krm.c.stan.p > 0 && krm.next > krm.now - 1 && docs.has('stkripto'));
  const me1 = docs.get('farma:1'); me1.lv = Math.max(me1.lv, 10); me1.c = 50000;
  KT({ k: 'stan', n: 5, p: 0.01 }); assert(out.slice(-2).some(m => m.type === 'farmaErr' && /promijenila/.test(m.msg)) && me1.c === 50000, 'lažna cijena odbijena');
  KT({ k: 'stan', n: 5 }); assert.strictEqual(me1.c, 50000, 'bez cijene nema trgovine');
  KT({ k: 'stan', n: 5, p: krm.c.stan.p }); assert(docs.get('farma:1').kr.stan.n === 5 && docs.get('farma:1').c === 50000 - F.kriptoCost(5, krm.c.stan.p), 'kupnja kripta');
  for (const k of ['__proto__', 'constructor', {}, null]) { const cc = docs.get('farma:1').c; KT({ k, n: 1, p: 1 }); assert(docs.get('farma:1').c === cc && /Nepoznata/.test(last().msg), 'samo prave valute'); }
  // stara burza bez novih tvrtki se dopuni
  { const B = docs.get('stburza'); delete B.p.arena; delete B.h.arena; fm.message({ type: 'farmaBurza' }, c, null, users[1]); assert(last().p.arena === F.BURZA.s.arena.b && last().h.arena.length === 1, 'nova tvrtka u starom stanju'); }
  console.log('stancija na serveru: izviđanje, napad, gusari, nuklearka, burza i kripto ok');
}
{ // v2.48 (prijedlog #48): klanovi na serveru
  const FS = require('../server/farma.js');
  const docs = new Map(), users = {}, out = [], pushed = [];
  for (let i = 1; i <= 4; i++) users[i] = { id: i, uname: 'k' + i };
  const fm = FS.create({ store: { docs, get: k => docs.get(k), put: (k, v) => docs.set(k, v) }, ACC: { user: id => users[id], addDuk: () => 0 }, send: (ws, m) => out.push(m), toUser: (uid, m) => pushed.push([uid, m]), userRow: x => x, newImgs: () => ({}), day: () => '2026-12-21' });
  const t0 = fm.now(), I = F.ISLE, c = {}, last = () => out[out.length - 1], K = (uid, x) => fm.message(Object.assign({ type: 'farmaKlan' }, x), c, null, users[uid]);
  const mk = (x) => { const f = F.newFarm(t0); f.c = 50000; f.lv = 18; f.xp = F.xpAt(18); F.migrate(f); F.act(f, { type: 'isle' }, t0); F.act(f, { type: 'tvrdava', x: I.x + x, y: I.y + 1 }, t0); f.vb.sh = 0; return f; };
  for (let i = 1; i <= 3; i++) docs.set('farma:' + i, mk(i)); const low = F.newFarm(t0); low.lv = 5; docs.set('farma:4', low);
  K(1, { k: 'my' }); assert(last().type === 'farmaKlan' && !last().my && Array.isArray(last().list));
  K(1, { k: 'create', n: '<b>' }); assert(/3 znaka/.test(last().msg), 'kratko ime');
  K(1, { k: 'create', n: ' Bura  ', e: '🌊' }); const cr = out.filter(m => m.type === 'farmaKlan').pop();
  assert(cr.my && cr.my.n === 'Bura' && cr.my.e === '🌊' && docs.get('farma:1').kl === cr.my.id && docs.get('farma:1').c === 50000 - F.TVR[1].c - F.isleCost(0) - F.KLAN.c, 'osnivanje');
  K(2, { k: 'create', n: 'bura' }); assert(/već postoji/.test(last().msg), 'jedinstveno ime');
  K(4, { k: 'join', id: cr.my.id }); assert(/razine/.test(last().msg), 'razina za klan');
  K(2, { k: 'join', id: cr.my.id }); assert(docs.get('farma:2').kl === cr.my.id && docs.get('stklan:' + cr.my.id).m.length === 2, 'pridruživanje');
  assert(pushed.some(([u, m]) => u === 1 && m.type === 'farmaKlan' && m.my.m.length === 2), 'vođa vidi novog člana');
  // svoje ne napadaš, a traženje ne nudi člana klana
  const A = docs.get('farma:1'), B = docs.get('farma:2');
  assert(/klana/.test(F.vbCheck(B, 2, Object.assign(A, { vb: Object.assign(A.vb, { tr: { uskok: 5 } }) }), 1, t0, '2026-12-21')), 'bez napada na člana');
  K(2, { k: 'chat', x: 'Bok svima\u0007' }); assert.strictEqual(docs.get('stklan:' + cr.my.id).ch[0].x, 'Bok svima', 'razgovor');
  K(2, { k: 'give', c: 300 }); assert(docs.get('stklan:' + cr.my.id).kasa === 300 && docs.get('farma:2').c === 50000 - F.TVR[1].c - F.isleCost(0) - 300, 'uplata');
  K(2, { k: 'pay', id: 2, c: 100 }); assert(/vođa/.test(last().msg), 'samo vođa dijeli');
  K(1, { k: 'pay', id: 2, c: 1000 }); assert(/Neispravan/.test(last().msg), 'ne više od blagajne');
  K(1, { k: 'pay', id: 2, c: 200 }); assert(docs.get('stklan:' + cr.my.id).kasa === 100, 'vođa dijeli');
  { // v2.51.3: iz blagajne najviše KLAN.payDay na dan po igraču, i nakon izlaska iz klana
    const id = cr.my.id, max = F.KLAN.payDay, got = () => docs.get('farma:2').c, c0 = got();
    docs.get('stklan:' + id).kasa = 3 * max;
    K(1, { k: 'pay', id: 2, c: max }); assert(/još najviše/.test(last().msg) && got() === c0, 'preko dnevnog limita');
    K(1, { k: 'pay', id: 2, c: max - 200 }); assert.strictEqual(got(), c0 + max - 200, 'do limita');
    K(2, { k: 'leave' }); K(2, { k: 'join', id });
    K(1, { k: 'pay', id: 2, c: 1 }); assert(/već dobio/.test(last().msg) && got() === c0 + max - 200, 'izlazak iz klana ne vraća limit');
    docs.get('farma:2').kp.d = 'jučer'; K(1, { k: 'pay', id: 2, c: 1 }); assert.strictEqual(got(), c0 + max - 199, 'novi dan');
    docs.get('stklan:' + id).kasa = 100; }
  K(2, { k: 'kick', id: 1 }); assert(/vođa/.test(last().msg));
  K(1, { k: 'kick', id: 2 }); assert(!docs.get('farma:2').kl && docs.get('stklan:' + cr.my.id).m.length === 1, 'izbacivanje');
  K(2, { k: 'join', id: cr.my.id }); K(1, { k: 'leave' });
  assert(!docs.get('farma:1').kl && docs.get('stklan:' + cr.my.id).o === 2, 'vođa ode, novi vođa');
  K(2, { k: 'leave' }); K(3, { k: 'my' }); assert(!last().list.some(x => x.id === cr.my.id), 'prazan klan nestane s popisa');
  console.log('stancija: klanovi ok');
}
{ // v2.47 (prijedlog #48): HIMARS, nuklearka, burza
  assert(F.TROOPS.himars && F.VOJARNE.himars && F.TROOPS.himars.vl === 5 && F.TROOPS.himars.rng, 'HIMARS');
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const vb = F.npcBase(5, rnd), army = { uskok: 10 };
  const dep = F.bkAuto(vb, army, 10), r0 = F.bkRun(vb, army, dep, null, false, 10), r1 = F.bkRun(vb, army, dep, null, true, 10), Bn = F.bkInit(vb, army, true, 10);
  assert(r1.pct >= r0.pct && Bn.S[0].hp === Bn.S[0].mx * F.NUKE.left, 'nuklearka oslabi bazu prije bitke');
  const t = 1e12, f = F.newFarm(t); f.c = 100000; f.lv = 30; f.xp = F.xpAt(30); F.migrate(f); F.act(f, { type: 'isle' }, t); F.act(f, { type: 'tvrdava', x: F.ISLE.x + 1, y: F.ISLE.y + 1 }, t);
  assert(/razine/.test(F.act(f, { type: 'nuklearka' }, t).err), 'nuklearka tek na tvrđavi 5');
  f.vb.l = 5; f.inv.ulje = 10; f.inv.vino = 10;
  const ok = F.act(f, { type: 'nuklearka' }, t); assert(!ok.err && f.vb.nk === 1 && f.inv.ulje === 4, 'kupnja nuklearke');
  assert(F.act(f, { type: 'nuklearka' }, t).err, 'najviše jedna');
  assert(/Nemaš nuklearku/.test(F.nukeWhy({ vb: {} }, null, t)));
  assert(/nedavno/.test(F.nukeWhy(f, { vb: { nkt: t - F.H } }, t)), 'ista tvrđava ne može dvaput u danu');
  // burza: cijene ostaju u granicama, provizija sprječava zaradu kupi-prodaj
  const B = F.burzaNew(0); for (let i = 0; i < 5000; i++) F.burzaStep(B, rnd);
  for (const k in F.BURZA.s) { const S = F.BURZA.s[k]; assert(B.p[k] >= S.b * 0.2 - 1e-9 && B.p[k] <= S.b * 5, 'cijena u granicama ' + k); assert(B.h[k].length === F.BURZA.hist); }
  const g = { c: 10000, lv: 9 }; assert(/razini/.test(F.burzaTrade(g, 'ulje', 1, 50).err)); g.lv = 10;
  assert(F.burzaTrade(g, '__proto__', 1, 50).err && F.burzaTrade(g, 'ulje', 1.5e9, 50).err && F.burzaTrade(g, 'ulje', 'x', 50).err);
  assert(F.burzaTrade(g, 'ulje', 100, 50).ok && g.c === 10000 - Math.ceil(100 * 50 * 1.015));
  assert(F.burzaTrade(g, 'ulje', -100, 50).ok && g.c < 10000 && !g.bz.ulje, 'kupi pa prodaj po istoj cijeni = gubitak provizije');
  assert(F.burzaTrade(g, 'ulje', -1, 50).err, 'ne prodaje se što nemaš');
  // v2.60.1: najviše 300 dionica; tko od prije ima više može ih prodati, ali ne i dokupiti
  assert.strictEqual(F.BURZA.max, 300);
  { const o = { c: 1e6, lv: 10, bz: { ulje: { n: 2000, c: 120000 }, arena: { n: 1, c: 75 } } };
    assert(/Najviše 300/.test(F.burzaTrade(o, 'arena', 300, 50).err) && /Najviše 300/.test(F.burzaTrade(o, 'ulje', 1, 50).err));
    assert(F.burzaTrade(o, 'ulje', -1500, 50).ok && o.bz.ulje.n === 500 && o.bz.ulje.c === 30000, 'prodaja starih zaliha');
    assert(F.burzaTrade(o, 'ulje', -Infinity, 50).err && F.burzaTrade(o, 'ulje', -1e9, 50).ok && !o.bz.ulje && o.c === 1e6 + Math.floor(1500 * 50 * 0.985) + Math.floor(500 * 50 * 0.985), 'nikad ne proda više nego što ima'); }
  console.log('stancija: HIMARS, nuklearka i burza ok');
}
{ // v2.60 (prijedlog #53): kripto
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, R = F.KRIPTO, D = '2026-12-25';
  const K = F.kriptoNew(0); let bust = 0, born = 0;
  for (let i = 0; i < 20000; i++) {
    const b4 = Object.fromEntries(Object.entries(K.c).map(([k, C]) => [k, [C.p, C.g]])); K.t += R.step; F.kriptoStep(K, rnd);
    for (const k in R.s) { const C = K.c[k], S = R.s[k];
      assert(C.p === 0 || (C.p >= S.b * R.lo && C.p <= S.b * R.hi), 'cijena u granicama ' + k); assert(C.h.length <= R.hist);
      if (b4[k][0] && !C.p) { bust++; assert(C.g === b4[k][1] && C.up === K.t + R.off); }
      if (!b4[k][0] && C.p) { born++; assert(C.g === b4[k][1] + 1 && C.p === S.b, 'novo izdanje'); } }
  }
  assert(bust > 5 && born >= bust - 3, 'valute propadaju i vraćaju se');
  // nema sigurne zarade: prosječan korak cijene je nula (uz propast), za svaku valutu i od niske cijene
  for (const k in R.s) for (const s of [0.4, 1, 2]) { let sum = 0; const N = 60000, p0 = R.s[k].b * s;
    for (let i = 0; i < N; i++) { const Q = F.kriptoNew(0); Q.c[k].p = p0; F.kriptoStep(Q, rnd); sum += Q.c[k].p / p0; }
    assert(Math.abs(sum / N - 1) < 0.004, `prosjek koraka ${k} ${s}: ${sum / N}`); }
  const Q = F.kriptoNew(0), g = { c: 100000, lv: 9 }, T = (k, n, p = Q.c[k] && Q.c[k].p, d = D) => F.kriptoTrade(g, k, n, Q, p, d);
  assert(/razini/.test(T('stan', 1).err)); g.lv = 10;
  for (const n of [0, NaN, Infinity, '5', null, 0.5, 1e9, [3]]) assert(T('stan', n).err, 'neispravna količina ' + n);
  assert.strictEqual(g.c, 100000);
  // dnevna granica: 10 × 300 = 3000, prodaja je ne vraća, novi dan da
  assert.strictEqual(F.kriptoCan(g, 'stan', Q.c.stan, D), 29); assert(/najviše 3000/.test(T('stan', 30).err));
  assert(T('stan', 29).ok); assert.strictEqual(g.c, 100000 - 2958); assert(T('stan', 1).err, 'preko granice');
  assert(T('stan', -29).ok && g.c < 100000 && !g.kr.stan, 'kupi pa prodaj = gubitak provizije');
  assert.strictEqual(F.kriptoLeft(g, D), 42); assert.strictEqual(F.kriptoLeft(g, '2026-12-26'), 3000);
  assert(T('stan', 10, 100, '2026-12-26').ok && T('stan', -4, 100, '2026-12-26').ok); assert(g.kr.stan.n === 6 && g.kr.stan.c === 612, 'djelomična prodaja');
  assert(T('gale', -1).err, 'ne prodaje se što nemaš');
  // propast: ulog vrijedi 0 i kad krene novo izdanje, a otpis ne daje novčiće
  const c1 = g.c; Q.c.stan.p = 0; assert(/propao/.test(T('stan', 1, 0, '2026-12-27').err)); Q.c.stan.p = 100; Q.c.stan.g++;
  assert(/otpisano 612/.test(T('stan', -6).msg) && g.c === c1 && !g.kr.stan, 'staro izdanje ne vrijedi ništa');
  g.kr.stan = { n: 200, c: 5000, g: 1 }; assert(T('stan', 1, 100, '2026-12-27').ok && g.kr.stan.n === 1 && g.kr.stan.c === 102, 'kupnja novog izdanja briše staro');
  console.log('stancija: kripto ok');
}
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  const port = server.address().port;
  F.setWeather('oblak'); // bez ovoga slučajna bura uspori prvo polje pa berba ponekad ne prođe
  const a = client(port, 'fa_' + uniq), b = client(port, 'fb_' + uniq);
  await a.open; await b.open;
  // otvori imanje
  a.send({ type: 'farmaOpen' });
  let s = await a.until(m => m.type === 'farma');
  assert.strictEqual(s.f.c, F.START.c + F.DAILY(1)); assert(/Dnevni bonus/.test(s.msg), 'dnevni bonus'); assert(!('help' in s.f), 'pomoćna polja se ne šalju');
  assert.strictEqual(s.f.ord.length, F.ORDERS);
  // berba prvog polja
  a.send({ type: 'farmaAct', a: { type: 'harvest', i: [0] } });
  s = await a.until(m => m.type === 'farma' && m.got);
  assert.strictEqual(s.f.inv.psenica, 2);
  // preglednik ne može lažirati vrijeme: sadnja pa odmah berba ne prolazi
  a.send({ type: 'farmaAct', a: { type: 'plant', i: [0, 2, 3, 4, 5], c: 'mrkva' } });
  s = await a.until(m => m.type === 'farma' && m.f.plots[5].c);
  a.send({ type: 'farmaAct', a: { type: 'harvest', i: [0, 2], t: 9e15 } });
  s = await a.until(m => m.type === 'farma' && m.err);
  assert(/zrelo/.test(s.err));
  // karta: kuća se premješta, preko polja ne može
  assert.deepStrictEqual(s.f.pos.h, [1, 1]);
  a.send({ type: 'farmaAct', a: { type: 'move', what: 'h', i: 0, x: 4, y: 1 } });
  assert(/mjesta/.test((await a.until(m => m.type === 'farma' && m.err)).err));
  a.send({ type: 'farmaAct', a: { type: 'move', what: 'h', i: 0, x: 6, y: 6 } });
  s = await a.until(m => m.type === 'farma' && m.f.pos.h[0] === 6);
  // nepoznato / krivo
  a.send({ type: 'farmaAct', a: { type: 'sell', it: 'zlato', n: 5 } });
  assert((await a.until(m => m.type === 'farma' && m.err)).err);
  a.send({ type: 'farmaVisit', id: 999999 });
  assert(/prijatelja/.test((await a.until(m => m.type === 'farmaErr')).msg), 'tuđe imanje samo za prijatelje');
  // prijateljstvo
  a.send({ type: 'friendAdd', uname: 'fb_' + uniq });
  const inB = await b.until(m => m.type === 'account' && m.friends.some(f => f.status === 'in'));
  const idA = inB.friends[0].id;
  b.send({ type: 'friendAccept', id: idA });
  await a.until(m => m.type === 'account' && m.friends.some(f => f.status === 'ok'));
  const idB = a.friends[0].id;
  // B posjeti A i zalije
  b.send({ type: 'farmaVisit', id: idA });
  const v = await b.until(m => m.type === 'farmaVisit');
  assert.strictEqual(v.left, F.HELP_DAY); assert(!('inv' in v.f), 'susjed ne vidi spremište');
  b.send({ type: 'farmaWater', id: idA, i: [2, 3] });
  const note = a.until(m => m.type === 'farma' && m.note);
  const vw = await b.until(m => m.type === 'farmaVisit' && m.msg);
  assert.strictEqual(vw.left, F.HELP_DAY - 2);
  assert(/zalio/.test((await note).note));
  // dar
  b.send({ type: 'farmaGift', id: idA });
  await b.until(m => m.type === 'farmaFriends' && m.msg);
  await a.until(m => m.type === 'farma' && /dar/.test(m.note || ''));
  b.send({ type: 'farmaGift', id: idA });
  assert(/već/.test((await b.until(m => m.type === 'farmaErr')).msg));
  // mrkva sazrije (5 min = 0,5 s; zalivena brže)
  await sleep(700);
  a.send({ type: 'farmaAct', a: { type: 'harvest', i: [0, 2, 3, 4, 5] } });
  s = await a.until(m => m.type === 'farma' && m.got);
  assert.strictEqual(s.got.mrkva, 10);
  // razina 2 → dukati
  const duk0 = a.acc.duk;
  for (let k = 0; k < 6 && s.f.lv < 2; k++) {
    a.send({ type: 'farmaAct', a: { type: 'plant', i: [0, 1, 2, 3, 4, 5], c: 'mrkva' } });
    await a.until(m => m.type === 'farma');
    await sleep(600);
    a.send({ type: 'farmaAct', a: { type: 'harvest', i: [0, 1, 2, 3, 4, 5] } });
    s = await a.until(m => m.type === 'farma' && (m.got || m.err));
    a.send({ type: 'farmaAct', a: { type: 'sell', it: 'mrkva', n: s.f.inv.mrkva || 1 } });
    s = await a.until(m => m.type === 'farma');
  }
  assert(s.f.lv >= 2, 'razina 2');
  a.send({ type: 'account' });
  await a.until(m => m.type === 'account');
  assert.strictEqual(a.acc.duk, duk0 + F.LEVEL_DUK, 'dukati za razinu');
  assert(a.acc.fm && a.acc.fm.lv >= 2, 'sažetak u računu');
  // ljestvica
  b.send({ type: 'farmaTop' });
  const top = await b.until(m => m.type === 'farmaTop');
  assert(top.top.some(x => x.lv >= 2));
  // prijatelji
  b.send({ type: 'farmaFriends' });
  const fl = await b.until(m => m.type === 'farmaFriends');
  assert.strictEqual(fl.list[0].id, idA); assert.strictEqual(fl.list[0].gift, false);
  // kuća: bez razine ne ide
  a.send({ type: 'account' }); const accA = await a.until(m => m.type === 'account');
  a.send({ type: 'farmaAct', a: { type: 'house' } });
  const hs = await a.until(m => m.type === 'farma' && (m.err || m.msg));
  assert(hs.err, 'kuća s konobom traži razinu 4 (ili dukate)');
  // nepodopština: početnik (razina < 5) ne može
  a.send({ type: 'farmaRaid', id: idB, k: 'vrane' });
  const rd = await a.until(m => m.type === 'farmaVisit' && m.err);
  assert(/razini|početnik/.test(rd.err), rd.err);
  void accA;
  // v2.52: na priredbu samo prijateljima i samo dok traje
  a.send({ type: 'farmaArena', id: 999999 });
  assert(/prijatelj/.test((await a.until(m => m.type === 'farmaErr')).msg));
  a.send({ type: 'farmaArena', id: idB });
  assert(/nema priredbe/.test((await a.until(m => m.type === 'farmaVisit' && m.err)).err));
  // razmjena (v2.28): ispod razine 12 ne ide, a nije-prijatelju nikako
  a.send({ type: 'farmaTrade', id: idB, give: { psenica: 1 }, want: { mrkva: 1 } });
  assert(/razini 12/.test((await a.until(m => m.type === 'farma' && m.err)).err), 'razmjena od razine 12');
  a.send({ type: 'farmaTrade', id: 999999, give: { psenica: 1 }, want: { mrkva: 1 } });
  assert(/prijatelj/.test((await a.until(m => m.type === 'farmaErr')).msg));
  // vrijeme igranja u Stanciji (v2.25.3): broji se dok je imanje otvoreno, ide u ukupno "odigrano"
  a.send({ type: 'solo', k: 'farma' }); await new Promise(r => setTimeout(r, 1300)); a.send({ type: 'solo', k: null });
  await new Promise(r => setTimeout(r, 100));
  a.send({ type: 'account' }); await a.until(m => m.type === 'account');
  assert(a.acc.stats.solo && a.acc.stats.solo.farma && a.acc.stats.solo.farma.t >= 1000, 'vrijeme u Stanciji');
  console.log('stancija na serveru: imanje, vrijeme, susjedi, darovi, razine i ljestvica ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
