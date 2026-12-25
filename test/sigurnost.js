// Sigurnost (provjera 12.12.2026.): poruke koje su prije rušile server ili varale ekonomiju.
// Pokreni: node test/sigurnost.js
'use strict';
process.env.PORT = 0; process.env.BRK_PACE_SCALE = '0.01';
process.env.BRK_DATA_FILE = ':memory:'; delete process.env.DATABASE_URL;
const assert = require('assert');
const WebSocket = require('ws');
const F = require('../public/farma.js');
const Shop = require('../public/shop.js');

{ // Stancija: ključevi kao "constructor" nisu usjev/predmet, novčići ostaju broj
  const t = 1e12;
  for (const a of [{ type: 'plant', c: 'constructor', i: [1] }, { type: 'sell', it: 'constructor', n: 1 }, { type: 'sell', it: '__proto__', n: 1 },
    { type: 'deco', k: 'toString', x: 5, y: 5 }, { type: 'make', r: 'constructor' }, { type: 'takeOut', b: 'constructor' },
    { type: 'unmake', b: 'constructor', j: 0 }, { type: 'move', what: 'b', i: 'constructor', x: 5, y: 5 }]) {
    const f = F.newFarm(t); f.lv = 30; f.plots[1] = {};
    const r = F.act(f, a, t);
    assert(r.err, 'odbijeno: ' + JSON.stringify(a));
    assert(Number.isFinite(f.c), 'novčići su broj');
  }
  const v = F.newFarm(t), at = F.newFarm(t); v.lv = at.lv = 30;
  assert(F.raid(v, 2, at, 1, 'x', 'constructor', t, 'd').err); assert(Number.isFinite(at.c));
  assert.strictEqual(Shop.BY_ID.constructor, undefined);
  console.log('stancija i trgovina: naslijeđeni ključevi odbijeni ok');
}

{ // Stancija (provjera 22.12.2026.): ista vojska ne može u više bitaka odjednom (više kartica), a prazan napad ne nosi nagradu
  const FS = require('../server/farma.js'), docs = new Map(), users = {}, out = [], I = F.ISLE;
  for (let i = 1; i <= 3; i++) users[i] = { id: i, uname: 'u' + i, friends: { 1: 'ok', 2: 'ok', 3: 'ok' } };
  const fm = FS.create({ store: { docs, get: k => docs.get(k), put: (k, v) => docs.set(k, v) }, ACC: { user: id => users[id], addDuk: () => 0 }, send: (ws, m) => out.push(m), toUser: () => {}, userRow: x => x, newImgs: () => ({}), day: () => 'd' });
  const t = fm.now(), farm = i => docs.get('farma:' + i);
  for (const i in users) {
    const f = F.newFarm(t); f.c = 100000; f.lv = 20; f.xp = F.xpAt(20); F.migrate(f);
    F.act(f, { type: 'isle' }, t); assert(F.act(f, { type: 'tvrdava', x: I.x + 3, y: I.y + 3 }, t).ok); f.vb.sh = 0; docs.set('farma:' + i, f);
  }
  farm(1).vb.l = 2; farm(1).vb.tr = { seljak: 6 };
  const k1 = {}, k2 = {}, say = (c, m) => { fm.message(m, c, null, users[1]); return out[out.length - 1]; };
  say(k1, { type: 'farmaVb', k: 'susjed', id: 2 }); say(k2, { type: 'farmaVb', k: 'susjed', id: 3 });
  const go = say(k1, { type: 'farmaAttack' }); assert.strictEqual(go.type, 'farmaBattleGo');
  say(k1, { type: 'farmaDeploy', d: F.bkAuto(Object.assign({}, go.vb, { tr: go.g }), { seljak: 4 }, go.n) });
  farm(2).vb.o = []; k1.vbA.P.snap = F.npcBase(5, () => 0.4); // jaka obrana: svi spušteni padnu
  const go2 = say(k2, { type: 'farmaAttack' });
  assert(!k1.vbA, 'prva bitka je završena prije druge');
  assert.strictEqual(go2.type, 'farmaBattleGo'); assert.deepStrictEqual(go2.army, { seljak: 2 }, 'u drugu bitku ide samo ono što je ostalo');
  const c3 = farm(3).c, u3 = farm(3).vb.u, xp = farm(1).xp; // druga bitka: nitko nije spušten
  say(k2, { type: 'farmaAttackEnd', T: F.BK.T });
  assert.strictEqual(farm(3).c, c3, 'prazan napad: branitelj bez nagrade'); assert.strictEqual(farm(3).vb.u, u3, 'i bez ugleda'); assert.strictEqual(farm(1).xp, xp, 'napadač bez iskustva');
  assert.deepStrictEqual(farm(1).vb.tr, { seljak: 2 });
  console.log('Stancija: jedna bitka odjednom, prazan napad bez nagrade ok');
}

