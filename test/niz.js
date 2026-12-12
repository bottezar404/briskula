// Četiri u nizu: pravila (pad žetona, pobjeda u svim smjerovima, puna ploča), botovi,
// i online partija preko servera (izmjena boja, predaja izlaskom, gledatelj, statistika).
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01'; process.env.BRK_TURN_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const Z = require('../public/niz.js');
const ZB = require('../public/niz-bot.js');

const playAll = (g, cols) => { for (const c of cols) assert(Z.play(g, g.turn, String(c)), 'potez ' + c); };
{ // osnovno: tko počinje, pad žetona, pun stupac
  assert.strictEqual(Z.LINES.length, 69);
  const g = Z.newGame(2, { dealer: 1 });
  assert.strictEqual(g.turn, 1); assert.strictEqual(g.players[1].color, 0, 'tko počinje je crveni');
  assert(!Z.play(g, 0, '3'), 'nije na potezu');
  assert(!Z.play(g, 1, '7') && !Z.play(g, 1, 'x'), 'neispravan stupac');
  playAll(g, [3, 3, 3, 3, 3, 3]);
  assert.strictEqual(g.board[Z.idx(0, 3)], 1); assert.strictEqual(g.board[Z.idx(5, 3)], 0);
  assert(!Z.legal(g, g.turn).includes('3'), 'pun stupac');
  assert(!Z.play(g, g.turn, '3'));
  assert.strictEqual(g.phase, 'play');
}
{ // pobjeda vodoravno, okomito i u obje dijagonale
  let g = Z.newGame(2, { dealer: 0 });
  playAll(g, [0, 0, 1, 1, 2, 2, 3]);
  assert.strictEqual(g.phase, 'over'); assert.deepStrictEqual(g.result.winners, [0]); assert.strictEqual(g.result.reason, 'niz');
  assert.deepStrictEqual(g.result.line, [0, 1, 2, 3]);
  g = Z.newGame(2, { dealer: 0 });
  playAll(g, [6, 5, 6, 5, 6, 5, 6]);
  assert.deepStrictEqual(g.result.winners, [0]); assert.strictEqual(g.result.line.length, 4);
  g = Z.newGame(2, { dealer: 0 }); // dijagonala /
  playAll(g, [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
  assert.deepStrictEqual(g.result.winners, [0]); assert.deepStrictEqual(g.result.line, [Z.idx(0, 0), Z.idx(1, 1), Z.idx(2, 2), Z.idx(3, 3)].sort((a, b) => a - b));
  g = Z.newGame(2, { dealer: 1 }); // dijagonala \ (igrač 1 počinje)
  playAll(g, [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]);
  assert.deepStrictEqual(g.result.winners, [1]);
  g = Z.newGame(2, { dealer: 0 }); // pet u nizu: označe se svi
  playAll(g, [0, 0, 1, 1, 3, 3, 4, 4, 2]);
  assert.deepStrictEqual(g.result.line, [0, 1, 2, 3, 4]);
}
{ // puna ploča bez niza = neriješeno; predaja
  const g = Z.newGame(2, { dealer: 0 });
  // raspored bez ijednog niza od 4
  const fill = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6];
  for (const c of fill) { if (g.phase !== 'play') break; assert(Z.play(g, g.turn, String(c)), 'potez ' + c); }
  assert.strictEqual(g.phase, 'over'); assert(g.result.draw, 'neriješeno'); assert.strictEqual(g.result.reason, 'puno'); assert.strictEqual(g.n, 42);
  const h = Z.newGame(2, { dealer: 0 });
  assert(Z.play(h, 1, 'resign'));
  assert.deepStrictEqual(h.result.winners, [0]); assert.strictEqual(h.result.reason, 'predaja');
}
{ // botovi: uzmu pobjedu, blokiraju protivnika, igraju ispravno
  const g = Z.newGame(2, { dealer: 0 });
  playAll(g, [0, 6, 1, 6, 2]); // igrač 1 mora blokirati stupac 3
  for (const lv of ['normal', 'hard']) assert.strictEqual(ZB.choose(Z.viewFor(g, 1), lv), '3', 'blokira: ' + lv);
  const w = Z.newGame(2, { dealer: 0 });
  playAll(w, [0, 6, 1, 6, 2, 5]);
  for (const lv of ['easy', 'normal', 'hard']) assert.strictEqual(ZB.choose(Z.viewFor(w, 0), lv), '3', 'pobjeda: ' + lv);
  let hardWins = 0;
  for (const [a, b] of [['easy', 'easy'], ['normal', 'easy'], ['hard', 'normal'], ['hard', 'easy']]) {
    for (let i = 0; i < 2; i++) {
      const m = Z.newGame(2, { dealer: i });
      while (m.phase === 'play') { const mv = ZB.choose(Z.viewFor(m, m.turn), m.turn === 0 ? a : b); assert(Z.play(m, m.turn, mv), 'bot igra ispravno: ' + mv); }
      if (a === 'hard' && b === 'easy' && m.result.winners[0] === 0) hardWins++;
    }
  }
  assert(hardWins >= 1, 'teški bot pobjeđuje laganog');
  console.log('četiri u nizu: pravila i botovi ok');
}

// ---------- online ----------
const WebSocket = require('ws');
const server = require('../server/index.js');
function client(port, name, auto) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, room: null, waiters: [], auto, last: '', acc: null , uname: 't' + Math.random().toString(36).slice(2, 12) };
  ws.on('message', d => {
    const m = JSON.parse(d);
    if (m.type === 'account' && m.user) c.acc = m.user;
    if (m.type !== 'room') return;
    c.room = m; c.waiters = c.waiters.filter(w => !w(m));
    const g = m.game;
    if (g && c.auto && g.phase === 'play' && g.legal && g.legal.length) {
      const key = g.n + ':' + g.turn;
      if (key !== c.last) { c.last = key; c.send({ type: 'play', card: ZB.choose(g, 'easy') }); }
    }
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms || 20000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
  c.open = new Promise(r => {
    ws.on('open', () => { c.send({ type: 'hello', name }); c.send({ type: 'register', agree: true, uname: c.uname, pass: 'tajna123' }); });
    ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'account' && m.user) r(); });
  });
  return c;
}
// privatnu partiju smiju gledati samo prijatelji igrača
function friends(x, y) { const A = server.accounts, u = A.byUname(x.uname), v = A.byUname(y.uname); A.befriend(u, v.uname); A.accept(v, u.id); }
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  const port = server.address().port;
  const a = client(port, 'Ana', true), b = client(port, 'Bruno', true), w = client(port, 'Gledatelj', false);
  await a.open; await b.open; await w.open;
  friends(w, a);
  a.send({ type: 'create', mode: 4, kind: 'niz', turnTime: 0 });
  const lobby = await a.until(m => m.code);
  assert.strictEqual(lobby.kind, 'niz'); assert.strictEqual(lobby.mode, 2, 'četiri u nizu je uvijek u dvoje');
  b.send({ type: 'join', code: lobby.code });
  await a.until(m => m.seats.every(Boolean));
  a.send({ type: 'start' });
  const st = await a.until(m => m.game && m.game.phase === 'play');
  w.send({ type: 'watch', code: lobby.code });
  const wv = await w.until(m => m.game && m.spec);
  assert.strictEqual(wv.game.you, -1); assert.strictEqual(wv.game.legal, null);
  const end = await a.until(m => m.game && m.game.phase === 'over', 30000);
  assert(['niz', 'puno'].includes(end.game.result.reason), end.game.result.reason);
  console.log('četiri u nizu online ok:', end.game.result.reason, 'nakon', end.game.n, 'žetona');
  // statistika na računu
  await new Promise(r => setTimeout(r, 200));
  const ns = a.acc && a.acc.stats && a.acc.stats.online && a.acc.stats.online.niz;
  assert(ns && ns.p === 1, 'partija je upisana u statistiku');
  // nova partija: počinje drugi igrač (druga boja); izlazak = predaja
  a.auto = false; b.auto = false;
  const first1 = st.game.first;
  a.send({ type: 'start' });
  const g2 = await a.until(m => m.game && m.game.phase === 'play' && m.game.n === 0);
  assert.notStrictEqual(g2.game.first, first1, 'izmjenjuje se tko počinje');
  b.send({ type: 'leave' });
  const res = await a.until(m => m.game && m.game.phase === 'over');
  assert.deepStrictEqual(res.game.result.winners, [0]); assert.strictEqual(res.game.result.reason, 'predaja');
  console.log('četiri u nizu: izmjena boja i predaja izlaskom ok');

  // protiv bota: bot odigra potez; vrijeme za potez s botom ne vrijedi
  const e = client(port, 'Eva', false);
  await e.open;
  e.send({ type: 'create', mode: 2, kind: 'niz' });
  await e.until(m => m.code);
  e.send({ type: 'start', fillBots: true });
  await e.until(m => m.game && m.game.phase === 'play');
  const myTurn = m => m.game && m.game.turn === 0 && m.game.phase === 'play';
  const after = myTurn(e.room) ? e.room : await e.until(myTurn);
  e.send({ type: 'play', card: after.game.legal[0] });
  await e.until(m => m.game && m.game.n >= (after.game.n + 2));
  console.log('četiri u nizu protiv bota ok');

  // vrijeme za potez: tko ne odigra, gubi
  const f = client(port, 'Fran', false), h = client(port, 'Hana', false);
  await f.open; await h.open;
  f.send({ type: 'create', mode: 2, kind: 'niz', turnTime: 15 });
  const l3 = await f.until(m => m.code);
  h.send({ type: 'join', code: l3.code });
  await f.until(m => m.seats.every(Boolean));
  f.send({ type: 'start' });
  const g4 = await f.until(m => m.game && m.game.phase === 'play');
  const ff = await f.until(m => m.game && m.game.phase === 'over', 10000);
  assert.strictEqual(ff.game.result.forfeit, g4.game.turn); assert.deepStrictEqual(ff.game.result.winners, [1 - g4.game.turn]);
  console.log('četiri u nizu: istek vremena ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
