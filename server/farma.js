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
 *   farmaFeed { id, i: [] }    → kao farmaWater, ali hraniš gladne životinje svojom hranom
 *   farmaRaid { id, k }        → farmaVisit (+ msg/err) + farma; vlasniku farma + farmaNote (i Telegram)
 *   farmaTrade { id, give, gc, want, wc } → farma (ponuda u f.tout); primatelju farma + note (i Telegram)
 *   farmaTradeAns { from, tid, yes }     → farma obojici (razmjena ili odbijeno)
 *   farmaTradeCancel { tid }             → farma (ponuda povučena)
 */
'use strict';
const F = require('../public/farma.js');

// samo za testove: ubrzava vrijeme na imanju (BRK_FARMA_SCALE=60 → minuta traje sekundu)
const SCALE = +process.env.BRK_FARMA_SCALE || 1;
const T0 = Date.now();
const now = () => SCALE === 1 ? Date.now() : Math.round(T0 + (Date.now() - T0) * SCALE);
const MSGS = new Set(['farmaOpen', 'farmaAct', 'farmaFriends', 'farmaVisit', 'farmaWater', 'farmaGift', 'farmaTop', 'farmaRaid', 'farmaFeed', 'farmaTrade', 'farmaTradeAns', 'farmaTradeCancel']);

