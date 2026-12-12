// Križić-kružić: pravila (pobjeda u redu/stupcu/dijagonali, puna ploča, predaja), botovi
// (teški nikad ne gubi), i online partija preko servera (izmjena znakova, predaja izlaskom, gledatelj, statistika).
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01'; process.env.BRK_TURN_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const X = require('../public/xo.js');
const XB = require('../public/xo-bot.js');

const playAll = (g, cells) => { for (const c of cells) assert(X.play(g, g.turn, String(c)), 'potez ' + c); };
{ // osnovno: tko počinje, zauzeto polje, neispravan potez
  const g = X.newGame(2, { dealer: 1 });
  assert.strictEqual(g.turn, 1); assert.strictEqual(g.players[1].color, 0, 'tko počinje je križić');
  assert(!X.play(g, 0, '4'), 'nije na potezu');
  assert(!X.play(g, 1, '9') && !X.play(g, 1, 'x'), 'neispravno polje');
  playAll(g, [4]);
  assert(!X.play(g, 0, '4'), 'zauzeto polje');
  assert.deepStrictEqual(X.legal(g, 0), ['0', '1', '2', '3', '5', '6', '7', '8']);
  assert.strictEqual(X.legal(g, 1), null);
}
{ // pobjeda u redu, stupcu, dijagonali; dvostruka linija
  let g = X.newGame(2, { dealer: 0 });
  playAll(g, [0, 3, 1, 4, 2]);
  assert.strictEqual(g.phase, 'over'); assert.deepStrictEqual(g.result.winners, [0]); assert.strictEqual(g.result.reason, 'tri');
  assert.deepStrictEqual(g.result.line, [0, 1, 2]);
  assert(!X.play(g, 1, '5'), 'nakon kraja nema poteza');
  g = X.newGame(2, { dealer: 1 });
  playAll(g, [1, 0, 4, 2, 7]);
  assert.deepStrictEqual(g.result.winners, [1]); assert.deepStrictEqual(g.result.line, [1, 4, 7]);
  g = X.newGame(2, { dealer: 0 });
  playAll(g, [2, 0, 4, 1, 6]);
  assert.deepStrictEqual(g.result.line, [2, 4, 6]);
  g = X.newGame(2, { dealer: 0 }); // zadnji potez zatvara obje dijagonale odjednom
  playAll(g, [0, 1, 2, 3, 6, 5, 8, 7, 4]);
  assert.deepStrictEqual(g.result.winners, [0]); assert.deepStrictEqual(g.result.line, [0, 2, 4, 6, 8]);
}
{ // puna ploča bez linije = neriješeno; predaja
  const g = X.newGame(2, { dealer: 0 });
  playAll(g, [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.strictEqual(g.phase, 'over'); assert(g.result.draw, 'neriješeno'); assert.strictEqual(g.result.reason, 'puno'); assert.strictEqual(g.n, 9);
  const h = X.newGame(2, { dealer: 0 });
  assert(X.play(h, 1, 'resign'));
  assert.deepStrictEqual(h.result.winners, [0]); assert.strictEqual(h.result.reason, 'predaja');
}
{ // botovi: uzmu pobjedu, blokiraju, teški nikad ne gubi
  const w = X.newGame(2, { dealer: 0 });
  playAll(w, [0, 3, 1, 4]);
  for (const lv of ['easy', 'normal', 'hard']) assert.strictEqual(XB.choose(X.viewFor(w, 0), lv), '2', 'pobjeda: ' + lv);
  const b = X.newGame(2, { dealer: 0 });
  playAll(b, [0, 4, 1]);
  for (let i = 0; i < 10; i++) for (const lv of ['normal', 'hard']) assert.strictEqual(XB.choose(X.viewFor(b, 1), lv), '2', 'blokira: ' + lv);
  for (const [a, c] of [['hard', 'easy'], ['hard', 'normal'], ['hard', 'hard'], ['easy', 'hard'], ['normal', 'hard']]) {
    for (let i = 0; i < 30; i++) {
      const m = X.newGame(2, { dealer: i });
      while (m.phase === 'play') { const mv = XB.choose(X.viewFor(m, m.turn), m.turn === 0 ? a : c); assert(X.play(m, m.turn, mv), 'bot igra ispravno: ' + mv); }
      const hard = a === 'hard' ? 0 : 1;
      assert(m.result.draw || m.result.winners[0] === hard || (a === 'hard' && c === 'hard'), 'teški bot ne gubi');
      if (a === 'hard' && c === 'hard') assert(m.result.draw, 'teški protiv teškog je uvijek neriješeno');
    }
  }
  console.log('križić-kružić: pravila i botovi ok');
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
      if (key !== c.last) { c.last = key; c.send({ type: 'play', card: XB.choose(g, 'easy') }); }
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
  a.send({ type: 'create', mode: 4, kind: 'xo', turnTime: 0 });
  const lobby = await a.until(m => m.code);
  assert.strictEqual(lobby.kind, 'xo'); assert.strictEqual(lobby.mode, 2, 'križić-kružić je uvijek u dvoje');
  b.send({ type: 'join', code: lobby.code });
  await a.until(m => m.seats.every(Boolean));
  a.send({ type: 'start' });
  const st = await a.until(m => m.game && m.game.phase === 'play');
  w.send({ type: 'watch', code: lobby.code });
  const wv = await w.until(m => m.game && m.spec);
  assert.strictEqual(wv.game.you, -1); assert.strictEqual(wv.game.legal, null);
  const end = await a.until(m => m.game && m.game.phase === 'over', 30000);
  assert(['tri', 'puno'].includes(end.game.result.reason), end.game.result.reason);
  console.log('križić-kružić online ok:', end.game.result.reason, 'nakon', end.game.n, 'poteza');
  // statistika na računu
  await new Promise(r => setTimeout(r, 200));
  const ns = a.acc && a.acc.stats && a.acc.stats.online && a.acc.stats.online.xo;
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
  console.log('križić-kružić: izmjena boja i predaja izlaskom ok');

  // protiv bota: bot odigra potez; vrijeme za potez s botom ne vrijedi
  const e = client(port, 'Eva', false);
  await e.open;
  e.send({ type: 'create', mode: 2, kind: 'xo' });
  await e.until(m => m.code);
  e.send({ type: 'start', fillBots: true });
  await e.until(m => m.game && m.game.phase === 'play');
  const myTurn = m => m.game && m.game.turn === 0 && m.game.phase === 'play';
  const after = myTurn(e.room) ? e.room : await e.until(myTurn);
  e.send({ type: 'play', card: after.game.legal[0] });
  await e.until(m => m.game && m.game.n >= (after.game.n + 2));
  console.log('križić-kružić protiv bota ok');

  // vrijeme za potez: tko ne odigra, gubi
  const f = client(port, 'Fran', false), h = client(port, 'Hana', false);
  await f.open; await h.open;
  f.send({ type: 'create', mode: 2, kind: 'xo', turnTime: 15 });
  const l3 = await f.until(m => m.code);
  h.send({ type: 'join', code: l3.code });
  await f.until(m => m.seats.every(Boolean));
  f.send({ type: 'start' });
  const g4 = await f.until(m => m.game && m.game.phase === 'play');
  const ff = await f.until(m => m.game && m.game.phase === 'over', 10000);
  assert.strictEqual(ff.game.result.forfeit, g4.game.turn); assert.deepStrictEqual(ff.game.result.winners, [1 - g4.game.turn]);
  console.log('križić-kružić: istek vremena ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
