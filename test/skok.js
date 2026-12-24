// Skakavac: fizika (skok, slijetanje, stabljike), kombo bodovi, dizanje ekrana i pad,
// te spremanje rekorda, ljestvica i dukati preko servera.
// Pokreni: node test/skok.js
'use strict';
const tick = () => new Promise(r => setTimeout(r, 5)); // s BRK_SCORE_SCALE=100000 to je kao 500 s igre
process.env.PORT = 0; process.env.BRK_SCORE_SCALE = '100000'; process.env.BRK_DATA_FILE = ':memory:'; delete process.env.DATABASE_URL;
const assert = require('assert');
const WebSocket = require('ws');
const SK = require('../public/skok.js');

const run = (g, inp, n) => { for (let i = 0; i < n && !g.over; i++) SK.step(g, typeof inp === 'function' ? inp(g) : inp); return g; };

{ // stoji na tlu, hoda, ne prolazi kroz stabljike
  const g = SK.newGame(1, 760);
  run(g, {}, 30);
  assert(g.ground && g.y === 0 && g.floor === 0, 'stoji na tlu');
  run(g, { r: true }, 200);
  assert(g.x <= SK.W - SK.WALL - SK.PW / 2 + 1e-9, 'ne izlazi desno');
  run(g, { l: true }, 200);
  assert(g.x >= SK.WALL + SK.PW / 2 - 1e-9, 'ne izlazi lijevo');
  assert(!g.over, 'prije 5. kata nema pada');
}
{ // platforme su iste za isto sjeme, katovi idu prema gore, svaki 50. je preko cijele širine
  const a = SK.newGame(77), b = SK.newGame(77);
  for (let i = 1; i < 120; i++) {
    const p = SK.plat(a, i), q = SK.plat(b, i);
    assert.deepStrictEqual([p.x0, p.x1, p.y], [q.x0, q.x1, q.y]);
    assert(p.x0 >= SK.WALL && p.x1 <= SK.W - SK.WALL && p.x1 - p.x0 >= 40, 'platforma u granicama ' + i);
    assert.strictEqual(p.y, -i * SK.FH);
  }
  const p = SK.plat(a, 50);
  assert(p.x0 === SK.WALL && p.x1 === SK.W - SK.WALL);
}
{ // skok iz mjesta: oko jednog kata; zalet: puno više
  const g = SK.newGame(3);
  SK.step(g, { j: true });
  let top = 0; while (!g.ground) { SK.step(g, {}); top = Math.min(top, g.y); }
  const low = -top;
  const h = SK.newGame(3);
  run(h, { r: true }, 120); // zalet do stabljike, odbije se
  h.vx = 10; SK.step(h, { j: true, r: true });
  let top2 = 0; for (let i = 0; i < 200 && h.vy < 0.01; i++) { SK.step(h, {}); top2 = Math.min(top2, h.y); }
  for (let i = 0; i < 40; i++) { SK.step(h, {}); top2 = Math.min(top2, h.y); }
  assert(low > SK.FH * 1.1 && low < SK.FH * 2, 'skok iz mjesta ~1,5 kat: ' + low);
  assert(-top2 > low * 2.5, 'zalet = viši skok');
}
{ // kombo: dva i više skokova preko ≥2 kata = katovi² bodova; prekida ga mali skok ili isteklo vrijeme
  const g = SK.newGame(5);
  const land = i => { const p = SK.plat(g, i); g.x = (p.x0 + p.x1) / 2; g.ground = false; g.y = p.y - 5; g.vy = 6; SK.step(g, {}); assert(g.ground && g.floor === i, 'sletio na ' + i); };
  land(3); land(6); land(9);
  assert.strictEqual(g.combo.jumps, 3); assert.strictEqual(g.combo.floors, 9);
  land(10); // samo jedan kat: kraj komba
  assert.strictEqual(g.bonus, 81, 'kombo 9 katova = 81 bod');
  assert.strictEqual(g.bestCombo, 9);
  assert.strictEqual(SK.score(g), 10 * 10 + 81);
  land(13); // jedan dobar skok nije kombo
  run(g, {}, SK.COMBO_T + 2);
  assert.strictEqual(g.bonus, 81, 'jedan skok ne nosi bonus');
  land(15); land(17);
  run(g, {}, SK.COMBO_T + 2);
  assert.strictEqual(g.bonus, 81 + 16, 'kombo istekne nakon 3 s');
}
{ // od 5. kata ekran se diže sam, sve brže; tko stoji, padne s ekrana
  const g = SK.newGame(9, 760);
  const p = SK.plat(g, 5); g.x = (p.x0 + p.x1) / 2; g.ground = false; g.y = p.y - 5; g.vy = 6; g.floor = 3;
  SK.step(g, {});
  assert(g.startT >= 0 && g.level === 1, 'kreće na 5. katu');
  const cam = g.cam; run(g, {}, 60);
  assert(g.cam < cam, 'ekran se diže');
  run(g, {}, 60 * 60);
  assert(g.over, 'tko stoji, padne');
  const h = SK.newGame(9); h.startT = 0; h.maxFloor = 5;
  for (let i = 0; i < SK.LEVEL_T * 3 + 2; i++) { h.y = h.cam + 100; h.ground = false; h.vy = -1; SK.step(h, {}); }
  assert.strictEqual(h.level, 4, 'svakih 30 s brže');
  assert(SK.speedOf(4) > SK.speedOf(1));
}
{ // prepreke i dodaci: deterministični, na pravim katovima
  const g = SK.newGame(1234);
  let crumble = 0, move = 0, star = 0, spring = 0;
  for (let i = 1; i < 400; i++) {
    const p = SK.plat(g, i);
    if (p.kind === 'crumble') { crumble++; assert(i >= 40); }
    if (p.kind === 'move') { move++; assert(i >= 60); }
    if (p.item && p.item.t === 'star') { star++; assert(i >= 6); }
    if (p.item && p.item.t === 'spring') { spring++; assert(i >= 15); }
    assert(!p.wasp, 'nema osa');
    if (i % 50 === 0) assert(p.kind === undefined && !p.item, 'veliki katovi su mirni');
  }
  assert(crumble > 20 && move > 10 && star > 30 && spring > 3, `ima svega: ${crumble} ${move} ${star} ${spring}`);
}
const findPlat = (g, f, from) => { for (let i = from || 1; i < 600; i++) { const p = SK.plat(g, i); if (f(p)) return p; } };
const putOn = (g, p, x) => { g.x = x == null ? (p.x0 + p.x1) / 2 : x; g.ground = false; g.y = p.y - 5; g.vy = 6; g.floor = p.i - 1; SK.step(g, {}); };
{ // grančica koja se lomi: nakon ~0,7 s nestane i skakavac padne
  const g = SK.newGame(1234);
  const p = findPlat(g, p => p.kind === 'crumble' && !p.item);
  putOn(g, p); assert(g.ground && g.floor === p.i);
  run(g, {}, 50);
  assert(p.gone && !g.ground, 'slomila se');
}
{ // pomična grančica nosi skakavca
  const g = SK.newGame(1234);
  const p = findPlat(g, p => p.kind === 'move' && !p.item);
  putOn(g, p); const x0 = p.x0, gx = g.x;
  run(g, {}, 20);
  assert(p.x0 !== x0, 'pomiče se');
  assert(Math.abs((g.x - gx) - (p.x0 - x0)) < 1.5, 'nosi skakavca');
}
{ // gljiva-opruga baci jako visoko; zvjezdica +25
  const g = SK.newGame(1234);
  const p = findPlat(g, p => p.item && p.item.t === 'spring' && p.kind !== 'crumble');
  putOn(g, p, SK.itemX(p));
  assert(!g.ground && g.vy < -25 && g.springs === 1, 'odskok');
  let top = g.y; while (g.vy < 0) { SK.step(g, {}); top = Math.min(top, g.y); }
  assert(p.y - top > SK.FH * 6, 'barem 6 katova');
  const h = SK.newGame(1234);
  const q = findPlat(h, p => p.item && p.item.t === 'star' && p.kind !== 'crumble');
  putOn(h, q, SK.itemX(q));
  run(h, {}, 2);
  assert(q.item.got && h.stars === 1 && h.bonus === 25, 'zvjezdica');
}
{ // upravljanje prstom: ax je jačina (pola = sporije ubrzanje)
  const a = SK.newGame(3), b = SK.newGame(3);
  run(a, { ax: 1 }, 5); run(b, { ax: 0.5 }, 5);
  assert(a.vx > 0 && Math.abs(a.vx - 2 * b.vx) < 1e-9 && a.face === 1);
  run(a, { ax: -1 }, 30); assert(a.vx < 0 && a.face === -1);
}
{ // jednostavan bot koji trči i skače stigne visoko i složi kombo
  const g = SK.newGame(42, 760); let d = 1;
  run(g, g => { if (g.x > SK.W - 60) d = -1; if (g.x < 60) d = 1; return { l: d < 0, r: d > 0, j: Math.abs(g.vx) > 8 }; }, 60 * 300);
  assert(g.maxFloor >= 30, 'bot stigne barem do 30. kata: ' + g.maxFloor);
  assert(g.stars > 0, 'pokupi koju zvjezdicu');
  assert(g.bestCombo >= 4 && g.bonus > 0, 'bot složi kombo');
  console.log('fizika i kombo ok (bot: kat', g.maxFloor, '· bodova', SK.score(g) + ')');
}

