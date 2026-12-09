// Telegram: povezivanje računa, poruke i pozivi u Telegram kad igrač nije na stranici, odgovor iz Telegrama.
// Umjesto pravog Telegrama radi lažni API server (TELEGRAM_API). Pokreni: node test/telegram.js
'use strict';
const assert = require('assert');
const http = require('http');
const WebSocket = require('ws');

// lažni Telegram Bot API: pamti pozive, svaka poslana poruka dobije novi message_id
const calls = [];
let mid = 1000;
const fake = http.createServer((req, res) => {
  let b = '';
  req.on('data', d => b += d);
  req.on('end', () => {
    const method = req.url.split('/').pop();
    const params = JSON.parse(b || '{}');
    calls.push({ method, params, token: req.url.split('/')[1] });
    const result = method === 'getMe' ? { id: 1, is_bot: true, username: 'proba_bot' } : method === 'sendMessage' ? { message_id: ++mid, chat: { id: params.chat_id } } : true;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, result }));
  });
});

function client(port, name) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [], pos: 0 };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); if (m.type === 'account') c.acc = m; c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(t), c.pos = c.msgs.length, res(m), true) : false);
  });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name }); r(); }));
  return c;
}
const uniq = 't' + Date.now().toString(36).slice(-6);
const wait = ms => new Promise(r => setTimeout(r, ms));
const sent = (f, from) => calls.slice(from || 0).filter(x => x.method === 'sendMessage' && (!f || f(x.params)));
async function tgCall(f, from, what) {
  for (let i = 0; i < 80; i++) { const x = calls.slice(from || 0).find(f); if (x) return x; await wait(50); }
  throw new Error('Telegram poziv nije stigao: ' + what);
}

