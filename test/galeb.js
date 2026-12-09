// Galeb: fizika leta (zamah, gravitacija, more), prepreke (jarboli i teret), bodovi i ribe,
// te spremanje rekorda, ljestvica i dukati preko servera.
// Pokreni: node test/galeb.js
'use strict';
const tick = () => new Promise(r => setTimeout(r, 5)); // s BRK_SCORE_SCALE=100000 to je kao 500 s igre
process.env.PORT = 0; process.env.BRK_SCORE_SCALE = '100000'; process.env.BRK_DATA_FILE = ':memory:'; delete process.env.DATABASE_URL;
const assert = require('assert');
const WebSocket = require('ws');
const GB = require('../public/galeb.js');

{ // prije prvog dodira lebdi i ništa se ne miče; more na kraju
  const g = GB.newGame(1);
  for (let i = 0; i < 200; i++) GB.step(g, false);
  assert(!g.started && !g.over && g.masts.length === 0 && g.t === 0, 'čeka prvi dodir');
  GB.step(g, true);
  assert(g.started && g.vy < 0, 'zamah ga digne');
  while (!g.over) GB.step(g, false);
  assert(g.y >= GB.SEA - GB.BR, 'bez zamaha padne u more');
  assert.strictEqual(g.passed, 0);
}
{ // ne izlazi iznad vrha ekrana
  const g = GB.newGame(2);
  for (let i = 0; i < 60; i++) GB.step(g, true);
  assert(g.y >= GB.BR, 'ostaje na ekranu');
}
{ // isto sjeme = iste prepreke; procjep je u granicama i nikad uži od najmanjeg
  const a = GB.newGame(77), b = GB.newGame(77);
  const bot = g => { const m = g.masts.find(m => m.x + GB.YARD_W / 2 > GB.BX - GB.BR); return g.y > (m ? m.gy + 25 : GB.H * 0.45) && g.vy > -1; };
  for (let i = 0; i < 3000; i++) { GB.step(a, i === 0 || bot(a)); GB.step(b, i === 0 || bot(b)); }
  assert.deepStrictEqual(a.masts.map(m => [m.x, m.gy]), b.masts.map(m => [m.x, m.gy]));
  for (const m of a.masts) {
    assert(m.bot - m.top >= 150 - 1e-9, 'procjep barem 150');
    assert(m.top >= 70 && m.bot <= GB.SEA - 70, 'procjep na ekranu');
  }
}
{ // sudar s jarbolom: galeb pada, pa kraj
  const g = GB.newGame(5);
  GB.step(g, true);
  const m = g.masts[0];
  m.x = GB.BX; g.y = m.bot + 30; // u jarbolu
  GB.step(g, false);
  assert(g.dying, 'udario u jarbol');
  const p = g.passed;
  while (!g.over) GB.step(g, false);
  assert.strictEqual(g.passed, p, 'nakon udarca nema više bodova');
}
{ // jednostavan bot preleti puno jarbola i ulovi koju ribu; bodovi = jarboli + 2 po ribi
  let best = 0;
  for (let s = 1; s <= 6; s++) {
    const g = GB.newGame(s); GB.step(g, true);
    const bot = g => { const m = g.masts.find(m => m.x + GB.YARD_W / 2 > GB.BX - GB.BR); return g.y > (m ? m.gy + 25 : GB.H * 0.45) && g.vy > -1; };
    for (let i = 0; i < 60 * 120 && !g.over; i++) GB.step(g, bot(g));
    assert.strictEqual(GB.score(g), g.passed + g.fishN * GB.FISH_PTS);
    // isto pravilo kao na serveru: najviše jedan jarbol u ~0,9 s
    assert(g.passed <= 2 + g.t * 1000 / 60 / 900, 'serverska granica vrijedi');
    assert(g.fishN <= g.passed + 1);
    best = Math.max(best, g.passed);
  }
  assert(best >= 60, 'bot preleti barem 60 jarbola: ' + best);
  console.log('fizika i prepreke ok (bot: najviše', best, 'jarbola)');
}

