// Igra je samo za prijavljene: bez prijave server odbija sve osim prijave/registracije,
// a nakon odjave (ili neispravne prijave) igrač izlazi iz sobe.
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const server = require('../server/index.js');

function client(port, hello) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], pos: 0, waiters: [] };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 5000);
    c.waiters.push(m => { if (!f(m)) return false; clearTimeout(t); c.pos = c.msgs.length; res(m); return true; });
  });
  c.open = new Promise(r => ws.on('open', () => { c.send(Object.assign({ type: 'hello', name: 'Igrač' }, hello)); r(); }));
  return c;
}
const uniq = 'p' + Date.now().toString(36).slice(-6);

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;

  // gost: odmah dobije "nisi prijavljen" i ne može ništa
  const g = client(port);
  await g.open;
  const a0 = await g.until(m => m.type === 'account');
  assert.strictEqual(a0.user, null); assert.ok(!a0.expired);
  for (const type of ['create', 'quick', 'join', 'live', 'watch', 'kvList', 'kvTop', 'skokTop', 'galebTop', 'zmijaTop', 'lobbyOpen', 'chat', 'stat', 'friendAdd', 'sugSend', 'dmSend', 'botGame']) {
    g.send({ type, code: 'ABCDE', mode: 2, kind: 'briskula', text: 'bok' });
    await g.until(m => m.type === 'needLogin', type);
  }
  assert.ok(!g.msgs.some(m => ['room', 'liveList', 'kvList', 'kvTop', 'skokTop', 'galebTop', 'zmijaTop', 'lobby'].includes(m.type)), 'gost nije dobio ništa');
  console.log('gost ne može ništa ok');

  // registracija: odmah se može igrati
  g.send({ type: 'register', agree: true, uname: 'ana_' + uniq, pass: 'tajna123' });
  const auth = await g.until(m => m.type === 'auth');
  await g.until(m => m.type === 'account' && m.user);
  g.send({ type: 'create', mode: 2, kind: 'briskula' });
  const room = await g.until(m => m.type === 'room' && m.code);
  console.log('registracija pa soba ok');

  // poruke odmah iza "hello" s prijavom već vide prijavu (bez čekanja)
  const welcome = g.msgs.find(m => m.type === 'welcome');
  const b = client(port, { auth: auth.token });
  await b.open; b.send({ type: 'live' });
  await b.until(m => m.type === 'liveList', 'prijava iz preglednika vrijedi odmah');
  b.ws.close();

  // osvježavanje stranice usred sobe: s prijavom se vraća u sobu
  g.ws.close();
  await new Promise(r => setTimeout(r, 50));
  const g2 = client(port, { token: welcome.token, auth: auth.token });
  await g2.open;
  const back = await g2.until(m => m.type === 'room' && m.code === room.code, 'povratak u sobu');
  assert.ok(back.seats.some(s => s && s.name));

  // odjava: izlazak iz sobe, pa opet ništa
  g2.send({ type: 'logout' });
  await g2.until(m => m.type === 'left', 'odjava izbaci iz sobe');
  await g2.until(m => m.type === 'account' && !m.user);
  g2.send({ type: 'create', mode: 2, kind: 'briskula' });
  await g2.until(m => m.type === 'needLogin');
  g2.ws.close();
  await new Promise(r => setTimeout(r, 50));

  // isti uređaj bez prijave (ili s neispravnom) ne vraća se u sobu
  const g3 = client(port, { token: welcome.token, auth: 'x'.repeat(32) });
  await g3.open;
  const a3 = await g3.until(m => m.type === 'account');
  assert.strictEqual(a3.user, null); assert.strictEqual(a3.expired, true);
  await new Promise(r => setTimeout(r, 100));
  assert.ok(!g3.msgs.some(m => m.type === 'room'), 'bez prijave nema sobe');
  g3.ws.close();
  console.log('povratak u sobu samo s prijavom ok');
  console.log('SVE OK');
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