{ // dugačak tekst iz poruke: pamti se samo kratka kopija, ne cijela poruka (provjera 25.12.2026.)
  const cut = require('../server/cut.js'), v8 = require('v8'), keep = [];
  assert.strictEqual(cut('čšž😀abc', 5), 'čšž😀');
  const m0 = v8.getHeapStatistics().used_heap_size;
  for (let i = 0; i < 400; i++) keep.push(cut(JSON.parse('"' + ' '.repeat(250000) + 'ime koje je dugo ' + i + '"').trim(), 20));
  v8.setFlagsFromString('--expose_gc'); require('vm').runInNewContext('gc')();
  assert(v8.getHeapStatistics().used_heap_size - m0 < 20e6, 'tekst ne drži cijelu poruku'); assert.strictEqual(keep.length, 400);
  // Stancija: luka mora biti tekst (['trst'] je davao drugu potražnju u luci)
  const t = 1.7e12, f = F.newFarm(t); f.lv = 40; f.xp = F.xpAt(40); f.c = 1e6; F.migrate(f); assert(F.act(f, { type: 'brijun' }, t).ok); f.inv.torta = 20;
  assert(F.act(f, { type: 'brod', to: ['trst'], cargo: { torta: 20 } }, t).ok); assert.strictEqual(f.br.v[0].to, 'trst');
  console.log('kratke kopije teksta i luka ok');
}

{ // prijava istječe nakon 30 dana bez korištenja, a korištenje je produžuje
  const S = require('../server/store.js').open({ url: '', file: ':memory:' });
  const A = require('../server/accounts.js').create(S);
  S.ready.then(() => {
    const crypto = require('crypto'), h = t => 'sess:' + crypto.createHash('sha256').update(t).digest('hex');
    const r = A.register('istek1', 'tajna123', {}, '127.0.0.1', 'x');
    assert(A.bySession(r.token), 'nova prijava vrijedi');
    S.get(h(r.token)).t = Date.now() - A.SESSION_TTL + 60e3; // skoro istekla
    assert(A.bySession(r.token), 'još vrijedi');
    S.get(h(r.token)).t = Date.now() - 2 * 864e5; // korištena prije 2 dana: produži
    A.bySession(r.token); assert(Date.now() - S.get(h(r.token)).t < 1000, 'korištenje produžuje prijavu');
    S.get(h(r.token)).t = Date.now() - A.SESSION_TTL - 1;
    assert.strictEqual(A.bySession(r.token), null, 'istekla prijava ne vrijedi');
    assert(!S.get(h(r.token)), 'istekla prijava je obrisana');
    console.log('prijava istječe nakon 30 dana ok');
  });
}

const server = require('../server/index.js');
function client(port, uname, auth) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, waiters: [], acc: null, last: {} };
  ws.on('message', d => {
    const m = JSON.parse(d);
    c.last[m.type] = m;
    if (m.type === 'account') c.acc = m.user;
    if (m.type === 'auth') c.sess = m.token;
    c.waiters = c.waiters.filter(w => !w(m));
  });
  c.send = m => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  c.until = (f, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms || 8000); c.waiters.push(m => f(m) ? (clearTimeout(t), res(m), true) : false); });
  c.open = new Promise(r => ws.on('open', () => {
    c.send({ type: 'hello', name: uname, auth });
    if (!auth) c.send({ type: 'register', uname, pass: 'tajna123', agree: true });
    c.until(m => m.type === 'account' && m.user).then(() => r());
  }));
  return c;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const alive = async port => { const g = client(port, 'zz' + Math.random().toString(36).slice(2, 8)); await g.open; g.ws.close(); };

