// Soba ostaje dok je netko u njoj; briše se tek kad dovoljno dugo nitko nije spojen.
// Pokreni: node test/sobe.js   (brisanje i provjera veza ubrzani preko BRK_ROOM_TTL i BRK_SWEEP)
'use strict';
process.env.PORT = 0; process.env.BRK_ROOM_TTL = '600'; process.env.BRK_SWEEP = '100';
if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
const assert = require('assert');
const WebSocket = require('ws');
const server = require('../server/index.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// auth = prijava s postojećom sesijom (ponovno spajanje), inače novi račun
async function client(port, name, was, opts) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`, opts);
  const c = { ws, msgs: [], token: was && was.token, auth: was && was.auth };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); if (m.type === 'welcome') c.token = m.token; if (m.type === 'auth') c.auth = m.token; });
  c.send = m => ws.send(JSON.stringify(m));
  c.last = t => c.msgs.filter(m => m.type === t).pop();
  c.until = async (f, what) => { for (let i = 0; i < 400; i++) { const m = c.msgs.find(f); if (m) return m; await sleep(10); } throw new Error('timeout: ' + what); };
  await new Promise(r => ws.on('open', r));
  c.send({ type: 'hello', name, token: c.token, auth: c.auth });
  if (!was) c.send({ type: 'register', agree: true, uname: 's' + Math.random().toString(36).slice(2, 12), pass: 'tajna123' });
  await c.until(m => m.type === 'account' && m.user, 'prijava');
  return c;
}
const create = async c => { c.send({ type: 'create', mode: 2, kind: 'briskula' }); return (await c.until(m => m.type === 'room', 'soba')).code; };

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;

  // 1) netko čeka dulje od ROOM_TTL bez ikakve aktivnosti: soba ostaje i prijatelj može ući
  const a = await client(port, 'Ana'), b = await client(port, 'Bruno');
  const code = await create(a);
  await sleep(1500);
  b.send({ type: 'join', code });
  await b.until(m => m.type === 'room' && m.code === code, 'ulazak u sobu nakon dugog čekanja');
  console.log('soba ostaje dok netko čeka ok');

  // 2) jedan ode s veze, drugi ostaje: soba ostaje, a prvi se vrati na svoje mjesto
  b.ws.close(); await sleep(1500);
  const b2 = await client(port, 'Bruno', b);
  await b2.until(m => m.type === 'room' && m.code === code, 'povratak u sobu');
  assert(!b2.last('roomGone'));
  console.log('povratak u sobu u kojoj drugi čeka ok');

  // 3) kratak prekid veze kad je igrač sam: soba ga čeka
  const d = await client(port, 'Dora'), dc = await create(d);
  d.ws.close(); await sleep(250);
  const d2 = await client(port, 'Dora', d);
  await d2.until(m => m.type === 'room' && m.code === dc, 'povratak nakon kratkog prekida');
  console.log('kratak prekid veze ok');

  // 4) nitko nije spojen dulje od ROOM_TTL: soba se briše, a igrač kod povratka dobije obavijest
  d2.ws.close(); await sleep(1200);
  const d3 = await client(port, 'Dora', d2);
  await d3.until(m => m.type === 'roomGone', 'obavijest da sobe više nema');
  assert(!d3.last('room'));
  d3.send({ type: 'join', code: dc });
  assert.match((await d3.until(m => m.type === 'error', 'soba ne postoji')).msg, /ne postoji/);
  console.log('napuštena soba se briše ok');

  // 5) mrtva veza (ne odgovara na ping) ne drži sobu zauvijek
  const e = await client(port, 'Ena', null, { autoPong: false }), ec = await create(e);
  await sleep(1800);
  assert.strictEqual(e.ws.readyState, WebSocket.CLOSED, 'mrtva veza je prekinuta');
  d3.msgs.length = 0; d3.send({ type: 'join', code: ec });
  assert.match((await d3.until(m => m.type === 'error', 'soba mrtve veze')).msg, /ne postoji/);
  assert.strictEqual(a.ws.readyState, WebSocket.OPEN, 'živa veza ostaje');
  console.log('mrtva veza ne drži sobu ok');

  console.log('sobe: sve ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
