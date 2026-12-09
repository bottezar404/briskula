// 👉 Bocni: samo prijatelji koji su online, stiže odmah, ograničeno protiv spama.
// Pokreni: node test/poke.js
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const server = require('../server/index.js');

function client(port, name, auth) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [], pos: 0 };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); if (m.type === 'account') c.acc = m; c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(t), c.pos = c.msgs.length, res(m), true) : false);
  });
  c.none = (f, ms) => new Promise((res, rej) => { const n = c.msgs.length; setTimeout(() => c.msgs.slice(n).some(f) ? rej(new Error('neočekivana poruka')) : res(), ms || 300); });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name, auth }); r(); }));
  return c;
}
const uniq = 'p' + Date.now().toString(36).slice(-6);
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;
  const a = client(port, 'Ana'), b = client(port, 'Bruno'), x = client(port, 'Xena');
  await Promise.all([a.open, b.open, x.open]);
  const reg = async (c, u) => { c.send({ type: 'register', agree: true, uname: u, pass: 'tajna123' }); await c.until(m => m.type === 'auth'); await c.until(m => m.type === 'account' && m.user); };
  await reg(a, 'ana_' + uniq); await reg(b, 'bruno_' + uniq); await reg(x, 'xena_' + uniq);
  const idA = a.acc.user.id, idB = b.acc.user.id, idX = x.acc.user.id;

  // tko nije prijatelj, ne može bocnuti
  a.send({ type: 'poke', id: idB });
  assert.match((await a.until(m => m.type === 'error')).msg, /prijatelje/);
  a.send({ type: 'friendAdd', uname: 'bruno_' + uniq });
  await b.until(m => m.type === 'account' && m.friends.some(f => f.id === idA && f.status === 'in'));
  b.send({ type: 'friendAccept', id: idA });
  await a.until(m => m.type === 'account' && m.friends.some(f => f.id === idB && f.status === 'ok'));
  console.log('samo prijatelji ok');

  // bocka stiže prijatelju, pošiljatelj dobije potvrdu, treći ne vidi ništa
  a.send({ type: 'poke', id: idB });
  const p = await b.until(m => m.type === 'poke');
  assert.strictEqual(p.from, idA); assert.strictEqual(p.name, 'Ana');
  assert.strictEqual((await a.until(m => m.type === 'poked')).id, idB);
  await x.none(m => m.type === 'poke');
  console.log('bocka stiže ok');

  // istog prijatelja ne može odmah opet; on može natrag
  a.send({ type: 'poke', id: idB });
  assert.match((await a.until(m => m.type === 'error')).msg, /Polako/);
  await b.none(m => m.type === 'poke');
  b.send({ type: 'poke', id: idA });
  assert.strictEqual((await a.until(m => m.type === 'poke')).from, idB);
  console.log('ograničenje ok');

  // prijatelj koji nije online
  b.ws.close();
  await wait(300);
  a.send({ type: 'poke', id: idB });
  assert.match((await a.until(m => m.type === 'error')).msg, /nije online/);
  console.log('offline ok');

  console.log('SVE OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
