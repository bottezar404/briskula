// Turnir: bodovanje po mjestu i cijeli turnir online (briškula → trešeta → chi fa meno) s botovima
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.002';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const TR = require('../public/turnir.js');

// bodovanje
let t = TR.newTour(4);
TR.record(t, 'briskula', { scores: [{ team: 0, players: [0, 2], points: 70 }, { team: 1, players: [1, 3], points: 50 }], winners: [0, 2], draw: false });
assert.deepStrictEqual(t.points, [2, 0, 2, 0]); // par: po 2 boda (nadigrali oba protivnika)
TR.record(t, 'treseta', { scores: [{ team: 0, players: [0, 2], points: 30 }, { team: 1, players: [1, 3], points: 41 }], winners: [1, 3], draw: false });
assert.deepStrictEqual(t.points, [2, 2, 2, 2]);
assert.strictEqual(TR.stageKind(t), 'briskula'); assert.strictEqual(TR.stageLow(t), true); // treća igra: chi fa meno
TR.record(t, 'briskula', { scores: [{ team: 0, players: [0, 2], points: 40 }, { team: 1, players: [1, 3], points: 80 }], winners: [0, 2], draw: false, low: true });
assert.deepStrictEqual(t.points, [4, 2, 4, 2]); // manje bodova pobjeđuje
assert(t.done);
assert.deepStrictEqual(t.results.map(x => x.kind), ['briskula', 'treseta', 'meno']);
assert.deepStrictEqual(TR.standings(t).map(x => x.place), [1, 1, 3, 3]);
// izjednačeno po bodovima: odlučuje plasman u zadnjoj igri
t = TR.newTour(2); t.idx = 2; t.points = [1, 1];
TR.record(t, 'briskula', { scores: [{ team: 0, players: [0], points: 70 }, { team: 1, players: [1], points: 50 }], winners: [1], draw: false, low: true });
t.points = [2, 2];
const st = TR.standings(t);
assert.deepStrictEqual(st.map(x => x.p), [1, 0]);
assert.deepStrictEqual(st.map(x => x.place), [1, 2]);
t = TR.newTour(3);
TR.record(t, 'briskula', { scores: [{ team: 0, players: [0], points: 50 }, { team: 1, players: [1], points: 50 }, { team: 2, players: [2], points: 17 }], winners: [0, 1], draw: true });
assert.deepStrictEqual(t.points, [1, 1, 1]); // neriješeno: svi po ½ za svakog protivnika
TR.record(t, 'treseta', { scores: [{ team: 0, players: [0], points: 12 }, { team: 1, players: [1], points: 41 }, { team: 2, players: [2], points: 20 }], winners: [1], draw: false, low: false });
assert.deepStrictEqual(t.points, [1, 3, 2]);
assert.strictEqual(TR.fmt(1.5), '1½'); assert.strictEqual(TR.fmt(0), '0'); assert.strictEqual(TR.fmt(0.5), '½');
console.log('turnir bodovanje ok');

// cijeli turnir online: jedan čovjek (igra botovski potez) + 2 bota
const WebSocket = require('ws');
const B = require('../public/bot.js'), TB = require('../public/treseta-bot.js');
const server = require('../server/index.js');
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  const ws = new WebSocket(`ws://localhost:${server.address().port}/ws`);
  const send = m => ws.send(JSON.stringify(m));
  const kinds = [];
  let last = null, waiters = [];
  ws.on('message', d => {
    const m = JSON.parse(d); if (m.type !== 'room') return;
    last = m; waiters = waiters.filter(w => !w(m));
    const g = m.game; if (!g) return;
    if (g.phase === 'play' && g.turn === g.you) {
      const card = (g.kind === 'treseta' ? TB : B).choose(g, 'easy');
      send({ type: 'play', card });
    }
    if (g.phase === 'hand' && !m.ready.includes(g.you)) send({ type: 'next' });
  });
  const until = (f, ms) => new Promise((res, rej) => { const tm = setTimeout(() => rej(new Error('timeout ' + JSON.stringify(last && last.tour))), ms || 60000); waiters.push(m => f(m) ? (clearTimeout(tm), res(m), true) : false); });
  await new Promise(r => ws.on('open', r));
  send({ type: 'hello', name: 'Ivan' });
  send({ type: 'register', agree: true, uname: 't' + Math.random().toString(36).slice(2, 12), pass: 'tajna123' }); // samo za prijavljene
  send({ type: 'create', mode: 3, kind: 'turnir', target: 21, turnTime: 0 });
  const lob = await until(m => m.code);
  assert(lob.tour && lob.kind === 'briskula');
  send({ type: 'start', fillBots: true });
  for (let i = 0; i < 3; i++) {
    const m = await until(x => x.game && x.game.phase === 'over' && x.tour.results.length === i + 1, 120000);
    kinds.push(m.kind + (m.low ? '_meno' : ''));
    if (i < 2) send({ type: 'start' });
    else {
      assert(m.tour.done);
      assert.strictEqual(m.tour.points.reduce((a, b) => a + b, 0), 9); // 3 igre × 3 boda (2+1+0)
    }
  }
  assert.deepStrictEqual(kinds, ['briskula', 'treseta', 'briskula_meno']);
  console.log('turnir online ok:', kinds.join(' → '), 'bodovi', last.tour.points);
  // novi turnir kreće od briškule
  send({ type: 'start' });
  const n = await until(x => x.game && x.game.phase === 'play' && x.tour.idx === 0);
  assert.strictEqual(n.kind, 'briskula'); assert.strictEqual(n.low, false);
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