// ---------- server ----------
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
const uniq = 'g' + Date.now().toString(36).slice(-6);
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
  assert.deepStrictEqual([acA.user.galeb.best, acA.user.galeb.n], [0, 0]);
  const ua = ACC.byUname('ana_' + uniq), ub = ACC.byUname('bruno_' + uniq);
  const duk0 = ua.duk;

  a.send({ type: 'galebStart' }); await tick(); a.send({ type: 'galebEnd', score: 54, masts: 40, fish: 7, ms: 60000 });
  const s1 = await a.until(m => m.type === 'galebSaved', 'spremljeno');
  assert(s1.rec && s1.best === 54);
  const ac = await a.until(m => m.type === 'account' && m.user && m.user.galeb.n === 1, 'račun nakon igre');
  assert.strictEqual(ac.user.galeb.masts, 40); assert.strictEqual(ac.user.galeb.fish, 7);
  assert.strictEqual(ua.duk - duk0, Math.min(Shop.EARN.galebMax, Math.floor(40 / Shop.EARN.galebPer)), 'dukati po jarbolima');

  // nemogući rezultati se ne spremaju
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 99, masts: 50, fish: 2, ms: 60000 });   // bodovi se ne slažu
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 300, masts: 300, fish: 0, ms: 20000 }); // prebrzo
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 50, masts: 10, fish: 20, ms: 30000 });  // previše riba
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 'x', masts: 1, fish: 0, ms: 9000 });
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 24, masts: 20, fish: 2, ms: 30000 });
  await b.until(m => m.type === 'galebSaved', 'B spremljeno');
  assert.strictEqual(ub.galeb.n, 1, 'samo ispravan rezultat'); assert.strictEqual(ub.galeb.best, 24);
  // prebrzo ponovno slanje se ignorira
  b.send({ type: 'galebStart' }); await tick(); b.send({ type: 'galebEnd', score: 30, masts: 30, fish: 0, ms: 40000 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.galeb.n, 1, 'razmak između igara');

  // bez početka igre (galebStart) ili s izmišljeno dugom igrom (server je izmjerio puno kraće) se ne sprema
  await new Promise(r => setTimeout(r, 2100));
  b.send({ type: 'galebEnd', score: 30, masts: 30, fish: 0, ms: 40000 });
  b.send({ type: 'galebStart' }); b.send({ type: 'galebEnd', score: 3000, masts: 3000, fish: 0, ms: 3600000 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.galeb.n, 1, 'bez početka i lažno trajanje'); assert.strictEqual(ub.galeb.best, 24);

  // lošiji rezultat ne mijenja rekord
  ACC.addGaleb(ua, 5, 5, 0, 5000);
  assert.strictEqual(ua.galeb.best, 54); assert.strictEqual(ua.galeb.n, 2);

  // ljestvica: A ispred B
  a.send({ type: 'galebTop' });
  const t = await a.until(m => m.type === 'galebTop', 'ljestvica');
  assert(t.top[0].pts >= t.top[t.top.length - 1].pts, 'poredano');
  assert(t.top.some(x => x.me && x.pts === 54 && x.masts === 40));
  const ia = t.top.findIndex(x => x.pts === 54), ib = t.top.findIndex(x => x.pts === 24);
  assert(ia >= 0 && ib > ia);
  // gost: nema ljestvice ni spremanja
  guest.send({ type: 'galebTop' });
  await guest.until(m => m.type === 'needLogin', 'gost bez ljestvice');
  guest.send({ type: 'galebStart' }); await tick(); guest.send({ type: 'galebEnd', score: 10, masts: 10, fish: 0, ms: 20000 });
  await new Promise(r => setTimeout(r, 100));
  assert(!guest.msgs.some(m => m.type === 'galebTop' || m.type === 'galebSaved'));
  console.log('server: rekord, ljestvica i dukati ok');
  for (const c of [a, b, guest]) c.ws.close();
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
