// Emoji reakcije (grupni chat i poruke prijateljima) i promjena imena koja se odmah vidi kod prijatelja.
// Pokreni: node test/reakcije.js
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
const uniq = 'r' + Date.now().toString(36).slice(-6);
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;
  const a = client(port, 'Ana'), b = client(port, 'Bruno'), x = client(port, 'Xena');
  await Promise.all([a.open, b.open, x.open]);
  const reg = async (c, u) => { c.send({ type: 'register', agree: true, uname: u, pass: 'tajna123' }); const t = (await c.until(m => m.type === 'auth')).token; await c.until(m => m.type === 'account' && m.user); return t; };
  await reg(a, 'ana_' + uniq); await reg(b, 'bruno_' + uniq); await reg(x, 'xena_' + uniq);
  const idA = a.acc.user.id, idB = b.acc.user.id;
  a.send({ type: 'friendAdd', uname: 'bruno_' + uniq });
  await b.until(m => m.type === 'account' && m.friends.some(f => f.id === idA && f.status === 'in'));
  b.send({ type: 'friendAccept', id: idA });
  await a.until(m => m.type === 'account' && m.friends.some(f => f.id === idB && f.status === 'ok'));

  // reakcija na poruku prijatelja
  a.send({ type: 'dmSend', id: idB, text: 'igramo?' });
  const mid = (await a.until(m => m.type === 'dmMsg')).msg.id;
  await b.until(m => m.type === 'dmMsg');
  b.send({ type: 'dmReact', id: idA, mid, e: '👍' });
  let ra = await a.until(m => m.type === 'dmReact');
  assert.deepStrictEqual(ra.re, { '👍': [idB] }); assert.strictEqual(ra.with, idB);
  // druga reakcija zamijeni prvu (jedna po osobi), ista reakcija ponovno = makni
  b.send({ type: 'dmReact', id: idA, mid, e: '😂' });
  ra = await a.until(m => m.type === 'dmReact');
  assert.deepStrictEqual(ra.re, { '😂': [idB] });
  b.send({ type: 'dmReact', id: idA, mid, e: '😂' });
  ra = await a.until(m => m.type === 'dmReact');
  assert.deepStrictEqual(ra.re, {});
  // nedozvoljeni emoji i tuđi razgovor
  b.send({ type: 'dmReact', id: idA, mid, e: '💩' });
  await a.none(m => m.type === 'dmReact');
  x.send({ type: 'dmReact', id: idA, mid, e: '👍' });
  await a.none(m => m.type === 'dmReact');
  // reakcija ostaje spremljena
  a.send({ type: 'dmReact', id: idB, mid, e: '❤️' });
  await a.until(m => m.type === 'dmReact');
  a.send({ type: 'dmOpen', id: idB });
  const conv = await a.until(m => m.type === 'dm');
  assert.deepStrictEqual(conv.msgs.find(m => m.id === mid).re, { '❤️': [idA] });
  console.log('reakcije u porukama ok');

  // grupni chat
  for (const c of [a, b]) c.send({ type: 'lobbyOpen' });
  await a.until(m => m.type === 'lobby'); await b.until(m => m.type === 'lobby');
  a.send({ type: 'lobbySend', text: 'tko je za partiju' });
  const lid = (await b.until(m => m.type === 'lobbyMsg')).msg.id;
  b.send({ type: 'lobbyReact', id: lid, e: '🔥' });
  const lr = await a.until(m => m.type === 'lobbyReact');
  assert.strictEqual(lr.id, lid); assert.deepStrictEqual(lr.re, { '🔥': [idB] });
  console.log('reakcije u grupnom chatu ok');

  // promjena imena: prijatelj i grupni chat odmah dobiju novo ime
  a.send({ type: 'profile', name: 'Ana Nova' });
  const fb = await b.until(m => m.type === 'account' && m.friends.some(f => f.id === idA && f.name === 'Ana Nova'), 'prijatelj vidi novo ime');
  assert.ok(fb);
  const lw = await b.until(m => m.type === 'lobbyWho' && m.users[idA] && m.users[idA].name === 'Ana Nova', 'grupni chat vidi novo ime');
  assert.ok(lw);
  console.log('novo ime se vidi odmah ok');

  // chat u stalnoj kviz sobi: reakcije se vide svima u sobi
  const lastChat = (m, id) => m.type === 'room' && (m.chat || []).find(y => y.id === id);
  a.send({ type: 'join', code: 'KV-MIX' }); await a.until(m => m.type === 'room' && m.kvRoom === 'mix', 'a u kviz sobi');
  b.send({ type: 'join', code: 'KV-MIX' }); await b.until(m => m.type === 'room' && m.kvRoom === 'mix' && m.seats.length === 2, 'b u kviz sobi');
  a.send({ type: 'chat', text: 'bok kvizaši' });
  const kmid = (await b.until(m => m.type === 'room' && (m.chat || []).some(y => y.text === 'bok kvizaši'), 'kviz chat')).chat.find(y => y.text === 'bok kvizaši').id;
  b.send({ type: 'chatReact', id: kmid, e: '😂' });
  let kr = await a.until(m => { const y = lastChat(m, kmid); return y && y.re; }, 'reakcija u kviz sobi');
  assert.deepStrictEqual(kr.chat.find(y => y.id === kmid).re, { '😂': [idB] });
  b.send({ type: 'chatReact', id: kmid, e: '😂' });
  kr = await a.until(m => { const y = lastChat(m, kmid); return y && !y.re; }, 'reakcija maknuta');
  b.send({ type: 'chatReact', id: kmid, e: '💩' });
  await a.none(m => { const y = lastChat(m, kmid); return y && y.re; });
  a.send({ type: 'leave' }); b.send({ type: 'leave' });
  await wait(100);
  console.log('reakcije u chatu kviz sobe ok');

  // chat u običnoj sobi (briškula)
  a.send({ type: 'create', mode: 2, kind: 'briskula' });
  const code = (await a.until(m => m.type === 'room' && m.code && !m.kvRoom, 'soba')).code;
  b.send({ type: 'join', code }); await b.until(m => m.type === 'room' && m.code === code, 'b u sobi');
  b.send({ type: 'chat', text: 'spreman' });
  const rmid = (await a.until(m => m.type === 'room' && (m.chat || []).some(y => y.text === 'spreman'), 'chat sobe')).chat.find(y => y.text === 'spreman').id;
  a.send({ type: 'chatReact', id: rmid, e: '👍' });
  const rr = await b.until(m => { const y = m.type === 'room' && m.code === code && (m.chat || []).find(z => z.id === rmid); return y && y.re; }, 'reakcija u sobi');
  assert.deepStrictEqual(rr.chat.find(y => y.id === rmid).re, { '👍': [idA] });
  // tko nije u sobi ne može reagirati
  x.send({ type: 'chatReact', id: rmid, e: '🔥' });
  await b.none(m => { const y = m.type === 'room' && (m.chat || []).find(z => z.id === rmid); return y && y.re && y.re['🔥']; });
  console.log('reakcije u chatu sobe ok');

  for (const c of [a, b, x]) c.ws.close();
  console.log('SVE OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
