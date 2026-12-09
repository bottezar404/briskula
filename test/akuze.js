// Trešeta bez akužanja (prijedlog #27): opcija u motoru i prekidač u sobi.
// Pokreni: node test/akuze.js
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const T = require('../public/treseta.js');

// motor: s akužanjem se akuže nađu, bez njih nikad
let withAk = 0;
for (let i = 0; i < 300; i++) {
  const on = T.newGame(4, { dealer: i % 4 });
  const off = T.newGame(4, { dealer: i % 4, akuze: false });
  withAk += on.akuze.length;
  assert.strictEqual(off.akuze.length, 0, 'bez akužanja nema akuža');
  assert.ok(off.known.every(k => k.length === 0), 'bez akužanja nitko ne vidi tuđe karte');
}
assert.ok(withAk > 0, 's akužanjem se akuže pojavljuju');
console.log('motor ok');

const server = require('../server/index.js');
function client(port, name) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [], pos: 0 };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(t), c.pos = c.msgs.length, res(m), true) : false);
  });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name }); r(); }));
  return c;
}

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;
  const uniq = 'a' + Date.now().toString(36).slice(-6);
  const a = client(port, 'Ana'), b = client(port, 'Bruno');
  await Promise.all([a.open, b.open]);
  const reg = async (c, u) => { c.send({ type: 'register', agree: true, uname: u, pass: 'tajna123' }); await c.until(m => m.type === 'auth'); await c.until(m => m.type === 'account' && m.user); };
  await reg(a, 'ana_' + uniq); await reg(b, 'bruno_' + uniq);

  // soba bez akužanja od početka
  a.send({ type: 'create', mode: 2, kind: 'treseta', target: 21, akuze: false });
  let r = await a.until(m => m.type === 'room' && m.code, 'soba');
  assert.strictEqual(r.akuze, false, 'soba pamti da je bez akužanja');
  // gost ne može mijenjati, domaćin može
  b.send({ type: 'join', code: r.code });
  await b.until(m => m.type === 'room' && m.code === r.code);
  b.send({ type: 'akuze', akuze: true });
  a.send({ type: 'akuze', akuze: true });
  r = await a.until(m => m.type === 'room' && m.akuze === true, 'domaćin uključi akužanje');
  a.send({ type: 'akuze', akuze: false });
  r = await a.until(m => m.type === 'room' && m.akuze === false, 'domaćin isključi akužanje');
  a.send({ type: 'start', fillBots: true });
  const g = await a.until(m => m.type === 'room' && m.game, 'igra počela');
  assert.ok(!g.game.akuze || g.game.akuze.length === 0, 'u igri bez akužanja nema akuža');
  console.log('soba ok');

  // zadano: s akužanjem
  b.send({ type: 'create', mode: 2, kind: 'treseta' });
  const rb = await b.until(m => m.type === 'room' && m.code && m.code !== r.code, 'druga soba');
  assert.strictEqual(rb.akuze, true, 'zadano je s akužanjem');
  console.log('SVE OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
