// Satni izvještaj adminu u Telegram (server/report.js): brojanje aktivnih igrača, novih računa, vremena i partija,
// slanje na početku sata, preskakanje praznih sati, slanje propuštenih sati nakon buđenja servera, /izvjestaj u botu.
// Pokreni: node test/izvjestaj.js
'use strict';
const assert = require('assert');
const http = require('http');
const WebSocket = require('ws');
const Report = require('../server/report.js');

const H = 3600e3, MIN = 60000;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function unit() {
  // lažna pohrana, sat i Telegram
  const docs = new Map();
  const store = { get: k => docs.get(k), put: (k, v) => docs.set(k, JSON.parse(JSON.stringify(v))) };
  let t = Date.UTC(2026, 11, 3, 13, 10); // 14:10 u Zagrebu
  const users = {
    1: { id: 1, uname: 'Botti', name: 'Botti', tg: { chat: 11 } },
    2: { id: 2, uname: 'ana', name: 'Ana' },
    3: { id: 3, uname: 'marko', name: 'Marko' },
    4: { id: 4, uname: 'drugi_admin', tg: { chat: 44, rep: false } },
  };
  let vis = [];
  const out = [];
  const rep = Report.create({
    store, acc: { user: id => users[id] || null }, now: () => t,
    visible: () => vis, admins: () => [users[1], users[4], users[2]],
    send: async (u, html) => { out.push({ to: u.id, html }); return true; },
  });

  rep.tick(); // prvi poziv samo zapamti vrijeme
  vis = [2, 2, 1]; // isti igrač na dva uređaja broji se jednom
  for (let i = 0; i < 4 * 10; i++) { t += 15000; rep.tick(); } // 10 min
  vis = [2];
  t += 20 * MIN; rep.tick(); // server je spavao: broji se najviše 30 s
  rep.seen(3); rep.registered(3);
  rep.game('briskula', 20 * MIN); rep.game('briskula', 20 * MIN); rep.game('kviz', 5 * MIN);
  let d = docs.get('rep');
  const h0 = Math.floor(t / H);
  assert.deepStrictEqual(Object.keys(d.h).map(Number), [h0]);
  assert.strictEqual(d.h[h0].u[2], 10 * MIN + 30000);
  assert.strictEqual(d.h[h0].u[1], 10 * MIN);
  assert.strictEqual(d.h[h0].u[3], 0);
  assert.deepStrictEqual(d.h[h0].n, [3]);
  assert.deepStrictEqual(d.h[h0].g, { briskula: 2, kviz: 1 });
  // novi račun: odmah poruka adminima s Telegramom (ne igraču bez Telegrama)
  assert.deepStrictEqual(out.map(x => x.to), [1, 4]);
  assert.match(out[0].html, /Novi korisnik:<\/b> Marko \(marko\)/);
  out.length = 0;
  console.log('brojanje ok');

  // usred sata nema ništa za poslati
  assert.strictEqual(await rep.flushHours(), 0);
  assert.strictEqual(out.length, 0);
  // trenutni sat na /izvjestaj
  const cur = rep.current();
  assert.match(cur, /do sad/);
  assert.match(cur, /Aktivni igrači: <b>3<\/b>/);

  // novi sat: stiže izvještaj za prošli, samo adminima s povezanim Telegramom i uključenim izvještajem
  vis = [];
  t = (h0 + 1) * H + 5000;
  assert.strictEqual(await rep.flushHours(), 1);
  assert.deepStrictEqual(out.map(o => o.to), [1]);
  const txt = out[0].html;
  console.log('---\n' + txt + '\n---');
  assert.match(txt, /3\.12\. 14:00–15:00/);
  assert.match(txt, /Aktivni igrači: <b>3<\/b>/);
  assert.match(txt, /Novi računi: <b>1<\/b> \(Marko \(marko\)\)/);
  assert.match(txt, /Na stranici: <b>21 min<\/b> ukupno · prosjek <b>7 min<\/b>/);
  assert.match(txt, /Partije \(po igraču\): <b>3<\/b> \(Briškula 2 · Kviz 1\), u igri 45 min/);
  assert.match(txt, /Ana \(ana\) 11 min · Botti 10 min · Marko \(marko\) &lt; 1 min|Ana \(ana\) 11 min · Botti 10 min · Marko \(marko\) 0 min/);
  // isti sat se ne šalje dvaput
  assert.strictEqual(await rep.flushHours(), 0);
  assert.strictEqual(out.length, 1);
  console.log('slanje na početku sata ok');

  // prazni sati se preskaču; nakon buđenja propušteni sati stižu zajedno u jednoj poruci
  out.length = 0;
  t = (h0 + 3) * H + 10 * MIN; rep.seen(2);
  t = (h0 + 5) * H + 20 * MIN; rep.seen(3);
  t = (h0 + 7) * H + 1000;
  assert.strictEqual(await rep.flushHours(), 2);
  assert.strictEqual(out.length, 1);
  assert.match(out[0].html, /17:00–18:00[\s\S]*19:00–20:00/);
  assert.ok(!/15:00–16:00/.test(out[0].html), 'prazni sati se ne šalju');
  console.log('propušteni sati ok');

  // stari sati se brišu (čuva se 48 h), a nakon duge pauze ne stiže hrpa starih izvještaja
  out.length = 0;
  t = (h0 + 100) * H + 1000;
  assert.strictEqual(await rep.flushHours(), 0);
  d = docs.get('rep');
  assert.ok(Object.keys(d.h).every(k => +k >= h0 + 100 - 48));
  assert.strictEqual(d.sent, h0 + 99);
  console.log('čišćenje ok');

  assert.strictEqual(Report.dur(0), '0 min');
  assert.strictEqual(Report.dur(90 * MIN), '1 h 30 min');
  assert.strictEqual(Report.dur(2 * H), '2 h');
}

