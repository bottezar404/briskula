// Kamen, škare, papir: pravila (tko pobjeđuje, neriješeni krug, do 3), tajnost odabira, botovi,
// i online partija preko servera (istodobni odabir, gledatelj, predaja izlaskom, istek vremena, statistika).
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01'; process.env.BRK_TURN_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const K = require('../public/ksp.js');
const KB = require('../public/ksp-bot.js');

const round = (g, a, b) => { assert(K.play(g, 0, a)); assert(K.play(g, 1, b)); if (g.phase === 'collect') K.collect(g); };
{ // tko pobjeđuje
  assert.strictEqual(K.winner('k', 's'), 0); assert.strictEqual(K.winner('s', 'p'), 0); assert.strictEqual(K.winner('p', 'k'), 0);
  assert.strictEqual(K.winner('s', 'k'), 1); assert.strictEqual(K.winner('p', 'p'), -1);
  assert.strictEqual(K.counter('k'), 'p'); assert.strictEqual(K.counter('s'), 'k'); assert.strictEqual(K.counter('p'), 's');
}
{ // tijek: tajni odabir, otkrivanje, neriješeni krug, prvi do 3
  const g = K.newGame(2, { names: ['Ana', 'Bruno'], target: 41 });
  assert.strictEqual(g.win, 3, 'uvijek do 3 (target iz sobe se ne koristi)');
  assert(!K.play(g, 0, 'x'), 'neispravan odabir');
  assert(K.play(g, 0, 'k'));
  assert(!K.play(g, 0, 'p'), 'ne može se predomisliti');
  const v1 = K.viewFor(g, 1), vs = K.viewFor(g, -1);
  assert.strictEqual(v1.mine, null); assert.deepStrictEqual(v1.picks, [null, null], 'protivnik ne vidi odabir');
  assert.deepStrictEqual(v1.picked, [true, false]); assert.deepStrictEqual(v1.legal, ['k', 's', 'p']);
  assert.deepStrictEqual(vs.picks, [null, null]); assert.strictEqual(vs.mine, null); assert.strictEqual(vs.legal, null, 'gledatelj');
  assert.strictEqual(K.viewFor(g, 0).mine, 'k'); assert.strictEqual(K.viewFor(g, 0).legal, null);
  assert(K.play(g, 1, 's'));
  assert.strictEqual(g.phase, 'collect'); assert.deepStrictEqual(g.score, [1, 0]);
  assert.deepStrictEqual(K.viewFor(g, 1).picks, ['k', 's'], 'nakon otkrivanja se vidi');
  assert(!K.play(g, 0, 'k'), 'u pauzi se ne bira');
  K.collect(g);
  round(g, 'p', 'p'); assert.deepStrictEqual(g.score, [1, 0], 'neriješeno');
  round(g, 'k', 'p'); round(g, 's', 'p'); assert.strictEqual(g.phase, 'play');
  round(g, 'p', 'k');
  assert.strictEqual(g.phase, 'over'); assert.deepStrictEqual(g.result.winners, [0]); assert.strictEqual(g.result.reason, 'bodovi');
  assert.deepStrictEqual(g.score, [3, 1]); assert.strictEqual(g.rounds.length, 5);
  const h = K.newGame(2, {});
  assert(K.play(h, 1, 'resign')); assert.deepStrictEqual(h.result.winners, [0]); assert.strictEqual(h.result.reason, 'predaja');
}
{ // botovi: uvijek ispravan odabir; teški bot kažnjava predvidljivog igrača
  for (const lv of ['easy', 'normal', 'hard']) {
    const g = K.newGame(2, {});
    while (g.phase !== 'over') {
      if (g.phase === 'collect') K.collect(g);
      const a = KB.choose(K.viewFor(g, 0), lv), b = KB.choose(K.viewFor(g, 1), lv);
      assert(K.MOVES.includes(a) && K.MOVES.includes(b), lv);
      K.play(g, 0, a); K.play(g, 1, b);
    }
  }
  let botWins = 0;
  for (let i = 0; i < 60; i++) { // čovjek koji uvijek igra kamen
    const g = K.newGame(2, {});
    while (g.phase !== 'over') { if (g.phase === 'collect') K.collect(g); K.play(g, 0, 'k'); K.play(g, 1, KB.choose(K.viewFor(g, 1), 'hard')); }
    if (g.result.winners[0] === 1) botWins++;
  }
  assert(botWins >= 45, 'teški bot pročita "uvijek kamen": ' + botWins + '/60');
  // ciklus k → s → p
  let cyc = 0;
  for (let i = 0; i < 60; i++) {
    const g = K.newGame(2, {}); let j = 0;
    while (g.phase !== 'over') { if (g.phase === 'collect') K.collect(g); K.play(g, 0, K.MOVES[j++ % 3]); K.play(g, 1, KB.choose(K.viewFor(g, 1), 'hard')); }
    if (g.result.winners[0] === 1) cyc++;
  }
  assert(cyc >= 45, 'teški bot pročita ciklus: ' + cyc + '/60');
  console.log('kamen-škare-papir: pravila i botovi ok (uvijek kamen ' + botWins + '/60, ciklus ' + cyc + '/60)');
}

