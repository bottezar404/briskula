/* Stancija (igra imanja) na serveru.
 * Imanje svakog igrača je dokument farma:<uid> u istoj pohrani kao računi (store.js → Postgres kad postoji DATABASE_URL).
 * Sve radnje i sve vrijeme (rast, životinje, radionice) računa server, preglednik samo prikazuje i šalje radnje.
 * Pravila su u public/farma.js.
 *
 * Poruke iz preglednika:
 *   farmaOpen                  → farma (moje imanje)
 *   farmaAct { a }             → farma (+ msg/err)
 *   farmaFriends               → farmaFriends { list: [{ id, lv, w (koliko polja mogu zaliti), left, gift }] }
 *   farmaVisit { id }          → farmaVisit { id, f (javni dio), left }
 *   farmaWater { id, i: [] }   → farmaVisit + farma (moja nagrada); vlasniku farma + farmaNote
 *   farmaGift { id }           → farmaFriends; vlasniku farmaNote
 *   farmaTop                   → farmaTop { top, me, players }
 */
'use strict';
const F = require('../public/farma.js');

// samo za testove: ubrzava vrijeme na imanju (BRK_FARMA_SCALE=60 → minuta traje sekundu)
const SCALE = +process.env.BRK_FARMA_SCALE || 1;
const T0 = Date.now();
const now = () => SCALE === 1 ? Date.now() : Math.round(T0 + (Date.now() - T0) * SCALE);
const MSGS = new Set(['farmaOpen', 'farmaAct', 'farmaFriends', 'farmaVisit', 'farmaWater', 'farmaGift', 'farmaTop']);

