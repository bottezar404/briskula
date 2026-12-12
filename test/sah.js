// Šah: generiranje poteza (perft), posebna pravila (rokada, en passant, promocija, mat, pat, remiji),
// sat, botovi, i online partija preko servera (sat, ponuda remija, predaja izlaskom, gledatelj).
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01'; process.env.BRK_TURN_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const S = require('../public/sah.js');
const SB = require('../public/sah-bot.js');

function perft(pos, d) { if (!d) return 1; let n = 0; for (const m of S.pseudo(pos)) { const x = S.legalAfter(pos, m); if (x) n += d === 1 ? 1 : perft(x, d - 1); } return n; }
{ // poznati brojevi pozicija (provjera da su svi potezi i posebna pravila točni)
  assert.strictEqual(perft(S.fromFen(S.START), 3), 8902);
  assert.strictEqual(perft(S.fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 2), 2039); // "kiwipete"
  assert.strictEqual(perft(S.fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3), 2812); // en passant i vezane figure
  assert.strictEqual(perft(S.fromFen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 2), 1486); // promocije
  const f = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  assert.strictEqual(S.toFen(S.fromFen(f)), f);
}
const game = (fen, white) => S.newGame(2, { fen, dealer: white || 0 });
const playAll = (g, ms) => { for (const m of ms) assert(S.play(g, g.turn, m), 'potez ' + m); };
{ // školski mat
  const g = game();
  assert.strictEqual(g.players[0].color, 'w'); assert.strictEqual(g.turn, 0);
  assert(!S.play(g, 1, 'e7e5'), 'crni ne igra prvi');
  assert(!S.play(g, 0, 'e2e5'), 'nedopušten potez');
  playAll(g, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
  assert.strictEqual(g.phase, 'over'); assert.strictEqual(g.result.reason, 'mat'); assert.deepStrictEqual(g.result.winners, [0]);
  assert.deepStrictEqual(g.san, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
}
{ // bijeli je igrač 1 kad je on "djelitelj"
  const g = game(null, 1);
  assert.strictEqual(g.players[1].color, 'w'); assert.strictEqual(g.turn, 1);
}
{ // rokada: ne iz šaha, ne preko napadnutog polja; top se pomakne; gubi se pravo nakon poteza kraljem
  let g = game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert(S.legal(g, 0).includes('e1g1') && S.legal(g, 0).includes('e1c1'));
  playAll(g, ['e1g1']);
  assert.strictEqual(g.pos.b[S.sqOf('f1')], 'R'); assert.strictEqual(g.pos.b[S.sqOf('g1')], 'K'); assert.strictEqual(g.san[0], 'O-O');
  assert.strictEqual(g.pos.castle, 'kq');
  g = game('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1'); // f2 top napada f1 (put kralja)
  assert(!S.legal(g, 0).includes('e1g1'), 'ne preko napadnutog polja'); assert(S.legal(g, 0).includes('e1c1'));
  g = game('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1'); // šah
  assert(!S.legal(g, 0).some(m => m === 'e1g1' || m === 'e1c1'), 'ne iz šaha');
  g = game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  playAll(g, ['a1a2', 'a8a7']);
  assert(!S.legal(g, 0).includes('e1c1') && S.legal(g, 0).includes('e1g1'), 'top se micao');
}
{ // en passant odmah nakon dvostrukog koraka
  const g = game('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 1);
  playAll(g, ['d7d5']);
  assert(S.legal(g, g.turn).includes('e5d6'));
  playAll(g, ['e5d6']);
  assert.strictEqual(g.pos.b[S.sqOf('d5')], '', 'pojeden pješak nestaje'); assert.strictEqual(g.san[1], 'exd6');
}
{ // promocija u bilo koju figuru
  const g = game('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  const L = S.legal(g, 0);
  for (const x of 'qrbn') assert(L.includes('a7a8' + x));
  assert(!S.play(g, 0, 'a7a8'), 'promocija mora imati figuru');
  playAll(g, ['a7a8n']);
  assert.strictEqual(g.pos.b[S.sqOf('a8')], 'N'); assert.strictEqual(g.san[0], 'a8=N');
}
{ // pat
  const g = game('7k/8/6Q1/8/8/8/8/K7 w - - 0 1');
  playAll(g, ['g6f7']);
  assert.strictEqual(g.phase, 'over'); assert(g.result.draw); assert.strictEqual(g.result.reason, 'pat');
}
{ // nedovoljno materijala (kralj i lovac protiv kralja)
  const g = game('7k/8/8/8/8/8/1r6/KB6 w - - 0 1');
  playAll(g, ['a1b2']);
  assert.strictEqual(g.result.reason, 'materijal');
  assert(S.insufficient(S.fromFen('k7/8/8/8/8/8/8/K7 w - - 0 1').b));
  assert(S.insufficient(S.fromFen('k1b5/8/8/8/8/8/8/KB6 w - - 0 1').b), 'lovci na istoj boji (c8, b1)');
  assert(!S.insufficient(S.fromFen('k1b5/8/8/8/8/8/8/K1B5 w - - 0 1').b), 'lovci na različitim bojama (c8, c1)');
  assert(!S.insufficient(S.fromFen('k7/8/8/8/8/8/8/KNN5 w - - 0 1').b));
}
{ // trostruko ponavljanje i pravilo 50 poteza
  const g = game();
  playAll(g, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']);
  assert.strictEqual(g.phase, 'play');
  playAll(g, ['f6g8']);
  assert.strictEqual(g.result.reason, 'ponavljanje');
  const h = game('7k/8/8/8/8/8/R7/K7 w - - 99 80');
  playAll(h, ['a2b2']);
  assert.strictEqual(h.result.reason, '50');
}
{ // zapis: razlikovanje dvije iste figure (Nbd2), šah (+)
  const g = game('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1');
  playAll(g, ['b1d2']);
  assert.strictEqual(g.san[0], 'Nbd2');
  const h = game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
  playAll(h, ['a1a8']);
  assert.strictEqual(h.san[0], 'Ra8+');
}
{ // ponuda remija, odbijanje, predaja
  const g = game();
  assert(S.play(g, 0, 'draw')); assert.strictEqual(g.offer, 0);
  assert(!S.play(g, 0, 'draw'), 'nema ponovne ponude odmah');
  assert(S.play(g, 1, 'decline')); assert.strictEqual(g.offer, -1);
  playAll(g, ['e2e4']);
  assert(S.play(g, 1, 'draw'));
  playAll(g, ['e7e5']); // crni igra, njegova ponuda ostaje
  assert.strictEqual(g.offer, 1);
  playAll(g, ['g1f3']); // bijeli igra = odbio ponudu
  assert.strictEqual(g.offer, -1);
  assert(S.play(g, 1, 'draw')); assert(S.play(g, 0, 'draw'));
  assert(g.result.draw); assert.strictEqual(g.result.reason, 'dogovor');
  const h = game();
  assert(S.play(h, 1, 'resign'));
  assert.deepStrictEqual(h.result.winners, [0]); assert.strictEqual(h.result.reason, 'predaja');
}
{ // sat: dodatak po potezu, istek vremena; protiv golog kralja istek je remi
  let t = 0;
  const g = S.newGame(2, { dealer: 0, clock: 3, now: () => t });
  assert.strictEqual(g.clock.base, 180000);
  t = 5000; playAll(g, ['e2e4']);
  assert.strictEqual(S.timeLeft(g, 0), 180000 - 5000 + 2000);
  t = 5000 + 179999; assert(!S.flag(g)); assert.strictEqual(S.timeLeft(g, 1), 1);
  t += 2; assert(S.flag(g));
  assert.deepStrictEqual(g.result.winners, [0]); assert.strictEqual(g.result.reason, 'vrijeme');
  t = 0;
  const h = S.newGame(2, { dealer: 0, clock: 3, fen: '7k/8/8/8/8/8/8/K6R b - - 0 1', now: () => t });
  t = 200000; assert(!S.play(h, 1, 'h8g8') || h.phase === 'over');
  assert.strictEqual(h.result.reason, 'vrijeme'); assert.deepStrictEqual(h.result.winners, [0], 'bijeli ima topa');
  t = 0;
  const k = S.newGame(2, { dealer: 0, clock: 3, fen: '7k/8/8/8/8/8/8/K6R w - - 0 1', now: () => t });
  t = 200000; assert(S.flag(k));
  assert(k.result.draw, 'bijelom isteklo vrijeme, ali crni ima samo kralja');
}
{ // bot: nađe mat u jednom potezu, uzme visinu figuru, i partije botova su ispravne
  const v = S.viewFor(game('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), 0);
  for (const lv of ['normal', 'hard']) assert.strictEqual(SB.choose(v, lv), 'a1a8', 'mat u jednom: ' + lv);
  const w = S.viewFor(game('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1'), 0);
  assert.strictEqual(SB.choose(w, 'normal'), 'd1d5', 'uzima damu');
  for (const [a, b, max] of [['easy', 'easy', 160], ['normal', 'easy', 160], ['hard', 'normal', 24]]) {
    const g = game();
    while (g.phase === 'play' && g.san.length < max) {
      const mv = SB.choose(S.viewFor(g, g.turn), g.turn === 0 ? a : b);
      assert(S.play(g, g.turn, mv), 'bot igra ispravno: ' + mv);
    }
  }
  // bot prihvaća remi kad gubi, inače odbija
  const lose = S.newGame(2, { dealer: 0, fen: '4k3/8/8/8/8/8/8/QQQ1K3 b - - 0 1' });
  lose.offer = 0;
  assert.strictEqual(SB.choose(S.viewFor(lose, 1), 'normal'), 'draw');
  const even = game(); even.offer = 0;
  assert.strictEqual(SB.choose(S.viewFor(even, 1), 'normal'), 'decline');
  console.log('šah pravila, sat i botovi ok');
}

// ---------- online ----------
const WebSocket = require('ws');
const server = require('../server/index.js');
function client(port, name, auto) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, room: null, waiters: [], auto, last: '' , uname: 't' + Math.random().toString(36).slice(2, 12) };
  ws.on('message', d => {
    const m = JSON.parse(d);
    if (m.type !== 'room') return;
    c.room = m; c.waiters = c.waiters.filter(w => !w(m));
    const g = m.game;
    if (g && c.auto && g.phase === 'play' && g.legal && g.legal.length) {
      const key = g.san.length + ':' + g.turn;
      if (key !== c.last) { c.last = key; c.send({ type: 'play', card: SB.choose(g, 'easy') }); }
    }
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms || 20000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
  // igra je samo za prijavljene: svaki testni igrač napravi račun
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
  // dva igrača sa satom (3+2, ubrzano 100×): partija završi matom, remijem ili istekom vremena
  const a = client(port, 'Ana', true), b = client(port, 'Bruno', true), w = client(port, 'Gledatelj', false);
  await a.open; await b.open; await w.open;
  friends(w, a);
  a.send({ type: 'create', mode: 4, kind: 'sah', sahClock: 3 });
  const lobby = await a.until(m => m.code);
  assert.strictEqual(lobby.kind, 'sah'); assert.strictEqual(lobby.mode, 2, 'šah je uvijek u dvoje'); assert.strictEqual(lobby.sahClock, 3);
  b.send({ type: 'join', code: lobby.code });
  await a.until(m => m.seats.every(Boolean));
  a.send({ type: 'start' });
  const st = await a.until(m => m.game && m.game.phase === 'play');
  assert(st.game.clock && st.game.clock.min === 3, 'sat radi s dva igrača');
  assert(st.game.players.every(p => p.time > 0));
  w.send({ type: 'watch', code: lobby.code });
  const wv = await w.until(m => m.game && m.spec);
  assert.strictEqual(wv.game.you, -1); assert.strictEqual(wv.game.legal, null);
  const end = await a.until(m => m.game && m.game.phase === 'over', 60000);
  assert(['mat', 'vrijeme', 'pat', 'materijal', 'ponavljanje', '50'].includes(end.game.result.reason), end.game.result.reason);
  console.log('šah online ok:', end.game.result.reason, 'nakon', end.game.san.length, 'poteza');

  // ponuda remija i prihvaćanje; zatim nova partija: boje se zamijene; izlazak = predaja
  const c = client(port, 'Cvita', false), d = client(port, 'Dino', false);
  await c.open; await d.open;
  c.send({ type: 'create', mode: 2, kind: 'sah', sahClock: 0 });
  const l2 = await c.until(m => m.code);
  d.send({ type: 'join', code: l2.code });
  await c.until(m => m.seats.every(Boolean));
  c.send({ type: 'start' });
  const g1 = await c.until(m => m.game && m.game.phase === 'play');
  assert.strictEqual(g1.game.clock, null, 'bez sata');
  c.send({ type: 'play', card: 'draw' });
  await d.until(m => m.game && m.game.offer === 0);
  d.send({ type: 'play', card: 'draw' });
  const dr = await c.until(m => m.game && m.game.phase === 'over');
  assert(dr.game.result.draw); assert.strictEqual(dr.game.result.reason, 'dogovor');
  const white1 = g1.game.white;
  c.send({ type: 'start' });
  const g2 = await c.until(m => m.game && m.game.phase === 'play' && m.game.san.length === 0 && m.game !== dr.game && m.game.white !== white1);
  assert.notStrictEqual(g2.game.white, white1, 'boje se izmjenjuju');
  d.send({ type: 'leave' });
  const res = await c.until(m => m.game && m.game.phase === 'over');
  assert.deepStrictEqual(res.game.result.winners, [0]); assert.strictEqual(res.game.result.reason, 'predaja');
  console.log('šah remi, zamjena boja i predaja izlaskom ok');

  // protiv bota: bot odbije remi na početku i odigra potez
  const e = client(port, 'Eva', false);
  await e.open;
  e.send({ type: 'create', mode: 2, kind: 'sah' });
  await e.until(m => m.code);
  e.send({ type: 'start', fillBots: true });
  const g3 = await e.until(m => m.game && m.game.phase === 'play');
  assert.strictEqual(g3.game.clock, null, 'protiv bota nema sata');
  if (g3.game.turn !== 0) await e.until(m => m.game.turn === 0);
  e.send({ type: 'play', card: 'draw' });
  const dec = await e.until(m => m.game && m.game.offer < 0 && m.signals.some(s => /odbija remi/.test(s.text)));
  assert.strictEqual(dec.game.phase, 'play');
  console.log('šah bot odbija remi ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