// lažni Telegram Bot API
const calls = [];
let mid = 1000;
const fake = http.createServer((req, res) => {
  let b = '';
  req.on('data', x => b += x);
  req.on('end', () => {
    const method = req.url.split('/').pop();
    const params = JSON.parse(b || '{}');
    calls.push({ method, params });
    const result = method === 'getMe' ? { id: 1, is_bot: true, username: 'proba_bot' } : method === 'sendMessage' ? { message_id: ++mid, chat: { id: params.chat_id } } : true;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result }));
  });
});
function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [] };
  ws.on('message', x => { const m = JSON.parse(x); c.msgs.push(m); c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = f => new Promise((res, rej) => {
    const hit = c.msgs.find(f); if (hit) { c.msgs = []; return res(hit); }
    const tm = setTimeout(() => rej(new Error('timeout')), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(tm), c.msgs = [], res(m), true) : false);
  });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name: 'x' }); r(); }));
  return c;
}
async function tgCall(f, from, what) {
  for (let i = 0; i < 80; i++) { const x = calls.slice(from).find(f); if (x) return x; await wait(50); }
  throw new Error('Telegram poziv nije stigao: ' + what);
}

async function server() {
  await new Promise(r => fake.listen(0, r));
  const uniq = Date.now().toString(36).slice(-6);
  const admin = 'adm_' + uniq;
  process.env.PORT = 0;
  if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
  process.env.TELEGRAM_BOT_TOKEN = '123456:proba-token-za-testove-xyz';
  process.env.TELEGRAM_API = 'http://127.0.0.1:' + fake.address().port;
  process.env.ADMINS = admin;
  const srv = require('../server/index.js');
  await new Promise(r => srv.listening ? r() : srv.on('listening', r));
  await srv.accounts.ready;
  const port = srv.address().port, TG = srv.telegram;
  let upd = 1;
  const post = body => new Promise((res, rej) => {
    const req = http.request({ port, path: '/api/telegram', method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': TG.secret } }, r => { r.resume(); r.on('end', () => res(r.statusCode)); });
    req.on('error', rej); req.end(JSON.stringify(body));
  });
  const tgMsg = (chat, text) => post({ update_id: upd++, message: { message_id: upd + 5000, chat: { id: chat, type: 'private' }, from: { id: chat, is_bot: false, first_name: 'X' }, text } });
  const link = async (c, chat) => {
    c.send({ type: 'tgLink' });
    const l = await c.until(m => m.type === 'tgLink');
    await tgMsg(chat, '/start ' + /start=([\w-]+)$/.exec(l.url)[1]);
    await c.until(m => m.type === 'account' && m.tg && m.tg.on);
  };
  const reg = async (c, u) => { c.send({ type: 'register', agree: true, uname: u, pass: 'tajna123' }); await c.until(m => m.type === 'account' && m.user); };

  const a = client(port), p = client(port);
  await Promise.all([a.open, p.open]);
  await reg(a, admin); await reg(p, 'igrac_' + uniq);
  await link(a, 900001); await link(p, 900002);

  // admin dobije trenutni sat; vide se oba nova računa
  let n0 = calls.length;
  await tgMsg(900001, '/izvjestaj');
  let m = await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900001, n0, 'izvjestaj');
  assert.match(m.params.text, /Aktivni igrači: <b>2<\/b>/);
  assert.match(m.params.text, /Novi računi: <b>2<\/b>/);
  assert.match(m.params.text, new RegExp('igrac_' + uniq));
  assert.match(m.params.text, /uključen/);
  // obični igrač ne zna za tu naredbu
  n0 = calls.length;
  await tgMsg(900002, '/izvjestaj');
  m = await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900002, n0, 'nije admin');
  assert.match(m.params.text, /Ne znam tu naredbu/);
  // isključi / uključi
  n0 = calls.length;
  await tgMsg(900001, '/izvjestaj off');
  await tgCall(x => x.method === 'sendMessage' && /isključen/.test(x.params.text), n0, 'off');
  assert.strictEqual(srv.accounts.byUname(admin).tg.rep, false);
  n0 = calls.length;
  await tgMsg(900001, '/izvjestaj on');
  await tgCall(x => x.method === 'sendMessage' && /uključen/.test(x.params.text), n0, 'on');
  assert.strictEqual(srv.accounts.byUname(admin).tg.rep, undefined);
  // /pomoc adminu spominje naredbu, igraču ne
  n0 = calls.length;
  await tgMsg(900001, '/pomoc'); await tgMsg(900002, '/pomoc');
  assert.match((await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900001, n0, 'pomoc admin')).params.text, /\/izvjestaj/);
  assert.ok(!/\/izvjestaj/.test((await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900002, n0, 'pomoc igrac')).params.text));
  console.log('Telegram /izvjestaj ok');

  // novi korisnik: admin s povezanim Telegramom odmah dobije poruku
  n0 = calls.length;
  const q = client(port); await q.open;
  await reg(q, 'novi_' + uniq);
  m = await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900001 && /Novi korisnik/.test(x.params.text), n0, 'novi korisnik');
  assert.match(m.params.text, new RegExp('novi_' + uniq));
  assert.match(m.params.text, /Ukupno računa: <b>\d+<\/b>/);
  assert.ok(!calls.slice(n0).some(x => x.method === 'sendMessage' && x.params.chat_id === 900002 && /Novi korisnik/.test(x.params.text)), 'igrač ne dobije obavijest');
  // /novi off → više ne stiže
  n0 = calls.length;
  await tgMsg(900001, '/novi off');
  await tgCall(x => x.method === 'sendMessage' && /isključene/.test(x.params.text), n0, 'novi off');
  assert.strictEqual(srv.accounts.byUname(admin).tg.nov, false);
  const q2 = client(port); await q2.open;
  n0 = calls.length;
  await reg(q2, 'novi2_' + uniq);
  await new Promise(r => setTimeout(r, 300));
  assert.ok(!calls.slice(n0).some(x => x.method === 'sendMessage' && /Novi korisnik/.test(x.params.text)), 'isključeno');
  n0 = calls.length;
  await tgMsg(900001, '/novi on');
  await tgCall(x => x.method === 'sendMessage' && /uključene/.test(x.params.text), n0, 'novi on');
  assert.strictEqual(srv.accounts.byUname(admin).tg.nov, undefined);
  // /korisnici: admin dobije popis svih računa, igrač ne
  n0 = calls.length;
  await tgMsg(900001, '/korisnici');
  m = await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900001 && /Svi korisnici/.test(x.params.text), n0, 'korisnici');
  assert.match(m.params.text, new RegExp('Svi korisnici: ' + srv.accounts.docs().length));
  for (const n of [admin, 'igrac_' + uniq, 'novi_' + uniq, 'novi2_' + uniq]) assert.match(m.params.text, new RegExp(n));
  n0 = calls.length;
  await tgMsg(900002, '/korisnici');
  assert.match((await tgCall(x => x.method === 'sendMessage' && x.params.chat_id === 900002, n0, 'korisnici igrac')).params.text, /Ne znam tu naredbu/);
  console.log('Telegram novi korisnici + /korisnici ok');
  a.ws.close(); p.ws.close(); q.ws.close(); q2.ws.close();
}

(async () => {
  await unit();
  await server();
  console.log('SVE OK');
  fake.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