function create({ store, ACC, send, toUser, userRow, newImgs, day }) {
  const key = uid => 'farma:' + uid;
  const get = uid => store.get(key(uid)) || null;
  const save = (uid, f) => store.put(key(uid), f);
  function mine(uid) {
    let f = get(uid);
    if (!f) { f = F.newFarm(now()); F.tick(f, now()); save(uid, f); }
    else if (F.migrate(f)) save(uid, f); // imanje iz prve verzije dobije kartu
    return f;
  }
  const nameOf = u => u.name || u.uname;
  const friendsOk = (u, fid) => u.friends && u.friends[fid] === 'ok';
  // poruka s mojim imanjem (sve osim polja help/gift koja služe samo serveru)
  function view(uid, f, extra) {
    const d = day();
    const { help, gift, ...rest } = f;
    return Object.assign({ type: 'farma', f: rest, now: now(), giftsToday: gift && gift.d === d ? gift.to.length : 0 }, extra || {});
  }
  function levelReward(u, f, lvUp) {
    if (!lvUp) return '';
    const n = ACC.addDuk(u, F.LEVEL_DUK * lvUp, F.NAME + ': razina ' + f.lv);
    return `🎉 Nova razina ${f.lv}!` + (n ? ` +${n} dukata` : '');
  }
  // svi koji imaju otvorenu vezu dobiju novo stanje (npr. kad susjed zalije)
  function push(uid, extra) { const f = get(uid); if (f) toUser(uid, view(uid, f, extra)); }

  // ograničenje: najviše 40 radnji u 5 sekundi po vezi
  function flood(c) {
    const t = Date.now();
    if (!c.fmRate || t - c.fmRate.t > 5000) c.fmRate = { t, n: 0 };
    return ++c.fmRate.n > 40;
  }

  function friendsMsg(u) {
    const d = day(), me = mine(u.id), t = now();
    const list = [];
    for (const fid in u.friends || {}) {
      if (u.friends[fid] !== 'ok') continue;
      const ff = get(+fid);
      const gifted = me.gift && me.gift.d === d && me.gift.to.includes(+fid);
      if (!ff) { list.push({ id: +fid, lv: 0, w: 0, left: F.HELP_DAY, gift: false }); continue; }
      const left = F.helpLeft(me, +fid, d);
      list.push({ id: +fid, lv: ff.lv, xp: ff.xp, w: Math.min(left, F.waterable(ff, t).length), left, gift: !gifted });
    }
    return { type: 'farmaFriends', list };
  }

  function topMsg(c, u) {
    const all = [];
    for (const [k, f] of store.docs) if (k.startsWith('farma:') && f.xp > 0) all.push([+k.slice(6), f]);
    all.sort((a, b) => b[1].xp - a[1].xp || a[0] - b[0]);
    const row = ([uid, f], i) => { const x = ACC.user(uid); return x ? Object.assign({ rank: i + 1, lv: f.lv, xp: f.xp, me: uid === u.id }, userRow(x)) : null; };
    const top = all.slice(0, 10).map(row).filter(Boolean);
    const mi = all.findIndex(([uid]) => uid === u.id);
    return { type: 'farmaTop', top, me: mi >= 10 ? row(all[mi], mi) : null, players: all.length, imgs: newImgs(c, top.map(x => x.av)) };
  }

  function visitMsg(u, fid) {
    const ff = mine(fid), fu = ACC.user(fid);
    return { type: 'farmaVisit', id: fid, name: fu ? nameOf(fu) : '?', f: F.publicView(ff), now: now(), left: F.helpLeft(mine(u.id), fid, day()) };
  }

  /** obradi poruku; vraća true ako je bila za Stanciju */
  function message(m, c, ws, u) {
    if (!MSGS.has(m.type)) return false;
    if (!u) return true;
    if (flood(c)) return true;
    const err = msg => send(ws, { type: 'farmaErr', msg });
    switch (m.type) {
      case 'farmaOpen': {
        const f = mine(u.id); F.tick(f, now()); save(u.id, f);
        send(ws, view(u.id, f));
        return true;
      }
      case 'farmaAct': {
        const f = mine(u.id), a = m.a && typeof m.a === 'object' ? m.a : {};
        const t = now();
        F.tick(f, t);
        const res = F.act(f, a, t);
        if (res.err) { send(ws, view(u.id, f, { err: res.err })); return true; }
        F.tick(f, t);
        save(u.id, f);
        const lv = levelReward(u, f, res.lvUp);
        // isto stanje i na drugim uređajima istog igrača
        toUser(u.id, view(u.id, f, { msg: [lv, res.msg].filter(Boolean).join(' ') || null, got: res.got || null, lvUp: res.lvUp || 0 }));
        return true;
      }
      case 'farmaFriends': send(ws, friendsMsg(u)); return true;
      case 'farmaTop': send(ws, topMsg(c, u)); return true;
      case 'farmaVisit': {
        const fid = Math.floor(+m.id);
        if (!friendsOk(u, fid) || !ACC.user(fid)) { err('Posjetiti možeš samo imanja prijatelja.'); return true; }
        send(ws, visitMsg(u, fid));
        return true;
      }
      case 'farmaWater': {
        const fid = Math.floor(+m.id);
        if (!friendsOk(u, fid) || !ACC.user(fid)) { err('Zalijevati možeš samo kod prijatelja.'); return true; }
        const owner = mine(fid), me = mine(u.id);
        const res = F.water(owner, fid, me, u.id, nameOf(u), Array.isArray(m.i) ? m.i.slice(0, 40) : [m.i], now(), day());
        if (res.err) { send(ws, Object.assign(visitMsg(u, fid), { err: res.err })); return true; }
        save(fid, owner); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(visitMsg(u, fid), { msg: `💧 Zalio/la si ${res.n} ${res.n === 1 ? 'polje' : 'polja'}: +${res.n * F.HELP_PAY.c} 🪙` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        push(fid, { note: `💧 ${nameOf(u)} ti je zalio/la ${res.n} ${res.n === 1 ? 'polje' : 'polja'} na Stanciji.` });
        return true;
      }
      case 'farmaGift': {
        const fid = Math.floor(+m.id), fu = ACC.user(fid);
        if (!friendsOk(u, fid) || !fu) { err('Darove možeš slati samo prijateljima.'); return true; }
        const to = mine(fid), me = mine(u.id);
        const res = F.gift(me, u.id, nameOf(u), to, fid, now(), day());
        if (res.err) { err(res.err); return true; }
        save(fid, to); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(friendsMsg(u), { msg: `🎁 Dar je poslan susjedu ${nameOf(fu)}.` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        push(fid, { note: `🎁 ${nameOf(u)} ti je poslao/la dar na Stanciji!` });
        return true;
      }
    }
    return true;
  }

  /** kratki sažetak za izbornik i profil */
  function summary(uid) {
    const f = get(uid);
    if (!f) return null;
    const t = now();
    const ready = f.plots.filter(p => F.plotState(p, t) === 'ready').length
      + f.trees.filter(x => x && t >= F.treeReady(x)).length
      + f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length
      + Object.values(f.bld).reduce((a, b) => a + b.q.filter(j => t >= j.e).length, 0);
    return { lv: f.lv, xp: f.xp, c: f.c, ready, box: f.box.length, h: f.st.h, o: f.st.o };
  }

  return { message, summary, MSGS, get, now };
}

module.exports = { create, MSGS };