{ // v2.49 snimka igre: deterministički sinus, sažeto snimanje i ista igra kad se odigra ponovno
  for (let x = -20; x < 20; x += 0.37) assert(Math.abs(SK.dsin(x) - Math.sin(x)) < 1e-6, 'dsin ' + x);
  const bot = (seed, H) => {
    const g = SK.newGame(seed, H), R = SK.recorder(seed, H); let d = 1;
    while (!g.over && g.t < 60 * 600) {
      if (g.x > 430) d = -1; else if (g.x < 50) d = 1;
      const raw = g.t % 97 < 40 ? { ax: d * 0.83, j: true } : { r: d > 0, l: d < 0, j: g.t % 3 === 0 };
      if (g.t === 400) { SK.setView(g, 700); R.view(700); }
      const q = SK.qInp(raw); R.frame(q.c); SK.step(g, q.inp);
    }
    return { g, rep: R.out() };
  };
  for (const seed of [1, 42, 99999]) {
    const { g, rep } = bot(seed, 760), h = SK.simulate(rep, 1e6);
    assert(g.over && h && h.over && SK.score(h) === SK.score(g) && h.maxFloor === g.maxFloor && h.t === g.t, 'snimka daje isti rezultat ' + seed);
    assert(rep.d.length < g.t, 'snimka je sažeta');
  }
  const { rep } = bot(42, 760);
  assert.strictEqual(SK.simulate(Object.assign({}, rep, { v: 99 }), 1e6), null, 'stara verzija');
  assert.strictEqual(SK.simulate(Object.assign({}, rep, { d: rep.d.slice(0, 5) + '!' + rep.d.slice(5) }), 1e6), null, 'neispravan zapis');
  assert.strictEqual(SK.simulate(Object.assign({}, rep, { h: 5 }), 1e6), null, 'neispravna visina');
  assert.strictEqual(SK.simulate(rep, 100), null, 'preduga snimka');
  assert.strictEqual(SK.simulate(rep, 1e6).used, rep.d.length, 'prava snimka se odigra cijela');
  assert.strictEqual(SK.simulate(Object.assign({}, rep, { d: rep.d + 'smece'.repeat(9) }), 1e6).used, rep.d.length, 'višak iza kraja igre se prepozna');
  module.exports.botRep = bot;
  console.log('snimka igre ok');
}