// ---------- online ----------
const WebSocket = require('ws');
const server = require('../server/index.js');
function client(port, name, auto) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, room: null, waiters: [], auto, last: '', acc: null, seen: [] , uname: 't' + Math.random().toString(36).slice(2, 12) };
  ws.on('message', d => {
    const m = JSON.parse(d);
    if (m.type === 'account' && m.user) c.acc = m.user;
    if (m.type !== 'room') return;
    c.room = m; c.seen.push(m); c.waiters = c.waiters.filter(w => !w(m));
    const g = m.game;
    if (g && c.auto && g.phase === 'play' && g.legal && g.legal.length) {
      const key = String(g.trickNo);
      if (key !== c.last) { c.last = key; c.send({ type: 'play', card: KB.choose(g, 'easy') }); }
    }
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, ms) => c.room && f(c.room) ? Promise.resolve(c.room) : new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms || 20000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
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
  const a = client(port, 'Ana', false), b = client(port, 'Bruno', true), w = client(port, 'Gledatelj', false);
  await a.open; await b.open; await w.open;
  friends(w, a);
  a.send({ type: 'create', mode: 4, kind: 'ksp', turnTime: 0 });
  const lobby = await a.until(m => m.code);
  assert.strictEqual(lobby.kind, 'ksp'); assert.strictEqual(lobby.mode, 2, 'uvijek u dvoje');
  b.send({ type: 'join', code: lobby.code });
  await a.until(m => m.seats.every(Boolean));
  a.send({ type: 'start' });
  await a.until(m => m.game && m.game.phase === 'play');
  w.send({ type: 'watch', code: lobby.code });
  await w.until(m => m.game && m.spec);
  // Bruno bira odmah; Ana ne smije vidjeti njegov odabir dok sama ne odabere
  const bp = await a.until(m => m.game && m.game.picked[1]);
  assert.deepStrictEqual(bp.game.picks, [null, null]); assert.strictEqual(bp.game.mine, null);
  assert(w.seen.every(m => !m.game || m.game.phase !== 'play' || m.game.picks.every(x => !x)), 'gledatelj ne vidi odabire');
  // Ana igra do kraja
  a.auto = true; a.last = ''; a.send({ type: 'play', card: 'k' }); a.last = '0';
  const end = await a.until(m => m.game && m.game.phase === 'over', 30000);
  assert.strictEqual(end.game.result.reason, 'bodovi'); assert(end.game.score.includes(3));
  assert(a.seen.some(m => m.game && m.game.phase === 'collect'), 'pauza s otkrivenim odabirima');
  console.log('kamen-škare-papir online ok:', end.game.score.join(':'), 'u', end.game.rounds.length, 'krugova');
  await new Promise(r => setTimeout(r, 200));
  const ns = a.acc && a.acc.stats && a.acc.stats.online && a.acc.stats.online.ksp;
  assert(ns && ns.p === 1, 'partija je upisana u statistiku');
  // izlazak = predaja
  a.auto = false; b.auto = false;
  a.send({ type: 'start' });
  await a.until(m => m.game && m.game.phase === 'play' && m.game.trickNo === 0);
  b.send({ type: 'leave' });
  const res = await a.until(m => m.game && m.game.phase === 'over');
  assert.deepStrictEqual(res.game.result.winners, [0]); assert.strictEqual(res.game.result.reason, 'predaja');
  console.log('kamen-škare-papir: predaja izlaskom ok');

  // protiv bota: bot odabere sam
  const e = client(port, 'Eva', false);
  await e.open;
  e.send({ type: 'create', mode: 2, kind: 'ksp' });
  await e.until(m => m.code);
  e.send({ type: 'start', fillBots: true });
  await e.until(m => m.game && m.game.phase === 'play');
  await e.until(m => m.game && m.game.picked[1]);
  e.send({ type: 'play', card: 'p' });
  const rv = await e.until(m => m.game && m.game.trickNo === 1);
  assert.strictEqual(rv.game.last.a[0], 'p');
  console.log('kamen-škare-papir protiv bota ok');

  // vrijeme za odabir: tko ne odabere, dobije slučajan odabir (partija ide dalje)
  const f = client(port, 'Fran', false), h = client(port, 'Hana', false);
  await f.open; await h.open;
  f.send({ type: 'create', mode: 2, kind: 'ksp', turnTime: 15 });
  const l3 = await f.until(m => m.code);
  h.send({ type: 'join', code: l3.code });
  await f.until(m => m.seats.every(Boolean));
  f.send({ type: 'start' });
  const g4 = await f.until(m => m.game && m.game.phase === 'play' && m.turnLeft > 0, 3000);
  assert(g4.turnLeft > 0, 'rok za odabir se šalje');
  f.send({ type: 'play', card: 's' });
  const tm = await f.until(m => m.game && m.game.trickNo === 1, 10000);
  assert.strictEqual(tm.game.last.a[0], 's'); assert(K.MOVES.includes(tm.game.last.a[1]));
  assert(tm.game.phase !== 'over' || tm.game.result.reason === 'bodovi');
  console.log('kamen-škare-papir: istek vremena ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
