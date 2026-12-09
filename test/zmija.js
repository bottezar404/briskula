// Zmija: kretanje, skretanje, rast, smokva, kamenje, sudari, zapis poteza i ponovno odigravanje,
// te spremanje rekorda, ljestvica i dukati preko servera (server sam ponovno odigra igru).
// Pokreni: node test/zmija.js
'use strict';
process.env.PORT = 0; process.env.BRK_SCORE_SCALE = '100000'; process.env.BRK_DATA_FILE = ':memory:'; delete process.env.DATABASE_URL;
const assert = require('assert');
const WebSocket = require('ws');
const ZM = require('../public/zmija.js');
const tick = () => new Promise(r => setTimeout(r, 5));

{ // čeka prvi smjer; unatrag (u rep) ne može krenuti
  const g = ZM.newGame(1);
  for (let i = 0; i < 50; i++) ZM.step(g);
  assert(!g.started && g.moves === 0, 'čeka prvi smjer');
  assert(!ZM.turn(g, 2), 'ne može dolje u rep');
  assert(ZM.turn(g, 0) && g.started);
  const h = g.body[0]; ZM.step(g);
  assert.deepStrictEqual([g.body[0].x, g.body[0].y], [h.x, h.y - 1], 'ide gore');
  assert(!ZM.turn(g, 2), 'nema okretanja na licu mjesta');
  assert(ZM.turn(g, 1) && !ZM.turn(g, 1), 'isti smjer dvaput ne ide u red');
  ZM.step(g);
  assert.strictEqual(g.dir, 1);
}
{ // zid: ravno gore dok ne udari
  const g = ZM.newGame(2); ZM.turn(g, 0);
  while (!g.over) ZM.step(g);
  assert.strictEqual(g.why, 'zid');
}
{ // grozd: zmija naraste, bod; smokva i kamen se pojave; vlastiti rep = kraj
  const g = ZM.newGame(3); ZM.turn(g, 0);
  // varamo: stavi grozd ispred glave
  const eat = () => { const h = g.body[0]; g.food = { x: h.x + [0, 1, 0, -1][g.dir], y: h.y + [-1, 0, 1, 0][g.dir] }; const len = g.body.length; ZM.step(g); ZM.step(g); return g.body.length - len; };
  assert.strictEqual(eat(), 1, 'naraste za jedan');
  assert.strictEqual(g.eaten, 1);
  assert(ZM.sps(10) > ZM.sps(0) && ZM.sps(1000) === ZM.SPS_MAX, 'brzina raste do granice');
}
{ // jednostavan bot: igra dugo, rezultat iz zapisa poteza je isti kad se ponovno odigra
  const bot = g => {
    // pohlepno prema grozdu, izbjegava sudar u sljedećem koraku
    const h = g.body[0], cand = [0, 1, 2, 3].filter(d => d !== (g.dir + 2) % 4);
    const safe = d => { const x = h.x + [0, 1, 0, -1][d], y = h.y + [-1, 0, 1, 0][d]; if (x < 0 || y < 0 || x >= ZM.COLS || y >= ZM.ROWS) return false; const o = g.occ[y * ZM.COLS + x]; const t = g.body[g.body.length - 1]; return !o || (o === 1 && g.grow === 0 && t.x === x && t.y === y); };
    const tgt = g.fig || g.food;
    const dist = d => Math.abs(h.x + [0, 1, 0, -1][d] - tgt.x) + Math.abs(h.y + [-1, 0, 1, 0][d] - tgt.y);
    const ok = cand.filter(safe).sort((a, b) => dist(a) - dist(b));
    return ok.length ? ok[0] : g.dir;
  };
  let best = 0;
  for (let s = 1; s <= 5; s++) {
    const g = ZM.newGame(s * 7919), log = [];
    ZM.turn(g, 1); log.push([0, 1]);
    while (!g.over && g.moves < 20000) {
      const d = bot(g);
      if (d !== g.dir && ZM.turn(g, d)) log.push([g.moves, d]);
      ZM.step(g);
    }
    assert(g.over, 'igra završi');
    const enc = ZM.encode(log);
    assert.deepStrictEqual(ZM.decode(enc), log, 'zapis se dekodira');
    const r = ZM.replay(s * 7919, enc);
    assert(r, 'ponovno odigrano');
    assert.deepStrictEqual([r.eaten, r.figN, r.moves, r.why, Math.round(r.ms)], [g.eaten, g.figN, g.moves, g.why, Math.round(g.ms)], 'ista igra');
    assert.strictEqual(ZM.score(g), g.eaten + g.figN * ZM.FIG_PTS);
    assert(g.stones.length <= Math.floor(g.eaten / ZM.STONE_EVERY) && (g.eaten < 16 || g.stones.length > 0), 'kamenje niče s grozdovima');
    best = Math.max(best, g.eaten);
  }
  assert(best >= 20, 'bot pojede barem 20 grozdova: ' + best);
  // loš zapis
  assert.strictEqual(ZM.decode('5X'), null); assert.strictEqual(ZM.decode('abc'), null);
  assert.strictEqual(ZM.replay(1, ''), null, 'igra koja nije krenula');
  { const r = ZM.replay(1, '0R'); assert(r && r.over && r.why === 'zid', 'krene desno i udari u zid: vrijedi'); }
  console.log('pravila i zapis poteza ok (bot: najviše', best, 'grozdova)');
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
// odigraj igru botom za zadano sjeme (vraća zapis i rezultat)
function botGame(seed, maxEat) {
  const g = ZM.newGame(seed), log = [[0, 1]]; ZM.turn(g, 1);
  while (!g.over) {
    const h = g.body[0], tgt = g.eaten >= maxEat ? { x: -5, y: h.y } : (g.fig || g.food);
    const cand = [0, 1, 2, 3].filter(d => d !== (g.dir + 2) % 4);
    const safe = d => { const x = h.x + [0, 1, 0, -1][d], y = h.y + [-1, 0, 1, 0][d]; if (g.eaten >= maxEat) return true; if (x < 0 || y < 0 || x >= ZM.COLS || y >= ZM.ROWS) return false; return !g.occ[y * ZM.COLS + x]; };
    const dist = d => Math.abs(h.x + [0, 1, 0, -1][d] - tgt.x) + Math.abs(h.y + [-1, 0, 1, 0][d] - tgt.y);
    const ok = cand.filter(safe).sort((a, b) => dist(a) - dist(b));
    const d = ok.length ? ok[0] : g.dir;
    if (d !== g.dir && ZM.turn(g, d)) log.push([g.moves, d]);
    ZM.step(g);
  }
  return { g, log: ZM.encode(log) };
}
const uniq = 'z' + Date.now().toString(36).slice(-6);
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
  assert.deepStrictEqual([acA.user.zmija.best, acA.user.zmija.n], [0, 0]);
  const ua = ACC.byUname('ana_' + uniq), ub = ACC.byUname('bruno_' + uniq);
  const duk0 = ua.duk;

  const A = botGame(4242, 25);
  assert(A.g.eaten >= 20, 'bot A pojeo ' + A.g.eaten);
  a.send({ type: 'zmijaStart', seed: 4242 }); await tick(); a.send({ type: 'zmijaEnd', log: A.log, moves: A.g.moves });
  const s1 = await a.until(m => m.type === 'zmijaSaved', 'spremljeno');
  assert(s1.rec && s1.best === ZM.score(A.g) && s1.score === ZM.score(A.g));
  const ac = await a.until(m => m.type === 'account' && m.user && m.user.zmija.n === 1, 'račun nakon igre');
  assert.strictEqual(ac.user.zmija.food, A.g.eaten); assert.strictEqual(ac.user.zmija.most, A.g.eaten);
  assert.strictEqual(ua.duk - duk0, Math.min(Shop.EARN.zmijaMax, Math.floor(A.g.eaten / Shop.EARN.zmijaPer)), 'dukati po grozdovima');

  // nemoguće: zapis za drugo sjeme, smeće, bez početka, lažni broj koraka
  const B = botGame(777, 12);
  b.send({ type: 'zmijaStart', seed: 778 }); await tick(); b.send({ type: 'zmijaEnd', log: B.log, moves: B.g.moves }); // drugo sjeme: ili se ne poklopi ili je druga (poštena) igra
  await new Promise(r => setTimeout(r, 100));
  const nAfterWrong = ub.zmija ? ub.zmija.n : 0;
  if (nAfterWrong) assert.notStrictEqual(ub.zmija.best, ZM.score(B.g) + 1000); // nikako izmišljeni rezultat
  await new Promise(r => setTimeout(r, 2100));
  b.send({ type: 'zmijaStart', seed: 777 }); await tick(); b.send({ type: 'zmijaEnd', log: 'xx', moves: 3 });
  b.send({ type: 'zmijaEnd', log: B.log, moves: B.g.moves }); // početak je već potrošen
  b.send({ type: 'zmijaStart', seed: 777 }); await tick(); b.send({ type: 'zmijaEnd', log: B.log, moves: B.g.moves + 5 });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.zmija ? ub.zmija.n : 0, nAfterWrong, 'loši zapisi se ne spremaju');
  // pošten zapis
  b.send({ type: 'zmijaStart', seed: 777 }); await tick(); b.send({ type: 'zmijaEnd', log: B.log, moves: B.g.moves });
  await b.until(m => m.type === 'zmijaSaved' && m.score === ZM.score(B.g), 'B spremljeno');
  assert.strictEqual(ub.zmija.n, nAfterWrong + 1);
  // prebrzo ponovno slanje se ignorira
  b.send({ type: 'zmijaStart', seed: 777 }); await tick(); b.send({ type: 'zmijaEnd', log: B.log, moves: B.g.moves });
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(ub.zmija.n, nAfterWrong + 1, 'razmak između igara');

  // lošiji rezultat ne mijenja rekord
  const bestA = ua.zmija.best;
  ACC.addZmija(ua, 1, 1, 0, 4, 5000);
  assert.strictEqual(ua.zmija.best, bestA); assert.strictEqual(ua.zmija.n, 2);

  // ljestvica
  a.send({ type: 'zmijaTop' });
  const t = await a.until(m => m.type === 'zmijaTop', 'ljestvica');
  assert(t.top[0].pts >= t.top[t.top.length - 1].pts, 'poredano');
  assert(t.top.some(x => x.me && x.pts === bestA && x.food === A.g.eaten));
  // gost: nema ljestvice ni spremanja
  guest.send({ type: 'zmijaTop' });
  await guest.until(m => m.type === 'needLogin', 'gost bez ljestvice');
  guest.send({ type: 'zmijaStart', seed: 4242 }); await tick(); guest.send({ type: 'zmijaEnd', log: A.log, moves: A.g.moves });
  await new Promise(r => setTimeout(r, 100));
  assert(!guest.msgs.some(m => m.type === 'zmijaTop' || m.type === 'zmijaSaved'));
  console.log('server: ponovno odigravanje, rekord, ljestvica i dukati ok');
  for (const c of [a, b, guest]) c.ws.close();
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