// ---------- server: spremanje rekorda, ljestvica, dukati, provjera nemogućih rezultata ----------
const server = require('../server/index.js');
const Shop = require('../public/shop.js');
function client(port, name) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [] };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.pos = 0;
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(t), c.pos = c.msgs.length, res(m), true) : false);
  });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name, av: 'e3' }); r(); }));
  return c;
}
const uniq = 'k' + Date.now().toString(36).slice(-6);
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const ACC = server.accounts, port = server.address().port;
  const a = client(port, 'Ana'), b = client(port, 'Bruno'), guest = client(port, 'Gost');
  await a.open; await b.open; await guest.open;
  a.send({ type: 'register', agree: true, uname: 'ana_' + uniq, pass: 'tajna123' });
  b.send({ type: 'register', agree: true, uname: 'bruno_' + uniq, pass: 'tajna123' });
  const acA = await a.until(m => m.type === 'account' && m.user, 'račun A');
  await b.until(m => m.type === 'account' && m.user, 'račun B');
  assert.deepStrictEqual([acA.user.skok.best, acA.user.skok.n], [0, 0]);
  const ua = ACC.byUname('ana_' + uniq), ub = ACC.byUname('bruno_' + uniq);
  const duk0 = ua.duk;

  a.send({ type: 'skokStart' }); await tick(); a.send({ type: 'skokEnd', score: 1700, floor: 120, ms: 90000, combo: 30 });
  const s1 = await a.until(m => m.type === 'skokSaved', 'spremljeno');
  assert(!s1.rec && s1.norep && s1.best === 0, 'bez snimke nema rekorda');
  const ac = await a.until(m => m.type === 'account' && m.user && m.user.skok.n === 1, 'račun nakon igre');
  assert.strictEqual(ac.user.skok.floor, 0); assert(!ACC.skokTop(10, ua, 'a').me && !ACC.skokTop(10, ua, 'm').me, 'bez snimke nema na ljestvici');
  assert.strictEqual(ua.duk - duk0, Math.min(Shop.EARN.skokMax, Math.floor(120 / Shop.EARN.skokPer)), 'dukati po katovima');

  // nemogući rezultati se ne spremaju
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: 999999, floor: 50, ms: 60000, combo: 10 }); // previše bodova
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: 5000, floor: 500, ms: 20000, combo: 10 });  // prebrzo
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: 'x', floor: 10, ms: 9000 });
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: 400, floor: 30, ms: 40000, combo: 6 });
  await b.until(m => m.type === 'skokSaved', 'B spremljeno');
  assert.strictEqual(ub.skok.n, 1, 'samo ispravan rezultat'); assert.strictEqual(ub.skok.best, 0);
  // prebrzo ponovno slanje se ignorira
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: 600, floor: 40, ms: 40000, combo: 6 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.skok.n, 1, 'razmak između igara');

  // bez početka igre (skokStart) ili s izmišljeno dugom igrom (server je izmjerio puno kraće) se ne sprema
  await new Promise(r => setTimeout(r, 3100));
  b.send({ type: 'skokEnd', score: 600, floor: 40, ms: 40000, combo: 6 });
  b.send({ type: 'skokStart' }); b.send({ type: 'skokEnd', score: 40000 * 35, floor: 40000, ms: 3600000, combo: 0 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.skok.n, 1, 'bez početka i lažno trajanje'); assert.strictEqual(ub.skok.best, 0);

  // lošiji rezultat ne mijenja rekord
  const R0 = { v: SK.REPV, s: 1, h: 760, d: 'Q' };
  ACC.addSkok(ua, 1700, 120, 30, 90000, R0); ACC.addSkok(ub, 400, 30, 6, 40000, R0);
  ACC.addSkok(ua, 100, 10, 2, 5000, R0);
  assert.strictEqual(ua.skok.best, 1700); assert.strictEqual(ua.skok.n, 3);

  // ljestvica: A prva, B druga; gost vidi bez imena
  a.send({ type: 'skokTop' });
  const t = await a.until(m => m.type === 'skokTop', 'ljestvica');
  const mine = t.top.filter(x => x.pts === 1700 || x.pts === 400);
  assert(t.top[0].pts >= t.top[t.top.length - 1].pts, 'poredano');
  assert(mine.some(x => x.me && x.pts === 1700 && x.floor === 120));
  // bez prijave nema ni ljestvice (igra je samo za prijavljene)
  guest.send({ type: 'skokTop' });
  await guest.until(m => m.type === 'needLogin', 'gost bez ljestvice');
  assert(!guest.msgs.some(m => m.type === 'skokTop'));
  // gost ne može spremiti rezultat
  guest.send({ type: 'skokStart' }); await tick(); guest.send({ type: 'skokEnd', score: 100, floor: 10, ms: 9000 });
  await new Promise(r => setTimeout(r, 100));
  assert(!guest.msgs.some(m => m.type === 'skokSaved'));
  console.log('server: rekord, ljestvica i dukati ok');
  // v2.49: snimka igre (server je odigra i spremi samo ako daje isti rezultat) i mjesečna ljestvica
  await new Promise(r => setTimeout(r, 3100));
  const { g: bg, rep: brep } = module.exports.botRep(42, 760);
  const bms = Math.round(bg.t * 1000 / 60);
  b.send({ type: 'skokStart' }); await tick(); b.send({ type: 'skokEnd', score: SK.score(bg), floor: bg.maxFloor, ms: bms, combo: bg.bestCombo, rep: Object.assign({}, brep, { d: brep.d + 'x'.repeat(50000) }) }); // višak iza kraja se ne sprema
  const sb = await b.until(m => m.type === 'skokSaved', 'B snimka');
  assert(sb.rec && sb.best === SK.score(bg));
  assert(ACC.skokRep(ub.id, 'a') && ACC.skokRep(ub.id, 'm'), 'snimka spremljena uz oba rekorda');
  assert.strictEqual(ACC.skokRep(ub.id, 'a').d, brep.d, 'bez viška iza kraja igre');
  assert.strictEqual(ub.skok.m.k, ACC.monthKey(Date.now()));
  // lažni rezultat uz tuđu snimku: rezultat prođe staru provjeru, ali snimka se ne sprema
  await new Promise(r => setTimeout(r, 3100));
  a.send({ type: 'skokStart' }); await tick(); a.send({ type: 'skokEnd', score: SK.score(bg) + 50, floor: bg.maxFloor, ms: bms, combo: 1, rep: brep });
  const sf = await a.until(m => m.type === 'skokSaved', 'A bez snimke');
  assert(!sf.rec && sf.norep && ua.skok.best === 1700 && ua.skok.m.best === 1700 && ACC.skokRep(ua.id, 'a').pts === 1700, 'lažni rezultat ne mijenja rekord ni snimku');
  // stari rekord bez snimke koja se može pustiti ostaje na ljestvici
  ACC.skokRep(ua.id, 'a').v = 0;
  // ljestvica ovog mjeseca + ▶️
  ua.skok.mp = { k: ACC.prevMonth(ACC.monthKey(Date.now())), best: 99999, floor: 300, at: 1 };
  a.send({ type: 'skokTop' });
  const tm = await a.until(m => m.type === 'skokTop', 'mjesečna ljestvica');
  assert(tm.mtop.length >= 2 && tm.mtop[0].pts >= tm.mtop[1].pts, 'mjesečna poredana');
  const rb = tm.mtop.find(x => x.pts === SK.score(bg));
  assert(rb && rb.rep && tm.mtop.find(x => x.me).pts === 1700, 'oba na ljestvici');
  assert(tm.champ && tm.champ.pts === 99999 && tm.champ.me, 'pobjednik prošlog mjeseca');
  a.send({ type: 'skokRep', b: 'm', rank: rb.rank });
  const rp = await a.until(m => m.type === 'skokRep', 'snimka');
  a.send({ type: 'skokRep', b: 'm', rank: rb.rank });
  assert((await a.until(m => m.type === 'skokRep', 'prebrzo')).err === 'Polako, pričekaj sekundu.', 'snimka najviše jednom u sekundi');
  const hg = SK.simulate(rp.rep, 1e6);
  assert(hg && SK.score(hg) === SK.score(bg) && rp.pts === SK.score(bg), 'snimka s ljestvice daje isti rezultat');
  await new Promise(r => setTimeout(r, 1100));
  a.send({ type: 'skokRep', b: 'a', rank: tm.top.findIndex(x => x.me) + 1 });
  assert(/nije dostupna/.test((await a.until(m => m.type === 'skokRep', 'nema snimke')).err), 'bez snimke = poruka');
  // novi mjesec: mjesečni rekord kreće od nule, a stari ostaje kao rekord svih vremena
  ub.skok.m.k = '2020-01';
  ACC.addSkok(ub, 9999, 90, 0, 60000); assert(ub.skok.m.best === 0 && ub.skok.best === SK.score(bg), 'bez snimke nema ni mjesečnog rekorda');
  ACC.addSkok(ub, 10, 1, 0, 3000, R0);
  assert(ub.skok.m.best === 10 && ub.skok.best === SK.score(bg) && !ub.skok.mp, 'novi mjesec');
  assert(ACC.skokRep(ub.id, 'm').pts === 10 && ACC.skokRep(ub.id, 'a').pts === SK.score(bg), 'mjesečna snimka je nova, ona svih vremena ostaje');
  console.log('server: mjesečna ljestvica i snimke ok');
  // v2.49.3: veza se prekine usred igre (mobitel), rezultat stigne preko nove veze i ipak se spremi
  await new Promise(r => setTimeout(r, 3100));
  b.send({ type: 'skokStart' }); await tick();
  b.ws.close();
  const b2 = client(port, 'Bruno2'); await b2.open;
  b2.send({ type: 'login', uname: 'bruno_' + uniq, pass: 'tajna123' });
  await b2.until(m => m.type === 'account' && m.user, 'B ponovno prijavljen');
  const n0 = ub.skok.n;
  b2.send({ type: 'skokEnd', score: 300, floor: 25, ms: 30000, combo: 3 });
  await b2.until(m => m.type === 'skokSaved', 'spremljeno nakon ponovnog spajanja');
  assert.strictEqual(ub.skok.n, n0 + 1, 'igra se broji');
  b2.send({ type: 'skokEnd', score: 300, floor: 25, ms: 30000, combo: 3 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.skok.n, n0 + 1, 'jedan početak = jedan rezultat');
  b2.ws.close();
  console.log('server: rezultat nakon ponovnog spajanja ok');
  for (const c of [a, b, guest]) c.ws.close();
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
