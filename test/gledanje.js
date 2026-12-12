// Gledanje partija uživo: popis partija koje traju, ulazak kao gledatelj,
// gledatelj ne vidi ničije karte u ruci i ne može igrati ni pisati u chat.
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.25'; process.env.BRK_TURN_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const B = require('../public/bot.js');
const TB = require('../public/treseta-bot.js');
const server = require('../server/index.js');

// privatnu partiju smiju gledati samo prijatelji igrača
async function friends(x, y) {
  x.send({ type: 'friendAdd', uname: y.acc.uname });
  await y.until(m => m.type === 'account' && m.friends && m.friends.some(f => f.id === x.acc.id));
  y.send({ type: 'friendAccept', id: x.acc.id });
  await x.until(m => m.type === 'account' && m.friends && m.friends.some(f => f.id === y.acc.id && f.status === 'ok'));
}
function client(port, name, auto) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, room: null, live: null, msgs: [], waiters: [], auto };
  ws.on('message', d => {
    const m = JSON.parse(d);
    c.msgs.push(m);
    if (m.type === 'room') c.room = m;
    if (m.type === 'liveList') c.live = m.games;
    if (m.type === 'account' && m.user) c.acc = m.user;
    c.waiters = c.waiters.filter(w => !w(m));
    const g = m.type === 'room' && m.game;
    if (!g || !c.auto) return;
    if (g.phase === 'play' && g.turn === g.you) c.send({ type: 'play', card: (g.kind === 'treseta' ? TB : B).choose(g, 'easy') });
    if (g.phase === 'hand' && !m.ready.includes(g.you)) c.send({ type: 'next' });
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout: ' + name + ' ' + f)), ms || 20000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
  // igra je samo za prijavljene: svaki testni igrač napravi račun
  c.open = new Promise(r => {
    ws.on('open', () => { c.send({ type: 'hello', name }); c.send({ type: 'register', agree: true, uname: 't' + Math.random().toString(36).slice(2, 12), pass: 'tajna123' }); });
    ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'account' && m.user) r(); });
  });
  return c;
}

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  const port = server.address().port;
  const a = client(port, 'Ana', true), b = client(port, 'Bruno', true), w = client(port, 'Gledo', false);
  await a.open; await b.open; await w.open;
  await friends(w, a);
  w.send({ type: 'live' });
  await w.until(m => m.type === 'liveList' && m.games.length === 0);

  // briškula u parovima: dva čovjeka + dva bota
  a.send({ type: 'create', mode: 4, kind: 'briskula', turnTime: 0 });
  const lobby = await a.until(m => m.type === 'room' && m.code);
  b.send({ type: 'join', code: lobby.code });
  await a.until(m => m.type === 'room' && m.seats.filter(Boolean).length === 2);
  // dok partija nije počela, ne može se gledati
  w.send({ type: 'watch', code: lobby.code });
  await w.until(m => m.type === 'error');
  a.send({ type: 'start', fillBots: true });

  const list = await w.until(m => m.type === 'liveList' && m.games.length === 1);
  // tko nije prijatelj nikoga za stolom, privatnu partiju ne vidi u popisu i ne može je gledati
  const st = client(port, 'Stranac', false); await st.open;
  st.send({ type: 'live' });
  const sl = await st.until(m => m.type === 'liveList');
  assert.strictEqual(sl.games.length, 0, 'stranac vidi privatnu partiju');
  st.send({ type: 'watch', code: lobby.code });
  assert(/privatna/.test((await st.until(m => m.type === 'error')).msg));
  st.send({ type: 'join', code: lobby.code });
  await st.until(m => m.type === 'error');
  st.ws.close();
  console.log('gledanje ok: privatnu partiju vide samo prijatelji');
  const lg = list.games[0];
  assert.strictEqual(lg.code, lobby.code); assert.strictEqual(lg.mode, 4); assert.strictEqual(lg.kind, 'briskula');
  assert.deepStrictEqual(lg.players.map(p => p.name).slice(0, 2), ['Ana', 'Bruno']);

  w.send({ type: 'watch', code: lobby.code });
  const v = await w.until(m => m.type === 'room' && m.spec);
  assert.strictEqual(v.you, -1); assert.strictEqual(v.host, false);
  await a.until(m => m.type === 'room' && m.watchers.includes('Gledo'));
  console.log('gledanje ok: popis uživo i ulazak kao gledatelj');

  // gledatelj nikad ne vidi karte u ruci (ni partnerove na kraju), ni znakove para
  let views = 0;
  const check = m => {
    if (m.type !== 'room' || !m.game) return false;
    views++;
    assert.deepStrictEqual(m.game.hand, [], 'gledatelj vidi karte u ruci');
    assert.strictEqual(m.game.partnerHand, null, 'gledatelj vidi partnerove karte');
    assert(m.signals.every(s => s.team == null), 'gledatelj vidi znakove para');
    return m.game.phase === 'over';
  };
  // pokušaj igranja, znaka para i chata kao gledatelj: ništa se ne smije dogoditi
  b.send({ type: 'signal', text: 'Imam briškulu', team: true });
  w.send({ type: 'play', card: 'kupe-1' }); w.send({ type: 'chat', text: 'bok' }); w.send({ type: 'signal', text: '👍' });
  const end = await w.until(check, 60000);
  assert(views > 10);
  assert(end.chat.every(x => x.text !== 'bok'), 'gledatelj je pisao u chat');
  console.log('gledanje ok: ' + views + ' prikaza bez skrivenih karata, partija do kraja');

  // gotova partija nestaje s popisa; povratak u sobu završava gledanje
  await w.until(m => m.type === 'liveList' && m.games.length === 0);
  a.send({ type: 'toLobby' });
  const we = await w.until(m => m.type === 'watchEnd');
  assert(we.msg);

  // trešeta: tuđe karte ostaju skrivene (osim javno poznatih), "join" u partiju koja traje = gledanje
  a.send({ type: 'variant', kind: 'treseta', low: false });
  await a.until(m => m.type === 'room' && m.kind === 'treseta');
  a.send({ type: 'start', fillBots: true });
  await a.until(m => m.type === 'room' && m.game && m.game.phase === 'play');
  const c = client(port, 'Cvita', false); await c.open; await friends(c, b);
  c.send({ type: 'join', code: lobby.code });
  const cv = await c.until(m => m.type === 'room' && m.game);
  assert.strictEqual(cv.spec, true); assert.deepStrictEqual(cv.game.hand, []);
  if (!c.msgs.some(m => m.type === 'info')) await c.until(m => m.type === 'info');
  // izlazak gledatelja
  c.send({ type: 'leave' });
  await a.until(m => m.type === 'room' && !m.watchers.includes('Cvita'));
  console.log('gledanje ok: trešeta, ulazak preko koda dok igra traje, izlazak');

  // poker: karte ostalih se ne vide dok se ne otkriju
  const p1 = client(port, 'Pero', true), p2 = client(port, 'Pava', false);
  await p1.open; await p2.open; await friends(w, p2);
  p1.auto = false;
  p1.send({ type: 'create', mode: 3, kind: 'poker', turnTime: 0 });
  const pl = await p1.until(m => m.type === 'room' && m.code);
  p2.send({ type: 'join', code: pl.code });
  await p1.until(m => m.type === 'room' && m.seats.filter(Boolean).length === 2);
  p1.send({ type: 'start', fillBots: true });
  await p1.until(m => m.type === 'room' && m.game && m.game.phase === 'play');
  w.send({ type: 'watch', code: pl.code });
  const pv = await w.until(m => m.type === 'room' && m.spec && m.game && m.game.kind === 'poker');
  assert.deepStrictEqual(pv.game.hand, []); assert.strictEqual(pv.game.legal, null);
  assert.strictEqual(Object.keys(pv.game.shown).length, 0);
  console.log('gledanje ok: poker bez tuđih karata');

  // gledatelj koji ode iz sobe: igrači izađu, gledatelj dobije obavijest
  p1.send({ type: 'leave' }); p2.send({ type: 'leave' });
  await w.until(m => m.type === 'watchEnd');
  console.log('gledanje ok: soba zatvorena, gledatelj obaviješten');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