(async () => {
  // bez tokena: Telegram ne postoji
  const Tg = require('../server/telegram.js');
  const off = Tg.create({ acc: {} }, {});
  assert.strictEqual(off.on, false); assert.strictEqual(off.view({}), null); assert.strictEqual(off.linkFor({ id: 1 }), null);
  assert.strictEqual(off.canDm({ tg: { chat: 1 } }), false);
  console.log('bez tokena isključeno ok');

  await new Promise(r => fake.listen(0, r));
  process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01';
  if (!process.env.DATABASE_URL) process.env.BRK_DATA_FILE = ':memory:';
  process.env.TELEGRAM_BOT_TOKEN = '123456:proba-token-za-testove-xyz';
  process.env.TELEGRAM_API = 'http://127.0.0.1:' + fake.address().port;
  process.env.APP_URL = 'https://igre.primjer.hr';
  const server = require('../server/index.js');
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const port = server.address().port;
  const TG = server.telegram;

  // kod pokretanja: getMe + webhook s tajnom
  const hook = await tgCall(x => x.method === 'setWebhook', 0, 'setWebhook');
  assert.strictEqual(hook.params.url, 'https://igre.primjer.hr/api/telegram');
  assert.strictEqual(hook.params.secret_token, TG.secret);
  assert.strictEqual(hook.token, 'bot123456:proba-token-za-testove-xyz');
  assert.strictEqual(TG.bot, 'proba_bot');
  console.log('webhook ok');

  let upd = 1;
  const post = (body, secret) => new Promise((res, rej) => {
    const data = JSON.stringify(body);
    const req = http.request({ port, path: '/api/telegram', method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret === undefined ? TG.secret : secret } }, r => { r.resume(); r.on('end', () => res(r.statusCode)); });
    req.on('error', rej); req.end(data);
  });
  const tgMsg = (chat, text, extra) => post({ update_id: upd++, message: Object.assign({ message_id: upd + 5000, chat: { id: chat, type: 'private' }, from: { id: chat, is_bot: false, first_name: 'Bruno', username: 'bruno_tg' }, text }, extra || {}) });

  // webhook bez prave tajne se odbije
  assert.strictEqual(await post({ update_id: 1 }, 'kriva'), 401);
  assert.strictEqual(await post({ update_id: 1 }, ''), 401);
  console.log('tajna webhooka ok');

  const a = client(port, 'Ana'), b = client(port, 'Bruno');
  await Promise.all([a.open, b.open]);
  const reg = async (c, u) => { c.send({ type: 'register', agree: true, uname: u, pass: 'tajna123' }); await c.until(m => m.type === 'auth'); await c.until(m => m.type === 'account' && m.user); };
  await reg(a, 'ana_' + uniq); await reg(b, 'bruno_' + uniq);
  const idA = a.acc.user.id, idB = b.acc.user.id;
  assert.deepStrictEqual(b.acc.tg, { avail: true, on: false, bot: 'proba_bot' });
  a.send({ type: 'friendAdd', uname: 'bruno_' + uniq });
  await b.until(m => m.type === 'account' && m.friends.some(f => f.id === idA && f.status === 'in'));
  b.send({ type: 'friendAccept', id: idA });
  await a.until(m => m.type === 'account' && m.friends.some(f => f.id === idB && f.status === 'ok' && f.tg === false));

  // povezivanje: jednokratna poveznica → /start <kod>
  b.send({ type: 'tgLink' });
  const link = await b.until(m => m.type === 'tgLink');
  const code = /^https:\/\/t\.me\/proba_bot\?start=([\w-]+)$/.exec(link.url)[1];
  const CHAT = 777001;
  let n0 = calls.length;
  await tgMsg(CHAT, '/start nepostojeci');
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'istekla')).params.text, /istekla/);
  n0 = calls.length;
  await tgMsg(CHAT, '/start ' + code);
  const lb = await b.until(m => m.type === 'account' && m.tg && m.tg.on);
  assert.deepStrictEqual(lb.tg, { avail: true, on: true, name: '@bruno_tg', dm: true, inv: true, fm: true });
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'povezano')).params.text, /Povezano s računom <b>bruno_/);
  await a.until(m => m.type === 'account' && m.friends.some(f => f.id === idB && f.tg === true), 'prijatelj vidi da ga se može pozvati');
  // isti kod ne radi dvaput
  n0 = calls.length;
  await tgMsg(CHAT + 1, '/start ' + code);
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'kod iskorišten')).params.text, /istekla/);
  // chat id se ne smije vidjeti na stranici
  assert.ok(!JSON.stringify(b.msgs).includes(String(CHAT)), 'chat id ne ide klijentu');
  assert.ok(!JSON.stringify(a.msgs).includes(String(CHAT)));
  console.log('povezivanje ok');

  // Bruno je na stranici: poruka ne ide u Telegram
  n0 = calls.length;
  a.send({ type: 'dmSend', id: idB, text: 'bok, tu si?' });
  await b.until(m => m.type === 'dmMsg' && m.msg.t === 'bok, tu si?');
  await wait(300);
  assert.strictEqual(sent(null, n0).length, 0, 'aktivan na stranici: bez Telegrama');

  // stranica u pozadini: poruka stiže i u Telegram, s gumbom za razgovor
  b.send({ type: 'vis', hidden: true });
  await wait(600);
  n0 = calls.length;
  a.send({ type: 'dmSend', id: idB, text: 'igramo <b>briškulu</b>?' });
  const note = (await tgCall(x => x.method === 'sendMessage', n0, 'dm u telegram')).params;
  assert.strictEqual(note.chat_id, CHAT);
  assert.match(note.text, /💬 <b>Ana<\/b> <i>\(ana_/);
  assert.match(note.text, /igramo &lt;b&gt;briškulu&lt;\/b&gt;\?/, 'tekst je escapean');
  assert.strictEqual(note.parse_mode, 'HTML');
  assert.strictEqual(note.reply_markup.inline_keyboard[0][0].url, 'https://igre.primjer.hr/?dm=ana_' + uniq);
  const noteId = mid;
  console.log('poruka u Telegram ok');

  // odgovor (Reply) iz Telegrama stiže Ani kao Brunova poruka
  await wait(550);
  n0 = calls.length;
  await tgMsg(CHAT, 'Može, za 5 min!', { reply_to_message: { message_id: noteId } });
  const back = await a.until(m => m.type === 'dmMsg' && m.with === idB && m.msg.t === 'Može, za 5 min!');
  assert.strictEqual(back.msg.f, idB); assert.strictEqual(back.from, 'Bruno');
  await b.until(m => m.type === 'dmMsg' && m.with === idA && m.msg.t === 'Može, za 5 min!', 'i Brunovi uređaji vide svoju poruku');
  const react = await tgCall(x => x.method === 'setMessageReaction', n0, 'reakcija');
  assert.strictEqual(react.params.reaction[0].emoji, '👍');
  // poruka bez Reply ide onome tko je zadnji pisao
  n0 = calls.length;
  await tgMsg(CHAT, 'evo me');
  await a.until(m => m.type === 'dmMsg' && m.msg.t === 'evo me' && m.msg.f === idB);
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'poslano')).params.text, /Poslano: <b>Ana<\/b>/);
  // Reply na nepoznatu poruku
  n0 = calls.length;
  await tgMsg(CHAT, 'kome ovo?', { reply_to_message: { message_id: 5 } });
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'nepoznato')).params.text, /Ne znam kome/);
  // Telegram ponovi isti update (npr. kad se server budi): obradi se samo jednom
  const dup = { update_id: 99999, message: { message_id: 1, chat: { id: CHAT, type: 'private' }, from: { id: CHAT, first_name: 'B' }, text: 'jednom' } };
  await post(dup); await post(dup);
  await a.until(m => m.type === 'dmMsg' && m.msg.t === 'jednom');
  await wait(400);
  assert.strictEqual(a.msgs.filter(m => m.type === 'dmMsg' && m.msg.t === 'jednom').length, 1, 'bez duplikata');
  // nepovezan chat ne može slati
  n0 = calls.length;
  await tgMsg(555, 'bok');
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'nepovezan')).params.text, /Prvo poveži račun/);
  console.log('odgovor iz Telegrama ok');

  // isključene poruke: ništa u Telegram
  b.send({ type: 'tgSet', dm: false });
  await b.until(m => m.type === 'account' && m.tg && m.tg.dm === false);
  n0 = calls.length;
  await wait(550);
  a.send({ type: 'dmSend', id: idB, text: 'tišina' });
  await b.until(m => m.type === 'dmMsg' && m.msg.t === 'tišina');
  await wait(300);
  assert.strictEqual(sent(null, n0).length, 0, 'poruke isključene');
  console.log('isključivanje poruka ok');

  // poziv na partiju: Bruno nije na stranici (zatvorio ju je) → poziv stiže u Telegram
  b.ws.close();
  await wait(400);
  a.send({ type: 'create', mode: 4, kind: 'treseta', low: true, turnTime: 0 });
  const room = await a.until(m => m.type === 'room' && m.code);
  n0 = calls.length;
  a.send({ type: 'invite', id: idB });
  assert.match((await a.until(m => m.type === 'info')).msg, /preko Telegrama: Bruno/);
  const inv = (await tgCall(x => x.method === 'sendMessage', n0, 'poziv')).params;
  assert.strictEqual(inv.chat_id, CHAT);
  assert.match(inv.text, /🎮 <b>Ana<\/b> te zove na partiju!\nTrešeta · Chi fa meno · Parovi · soba <b>/);
  assert.strictEqual(inv.reply_markup.inline_keyboard[0][0].url, 'https://igre.primjer.hr/?soba=' + room.code);
  console.log('poziv u Telegram ok');

  // pozivi isključeni → offline prijatelja se ne može pozvati
  const b2 = client(port, 'Bruno');
  await b2.open;
  b2.send({ type: 'login', uname: 'bruno_' + uniq, pass: 'tajna123' });
  await b2.until(m => m.type === 'account' && m.user);
  b2.send({ type: 'tgSet', inv: false });
  await a.until(m => m.type === 'account' && m.friends.some(f => f.id === idB && f.tg === false));
  b2.ws.close();
  await wait(1600);
  a.send({ type: 'invite', id: idB });
  assert.match((await a.until(m => m.type === 'error')).msg, /nije online/);
  console.log('isključeni pozivi ok');

  // /odspoji iz Telegrama
  n0 = calls.length;
  await tgMsg(CHAT, '/odspoji');
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'odspojeno')).params.text, /odspojen/);
  await wait(200);
  assert.strictEqual(server.accounts.user(idB).tg, undefined);
  n0 = calls.length;
  await tgMsg(CHAT, 'još netko?');
  assert.match((await tgCall(x => x.method === 'sendMessage', n0, 'nakon odspajanja')).params.text, /Prvo poveži račun/);
  console.log('odspajanje ok');

  console.log('SVE OK');
  a.ws.close();
  fake.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
