// Promjena imena: korisničko ime (za prijavu) ostaje isto, mijenja se samo ime koje drugi vide.
// Drugi uređaj istog računa odmah preuzme novo ime (i u sobi), a uređaj sa starim imenom ga ne vraća.
// Pokreni: node test/ime.js
'use strict';
process.env.PORT = 0;
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const server = require('../server/index.js');

function client(port, name, auth) {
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
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name, av: 'e3', auth }); r(); }));
  return c;
}
const uniq = 'i' + Date.now().toString(36).slice(-6);

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;

  // uređaj A: registracija s imenom "Staro"
  const a = client(port, 'Staro'); await a.open;
  const uname = 'ime_' + uniq;
  a.send({ type: 'register', agree: true, uname, pass: 'tajna123' });
  const auth = (await a.until(m => m.type === 'auth')).token;
  assert.strictEqual((await a.until(m => m.type === 'account' && m.user)).user.name, 'Staro');

  // uređaj B (isti račun) je u sobi
  const b = client(port, 'Staro', auth); await b.open;
  await b.until(m => m.type === 'account' && m.user, 'B prijavljen');
  b.send({ type: 'create', mode: 2, kind: 'briskula' });
  const r0 = await b.until(m => m.type === 'room' && m.seats, 'B soba');
  assert.strictEqual(r0.seats[r0.you !== undefined ? r0.you : 0].name, 'Staro');

  // A promijeni ime
  a.send({ type: 'profile', name: 'Novo', av: 'e3' });
  const r1 = await b.until(m => m.type === 'room' && m.seats && m.seats.some(s => s && s.name === 'Novo'), 'novo ime u sobi drugog uređaja');
  assert.ok(r1);
  const mp = await b.until(m => m.type === 'myProfile', 'B dobije novo ime');
  assert.strictEqual(mp.name, 'Novo');
  const acc = await a.until(m => m.type === 'account' && m.user && m.user.name === 'Novo', 'račun ima novo ime');
  assert.strictEqual(acc.user.uname, uname, 'korisničko ime (za prijavu) se ne mijenja');

  // uređaj C se spoji sa starim imenom spremljenim u pregledniku: server koristi ime s računa
  const c = client(port, 'Staro', auth); await c.open;
  const ca = await c.until(m => m.type === 'account' && m.user, 'C prijavljen');
  assert.strictEqual(ca.user.name, 'Novo');
  c.send({ type: 'create', mode: 2, kind: 'briskula' });
  const rc = await c.until(m => m.type === 'room' && m.seats, 'C soba');
  assert.ok(rc.seats.some(s => s && s.name === 'Novo'), 'C u sobi nije pod starim imenom');

  // prijava i dalje radi s istim korisničkim imenom
  const d = client(port, 'Gost'); await d.open;
  d.send({ type: 'login', uname, pass: 'tajna123' });
  assert.strictEqual((await d.until(m => m.type === 'account' && m.user, 'prijava')).user.name, 'Novo');

  console.log('ime: OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