server.on('listening', async () => {
  const port = server.address().port, id = Math.random().toString(36).slice(2, 7);
  try {
    // 1) poruka koja nije objekt (prije: cijeli server se srušio, i bez prijave)
    const raw = new WebSocket(`ws://localhost:${port}/ws`);
    await new Promise(r => raw.on('open', r));
    for (const x of ['null', '5', '"x"', '[]', '{"type":null}', '{}']) raw.send(x);
    await sleep(200); raw.close();
    await alive(port);
    console.log('neispravne poruke ne ruše server ok');

    // 2) prevelika poruka se ne prima (zatvara vezu)
    const big = new WebSocket(`ws://localhost:${port}/ws`);
    await new Promise(r => big.on('open', r));
    const closed = new Promise(r => big.on('close', r));
    big.send(JSON.stringify({ type: 'hello', name: 'x'.repeat(400 * 1024) }));
    await closed;
    await alive(port);
    console.log('prevelika poruka odbijena ok');

    // 3) trgovina: "constructor" nije predmet (prije: dukati NaN pa vraćeni na početno stanje)
    const a = client(port, 'sa' + id); await a.open;
    const d0 = a.acc.duk;
    a.send({ type: 'shopBuy', id: 'constructor' });
    await a.until(m => m.type === 'error');
    a.send({ type: 'account' }); await a.until(m => m.type === 'account' && m.user);
    assert.strictEqual(a.acc.duk, d0);

    // 4) Stancija preko servera: greške se ne šire, novčići ostaju
    a.send({ type: 'farmaOpen' }); const f0 = (await a.until(m => m.type === 'farma')).f;
    a.send({ type: 'farmaAct', a: { type: 'make', r: 'constructor' } });
    a.send({ type: 'farmaAct', a: { type: 'sell', it: 'constructor', n: 1 } });
    a.send({ type: 'farmaAct', a: { type: 'takeOut', b: 'constructor' } });
    await sleep(300);
    a.send({ type: 'farmaOpen' }); const f1 = (await a.until(m => m.type === 'farma')).f;
    assert.strictEqual(f1.c, f0.c, 'novčići nepromijenjeni');
    await alive(port);
    console.log('trgovina i Stancija preko servera ok');

    // 5) isti račun na oba mjesta (dvije kartice): ni pobjede ni dukati za "online"
    const b = client(port, 'sa' + id, a.sess); await b.open;
    a.send({ type: 'account' }); await a.until(m => m.type === 'account' && m.user);
    const d1 = a.acc.duk;
    for (let i = 0; i < 3; i++) {
      a.send({ type: 'create', kind: 'xo', mode: 2 }); const r = await a.until(m => m.type === 'room' && m.code);
      b.send({ type: 'join', code: r.code }); await b.until(m => m.type === 'room' && m.seats.every(Boolean));
      a.send({ type: 'start' }); await a.until(m => m.type === 'room' && m.game);
      b.send({ type: 'leave' }); await a.until(m => m.type === 'room' && m.game && m.game.phase === 'over');
      a.send({ type: 'leave' }); await sleep(50);
    }
    a.send({ type: 'account' }); await a.until(m => m.type === 'account' && m.user);
    assert.strictEqual(a.acc.duk, d1, 'bez dukata');
    assert(!(a.acc.stats.online && a.acc.stats.online.xo), 'bez online pobjeda');
    console.log('igra sam sa sobom se ne broji ok');

    // 7) HTTP put s nul-znakom (/%00) ne smije srušiti server (provjera 16.12.2026.)
    const http = require('http');
    const get = u => new Promise((ok, no) => http.get({ host: '127.0.0.1', port, path: u }, r => { r.resume(); r.on('end', () => ok(r.statusCode)); }).on('error', no));
    for (const u of ['/%00', '/index.html%00', '/%00/../server/index.js', '/..%2Fpublic%00x']) assert.strictEqual(await get(u), 400, 'nul-znak odbijen: ' + u);
    assert.strictEqual(await get('/health'), 200, 'server i dalje radi');
    assert.strictEqual(await get('/..%2Fpublic-x%2Fa.js'), 403, 'izlaz iz public mape odbijen');
    console.log('nul-znak u putu ne ruši server ok');

    // 8) (provjera 25.12.2026.) jedna veza koja se stalno predstavlja kao novi igrač: ne ostavlja lažne igrače, sobe ni memoriju
    const g8 = client(port, 'du' + id); await g8.open;
    const rooms0 = server.rooms.size, cl0 = server.clients.size;
    for (let i = 0; i < 20; i++) { g8.send({ type: 'create', kind: 'briskula', mode: 2 }); g8.send({ type: 'hello', name: 'x', auth: g8.sess }); }
    await g8.until(m => m.type === 'roomGone'); await sleep(300);
    assert.strictEqual(server.rooms.size, rooms0, 'napuštene sobe su zatvorene');
    assert.strictEqual(server.clients.size, cl0, 'stari igrači ove veze su uklonjeni');
    // 9) mjesto mora biti cijeli broj; jačina botova ne mijenja se usred partije (nagrada ovisi o njoj)
    g8.send({ type: 'create', kind: 'briskula', mode: 4 }); await g8.until(m => m.type === 'room');
    const r8 = [...server.rooms.values()].pop();
    g8.send({ type: 'seat', seat: 0.5 }); await sleep(100);
    assert(r8.seats[0] && !('0.5' in r8.seats), 'necijelo mjesto odbijeno');
    g8.send({ type: 'level', level: 'easy' }); g8.send({ type: 'start', fillBots: true }); await g8.until(m => m.type === 'room' && m.game);
    g8.send({ type: 'level', level: 'hard' }); await sleep(100);
    assert.strictEqual(r8.level, 'easy', 'jačina ostaje');
    // 10) kviz protiv botova: najviše 10 novih partija u 10 s
    let n8 = 0; const mk8 = server.rooms.set; server.rooms.set = function (k, v) { n8++; return mk8.call(this, k, v); };
    for (let i = 0; i < 30; i++) g8.send({ type: 'kvSolo', mode: 2 });
    await sleep(250); delete server.rooms.set;
    assert(n8 === 10, 'kviz partija u nizu: ' + n8);
    g8.ws.close();
    console.log('lažni igrači, mjesto, jačina i kviz u nizu ok');

    // 6) promjena lozinke odjavi druge uređaje
    const other = client(port, 'sa' + id, a.sess); await other.open; // "drugi uređaj" s istom prijavom
    const c2 = new WebSocket(`ws://localhost:${port}/ws`); // treća prijava, s lozinkom
    const t3 = { last: {} }; c2.on('message', d => { const m = JSON.parse(d); t3.last[m.type] = m; });
    await new Promise(r => c2.on('open', r));
    c2.send(JSON.stringify({ type: 'hello', name: 'x' })); c2.send(JSON.stringify({ type: 'login', uname: 'sa' + id, pass: 'tajna123' }));
    await sleep(300);
    const sess3 = t3.last.auth.token;
    a.send({ type: 'password', old: 'tajna123', pass: 'nova12345' });
    await a.until(m => m.type === 'info');
    await sleep(100);
    assert(t3.last.account && t3.last.account.user === null && t3.last.account.expired, 'druga prijava je odjavljena');
    assert.strictEqual(server.accounts.bySession(sess3), null, 'stara sesija ne vrijedi');
    assert(server.accounts.bySession(a.sess), 'ova prijava ostaje');
    console.log('promjena lozinke odjavljuje druge uređaje ok');

    console.log('sigurnost: sve ok');
    process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