function create({ store, ACC, send, toUser, userRow, newImgs, day, tg, pushAccount, isAdmin }) {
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
    const { help, gift, tg: _tg, ...rest } = f;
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
    const out = { type: 'farmaTop', top, me: mi >= 10 ? row(all[mi], mi) : null, players: all.length, imgs: newImgs(c, top.map(x => x.av)) };
    // admin vidi sve koji imaju imanje (i prazna, npr. napravljena samo otvaranjem)
    if (isAdmin && isAdmin(u)) {
      out.all = [];
      for (const [k, f] of store.docs) if (k.startsWith('farma:')) { const x = ACC.user(+k.slice(6)); if (x) out.all.push({ name: x.name || x.uname, uname: x.uname, lv: f.lv, xp: f.xp, h: f.st ? f.st.h : 0, at: f.at || 0 }); }
      out.all.sort((a, b) => b.xp - a.xp || a.uname.localeCompare(b.uname));
    }
    return out;
  }

  // tuđe imanje: samo ako ga susjed već ima (posjet ne smije nikome napraviti Stanciju)
  function theirs(fid) { const f = get(fid); if (f && F.migrate(f)) save(fid, f); return f; }
  function visitMsg(u, fid) {
    const ff = theirs(fid), fu = ACC.user(fid);
    const me = mine(u.id);
    return { type: 'farmaVisit', id: fid, name: fu ? nameOf(fu) : '?', f: F.publicView(ff), now: now(), left: F.helpLeft(me, fid, day()), raid: F.raidCheck(ff, fid, me, u.id, now(), day()) };
  }

  /** obradi poruku; vraća true ako je bila za Stanciju */
  function message(m, c, ws, u) {
    if (!MSGS.has(m.type)) return false;
    if (!u) return true;
    if (flood(c)) return true;
    const err = msg => send(ws, { type: 'farmaErr', msg });
    switch (m.type) {
      case 'farmaOpen': {
        const f = mine(u.id); F.tick(f, now()); F.tradeClean(f, now()); seen(f);
        const notes = [];
        // nagrada za razine unatrag (prijedlog #39): razlika novih i starih nagrada za već prijeđene razine
        if (!f.lvr) {
          f.lvr = 1;
          if (f.lv > 1) {
            let c = 0; for (let L = 2; L <= f.lv; L++) c += F.lvCoins(L) - 20 * L;
            f.c += c;
            const dk = ACC.addDuk(u, (F.LEVEL_DUK - F.LEVEL_DUK_OLD) * (f.lv - 1), F.NAME + ': nagrada za razine unatrag');
            notes.push(`🎉 Nagrada za tvojih ${f.lv - 1} razina unatrag: +${c} 🪙` + (dk ? ` i +${dk} dukata` : '') + '!');
            if (dk && pushAccount) pushAccount(u.id);
          }
        }
        // dnevni bonus kad prvi put u danu otvoriš imanje
        const d = day();
        if (f.dly !== d) { f.dly = d; const c = F.DAILY(f.lv); f.c += c; notes.push(`🌅 Dobro jutro! Dnevni bonus: +${c} 🪙`); }
        save(u.id, f);
        send(ws, view(u.id, f, notes.length ? { msg: notes.join(' ') } : null));
        return true;
      }
      case 'farmaAct': {
        const f = mine(u.id), a = m.a && typeof m.a === 'object' ? m.a : {};
        const t = now();
        F.tick(f, t);
        const res = F.act(f, a, t);
        if (res.err) { send(ws, view(u.id, f, { err: res.err })); return true; }
        F.tick(f, t);
        seen(f); save(u.id, f);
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
        if (!get(fid)) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        send(ws, visitMsg(u, fid));
        return true;
      }
      case 'farmaWater': {
        const fid = Math.floor(+m.id);
        if (!friendsOk(u, fid) || !ACC.user(fid)) { err('Zalijevati možeš samo kod prijatelja.'); return true; }
        const owner = theirs(fid), me = mine(u.id);
        if (!owner) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.water(owner, fid, me, u.id, nameOf(u), Array.isArray(m.i) ? m.i.slice(0, 40) : [m.i], now(), day());
        if (res.err) { send(ws, Object.assign(visitMsg(u, fid), { err: res.err })); return true; }
        save(fid, owner); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(visitMsg(u, fid), { msg: `💧 Zalio/la si ${res.n} ${res.n === 1 ? 'polje' : 'polja'}: +${res.n * F.HELP_PAY.c} 🪙` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        push(fid, { note: `💧 ${nameOf(u)} ti je zalio/la ${res.n} ${res.n === 1 ? 'polje' : 'polja'} na Stanciji.` });
        return true;
      }
      case 'farmaFeed': {
        const fid = Math.floor(+m.id);
        if (!friendsOk(u, fid) || !ACC.user(fid)) { err('Hraniti možeš samo kod prijatelja.'); return true; }
        const owner = theirs(fid), me = mine(u.id);
        if (!owner) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.feedFor(owner, fid, me, u.id, nameOf(u), Array.isArray(m.i) ? m.i.slice(0, 20) : [m.i], now(), day());
        if (res.err) { send(ws, Object.assign(visitMsg(u, fid), { err: res.err })); return true; }
        save(fid, owner); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(visitMsg(u, fid), { msg: `🌾 Nahranio/la si ${res.n} ${res.n === 1 ? 'životinju' : 'životinje'}: +${res.n * 2 * F.HELP_PAY.c} 🪙` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        push(fid, { note: `🌾 ${nameOf(u)} ti je nahranio/la ${res.n} ${res.n === 1 ? 'životinju' : 'životinje'} na Stanciji.` });
        return true;
      }
      case 'farmaRaid': {
        const fid = Math.floor(+m.id), fu = ACC.user(fid);
        if (!friendsOk(u, fid) || !fu) { err('Nepodopštine samo susjedima (prijateljima).'); return true; }
        const vic = theirs(fid), me = mine(u.id), k = String(m.k), R = F.RAIDS[k];
        if (!vic) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.raid(vic, fid, me, u.id, nameOf(u), k, now(), day());
        if (res.err) { send(ws, Object.assign(visitMsg(u, fid), { err: res.err })); return true; }
        save(fid, vic); save(u.id, me);
        const G = res.wall ? { e: '🧱', n: `Obrambeni zid (razina ${res.wall})` } : res.straza ? { e: '🛡️', n: 'Seoska straža' } : (res.guard && F.DECOS[res.guard]) || { e: '🛡', n: 'Zaštita' };
        const what = res.blocked ? `${G.e} ${G.n} je otjerao/la: ${R.e} ${R.n.toLowerCase()}!` : `${R.e} ${R.n}: ${res.txt}.`;
        send(ws, Object.assign(visitMsg(u, fid), { msg: (res.blocked ? `Ups, ne ide! ${what} (−${R.c} 🪙)` : `😈 ${what}${res.lootTxt ? ` Plijen čeka u darovima 🎁: ${res.lootTxt}.` : ''} (−${R.c} 🪙)`) }));
        toUser(u.id, view(u.id, me));
        const fix = [res.n ? 'očisti polja' : '', res.bl && res.bl.length ? 'popravi radionice' : '', res.run ? 'nahrani životinje' : ''].filter(Boolean).join(', ');
        const note = res.blocked ? `🛡 ${nameOf(u)} ti je poslao/la nepodopštinu, ali ${G.n.toLowerCase()} ju je otjerao/la!` : `😈 ${nameOf(u)}: ${what}` + (fix ? ` Sad ${fix}. Zaštiti se ukrasima i zidom!` : ' Zaštiti se ukrasima i zidom!');
        push(fid, { note });
        if (tg && tg.can && tg.can(fu) && !tg.active(fid)) tg.send(fu, '🌾 <b>Stancija</b>: ' + note.replace(/[<>&]/g, ''));
        return true;
      }
      case 'farmaTrade': {
        const fid = Math.floor(+m.id), fu = ACC.user(fid);
        if (!friendsOk(u, fid) || !fu) { err('Mijenjati možeš samo s prijateljima.'); return true; }
        const to = theirs(fid), me = mine(u.id);
        if (!to) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.tradeOffer(me, u.id, nameOf(u), to, fid, nameOf(fu), m, now(), day());
        if (res.err) { send(ws, view(u.id, me, { err: res.err })); return true; }
        save(fid, to); save(u.id, me);
        toUser(u.id, view(u.id, me, { msg: `🔄 Ponuda je poslana susjedu ${nameOf(fu)}.` }));
        const T = res.offer, note = `🔄 ${nameOf(u)} ti nudi razmjenu na Stanciji: ${F.tradeTxt(T.give, T.gc)} za ${F.tradeTxt(T.want, T.wc)}. Pogledaj u Susjedima.`;
        push(fid, { note });
        if (tg && tg.can && tg.can(fu) && !tg.active(fid)) tg.send(fu, '🌾 <b>Stancija</b>: ' + note.replace(/[<>&]/g, ''));
        return true;
      }
      case 'farmaTradeAns': {
        const fid = Math.floor(+m.from), fu = ACC.user(fid), me = mine(u.id), from = fu ? theirs(fid) : null;
        const res = F.tradeAnswer(me, u.id, from, fid, String(m.tid), !!m.yes, now(), day());
        if (res.err && !res.gone) { send(ws, view(u.id, me, { err: res.err })); return true; }
        save(u.id, me); if (from) save(fid, from);
        if (res.gone) { send(ws, view(u.id, me, { err: res.err })); if (from) push(fid); return true; }
        const T = res.T;
        toUser(u.id, view(u.id, me, { msg: res.no ? '🔄 Ponuda je odbijena.' : `🔄 Razmjena gotova: dobio/la si ${F.tradeTxt(T.give, T.gc)}.`, got: res.no ? null : T.give }));
        if (from) push(fid, { note: res.no ? `🔄 ${nameOf(u)} je odbio/la tvoju ponudu za razmjenu.` : `🔄 ${nameOf(u)} je prihvatio/la razmjenu: dobio/la si ${F.tradeTxt(T.want, T.wc)}.` });
        return true;
      }
      case 'farmaTradeCancel': {
        const me = mine(u.id), T0 = (me.tout || []).find(x => x.id === String(m.tid));
        const to = T0 ? theirs(T0.to) : null;
        const res = F.tradeCancel(me, u.id, to, String(m.tid));
        if (res.err) { send(ws, view(u.id, me, { err: res.err })); return true; }
        save(u.id, me); if (to) { save(T0.to, to); push(T0.to); }
        toUser(u.id, view(u.id, me, { msg: '🔄 Ponuda je povučena.' }));
        return true;
      }
      case 'farmaGift': {
        const fid = Math.floor(+m.id), fu = ACC.user(fid);
        if (!friendsOk(u, fid) || !fu) { err('Darove možeš slati samo prijateljima.'); return true; }
        const to = theirs(fid), me = mine(u.id);
        if (!to) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.gift(me, u.id, nameOf(u), to, fid, now(), day());
        if (res.err) { err(res.err); return true; }
        save(fid, to); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(friendsMsg(u), { msg: `🎁 Dar je poslan susjedu ${nameOf(fu)}.` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        const note = `🎁 ${nameOf(u)} ti je poslao/la dar na Stanciji!`;
        push(fid, { note });
        if (tg && tg.can && tg.can(fu) && !tg.active(fid)) tg.send(fu, '🌾 <b>Stancija</b>: ' + note.replace(/[<>&]/g, ''));
        return true;
      }
    }
    return true;
  }

  // ---------- Telegram: "gotovo je, dođi skupiti" ----------
  // f.tg = { s: zadnji put na imanju, a: zadnja obavijest }. Javlja se samo za ono što je postalo gotovo nakon
  // zadnjeg posjeta i zadnje obavijesti, najviše jednom u TG_GAP, i ne noću (22–8 h po Zagrebu).
  const TG_GAP = 2 * 60 * 60 * 1000;
  const seen = f => { (f.tg || (f.tg = {})).s = now(); };
  // sve što je sad spremno: [{ e, n, at }] (at = kad je postalo spremno)
  function readyItems(f, t) {
    const out = [];
    f.plots.forEach(p => { if (F.plotState(p, t) === 'ready') out.push({ k: 'p', it: F.CROPS[p.c].it || p.c, at: F.readyAt(p) }); });
    f.trees.forEach(x => { if (x && t >= F.treeReady(x)) out.push({ k: 't', at: F.treeReady(x) }); });
    f.pens.forEach(x => { const r = x && F.penReady(x); if (r && t >= r) out.push({ k: 'a', at: r }); });
    for (const b in f.bld) if (!f.bld[b].br) f.bld[b].q.forEach(j => { if (t >= j.e) out.push({ k: 'b', at: j.e }); });
    return out;
  }
  const hourZg = () => { try { return +new Date().toLocaleString('en-GB', { timeZone: 'Europe/Zagreb', hour: '2-digit', hour12: false }) % 24; } catch { return new Date().getUTCHours() + 1; } };
  function tgText(items) {
    const crops = {};
    let tr = 0, an = 0, bl = 0;
    for (const x of items) if (x.k === 'p') crops[x.it] = (crops[x.it] || 0) + 1; else if (x.k === 't') tr++; else if (x.k === 'a') an++; else bl++;
    const lines = [];
    const cs = Object.keys(crops).map(k => { const I = F.ITEMS[k] || { e: '🌱', n: k }; return `${I.e} ${I.n} ×${crops[k]}`; });
    if (cs.length) lines.push('Zrelo za berbu: ' + cs.join(', '));
    if (tr) lines.push(`🌳 Plodovi na stablima: ${tr}`);
    if (an) lines.push(`🐄 Životinje imaju što dati: ${an}`);
    if (bl) lines.push(`🏭 Gotovo u radionicama: ${bl}`);
    return '🌾 <b>Stancija</b>: nešto je gotovo i čeka da ga skupiš!\n' + lines.join('\n');
  }
  /** jednom u minuti (server/index.js): obavijesti na Telegram; vraća broj poslanih */
  function tgSweep() {
    if (!tg || !tg.can) return 0;
    const t = now(), h = tg.hour ? tg.hour() : hourZg();
    if (h >= 22 || h < 8) return 0;
    let sent = 0;
    for (const [k, f] of store.docs) {
      if (!k.startsWith('farma:') || !f || !f.plots) continue;
      const uid = +k.slice(6), u = ACC.user(uid);
      if (!u || !tg.can(u) || tg.active(uid)) continue;
      const st = f.tg || {};
      if (st.a && t - st.a < TG_GAP) continue;
      const since = Math.max(st.s || 0, st.a || 0);
      const items = readyItems(f, t);
      if (!items.some(x => x.at > since)) continue;
      f.tg = Object.assign({}, st, { a: t });
      save(uid, f);
      tg.send(u, tgText(items));
      sent++;
    }
    return sent;
  }

  /** kratki sažetak za izbornik i profil */
  function summary(uid) {
    const f = get(uid);
    if (!f) return null;
    const t = now();
    const ready = f.plots.filter(p => F.plotState(p, t) === 'ready').length
      + f.trees.filter(x => x && t >= F.treeReady(x)).length
      + f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length
      + Object.values(f.bld).reduce((a, b) => a + (b.br ? 0 : b.q.filter(j => t >= j.e).length), 0);
    return { lv: f.lv, xp: f.xp, c: f.c, ready, box: f.box.length, h: f.st.h, o: f.st.o };
  }

  return { message, summary, tgSweep, readyItems, MSGS, get, now };
}

module.exports = { create, MSGS };
