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
 *   farmaVb { k: 'trazi'|'gusari'|'osveta'|'susjed', id? } → farmaScout { id, name, kind, f (njegov otok), loot } (v2.40 izviđanje)
 *   farmaBurza                           → farmaBurza { p, h, ev, next, now } (v2.47 burza, cijene iste za sve)
 *   farmaBurzaTrade { k, n }             → farma (+ msg/err) + farmaBurza; n > 0 kupnja, n < 0 prodaja
 *   farmaKripto                          → farmaKripto { c: { valuta: { p, h, g, up } }, ev, next, now } (v2.58 izmišljene valute)
 *   farmaKriptoTrade { k, n, p }         → farma (+ msg/err) + farmaKripto; p = cijena koju je igrač vidio, mora biti trenutna
 *   farmaKlan { k: 'my'|'list'|'create'|'join'|'leave'|'kick'|'chat'|'give', ... } → farmaKlan { my, list } (v2.48 klanovi)
 *   farmaArena { id }                    → farmaVisit (+ msg/err) + farma; vlasniku farma + note (v2.52 gost na priredbi u Areni)
 *   farmaAttack { nuke? }                → farmaBattleGo { army, g (posada), n, T, dt } (v2.50 bitka uživo počinje; napad se odmah broji)
 *   farmaDeploy { d: [[tik, vojnik, x×10, y×10]] } → (ništa) spuštanja vojnika tijekom bitke
 *   farmaAttackEnd { T }                 → farmaBattle { res, coins, items, du } + farma; branitelju farma + note (i Telegram).
 *                                          Ako veza ode prije kraja, bitka se odigra do kraja sa spuštenim vojnicima.
 */
'use strict';
const F = require('../public/farma.js');
const cut = require('./cut.js');

// samo za testove: ubrzava vrijeme na imanju (BRK_FARMA_SCALE=60 → minuta traje sekundu)
const SCALE = +process.env.BRK_FARMA_SCALE || 1;
const T0 = Date.now();
const now = () => SCALE === 1 ? Date.now() : Math.round(T0 + (Date.now() - T0) * SCALE);
const MSGS = new Set(['farmaOpen', 'farmaAct', 'farmaFriends', 'farmaVisit', 'farmaWater', 'farmaGift', 'farmaTop', 'farmaRaid', 'farmaFeed', 'farmaTrade', 'farmaTradeAns', 'farmaTradeCancel', 'farmaVb', 'farmaAttack', 'farmaDeploy', 'farmaAttackEnd', 'farmaBurza', 'farmaBurzaTrade', 'farmaKripto', 'farmaKriptoTrade', 'farmaKlan', 'farmaArena']);

function create({ store, ACC, send, toUser, userRow, newImgs, day, tg, pushAccount, isAdmin }) {
  const key = uid => 'farma:' + uid;
  // sigurnost: novčići moraju biti broj; da neka greška ne napravi NaN (s NaN svaka kupnja "uspije"), vrati zadnje ispravno stanje
  const goodC = new Map();
  const get = uid => { const f = store.get(key(uid)) || null; if (f && Number.isFinite(f.c) && !goodC.has(uid)) goodC.set(uid, f.c); return f; };
  const save = (uid, f) => {
    if (!Number.isFinite(f.c)) { console.error('stancija: neispravni novčići kod', uid, f.c); f.c = goodC.get(uid) || 0; }
    else goodC.set(uid, f.c);
    store.put(key(uid), f);
  };
  function mine(uid) {
    let f = get(uid);
    if (!f) { f = F.newFarm(now()); F.tick(f, now()); save(uid, f); }
    else if (F.migrate(f)) save(uid, f); // imanje iz prve verzije dobije kartu
    return f;
  }
  const nameOf = u => u.name || u.uname;
  // 📈 burza: jedno stanje za sve igrače (ključ bez 'farma:' da ga ne broje ljestvice), cijene se računaju unatrag kad netko pogleda
  const BZ_KEY = 'stburza';
  function burza() {
    const t = now(), st = F.BURZA.step;
    let B = store.get(BZ_KEY), ch = false;
    if (!B || !B.p) { B = F.burzaNew(t); ch = true; }
    for (const k in F.BURZA.s) if (!B.p[k]) { B.p[k] = F.BURZA.s[k].b; B.h[k] = [B.p[k]]; ch = true; } // nova tvrtka u starom stanju
    let n = Math.floor((t - B.t) / st);
    if (n > F.BURZA.hist) { B.t = t - F.BURZA.hist * st; n = F.BURZA.hist; } // dugo nitko nije gledao: dovoljno je zadnjih hist koraka
    for (let i = 0; i < n; i++) { B.t += st; F.burzaStep(B); ch = true; }
    if (ch) store.put(BZ_KEY, B);
    return B;
  }
  // 💠 kripto: isto kao burza, u svom ključu
  const KR_KEY = 'stkripto';
  function kripto() {
    const t = now(), S = F.KRIPTO;
    let K = store.get(KR_KEY), ch = false;
    if (!K || !K.c) { K = F.kriptoNew(t); ch = true; }
    if (F.kriptoFix(K)) ch = true;
    let n = Math.floor((t - K.t) / S.step);
    if (n > S.hist) { K.t = t - S.hist * S.step; n = S.hist; }
    for (let i = 0; i < n; i++) { K.t += S.step; F.kriptoStep(K); ch = true; }
    if (ch) store.put(KR_KEY, K);
    return K;
  }
  const kriptoMsg = () => { const K = kripto(); return { type: 'farmaKripto', c: K.c, ev: K.ev, next: K.t + F.KRIPTO.step, now: now() }; };
  // 🛡️ klanovi: stklan:<id> = { id, n, e, o (vođa), m: [uid], at, kasa, log: [{ t, x }], ch: [{ t, u, x }] }
  const KK = id => 'stklan:' + id;
  const klanGet = id => (id && store.get(KK(id))) || null;
  function myKlan(uid, f) {
    const K = f && f.kl ? klanGet(f.kl) : null;
    if (f && f.kl && (!K || !K.m.includes(uid))) { f.kl = 0; save(uid, f); return null; } // klan je raspušten ili si izbačen/a
    return K;
  }
  const klanLog = (K, x) => { (K.log || (K.log = [])).unshift({ t: now(), x }); if (K.log.length > F.KLAN.logMax) K.log.length = F.KLAN.logMax; };
  const klanScore = K => K.m.reduce((a, id) => { const f = get(id); return a + (f && f.vb ? f.vb.u || 0 : 0); }, 0);
  function klanView(K, uid) {
    const mem = K.m.map(id => { const x = ACC.user(id), f = get(id); return { id, name: x ? nameOf(x) : '?', lv: f ? f.lv : 0, u: f && f.vb ? f.vb.u || 0 : 0, tv: f && f.vb ? f.vb.l : 0, o: id === K.o ? 1 : 0, pl: F.klanPayLeft(f, day()) }; }).sort((a, b) => b.o - a.o || b.u - a.u);
    return { id: K.id, n: K.n, e: K.e, o: K.o, me: uid, at: K.at, kasa: K.kasa || 0, score: mem.reduce((a, x) => a + x.u, 0), m: mem, log: K.log || [], ch: K.ch || [] };
  }
  function klanList() {
    const out = [];
    for (const [k, K] of store.docs) if (k.startsWith('stklan:') && K && K.m && K.m.length) out.push({ id: K.id, n: K.n, e: K.e, nm: K.m.length, score: klanScore(K) });
    out.sort((a, b) => b.score - a.score || b.nm - a.nm);
    return out.slice(0, 40);
  }
  const klanMsg = (uid, f, extra) => { const K = myKlan(uid, f); return Object.assign({ type: 'farmaKlan', my: K ? klanView(K, uid) : null, list: K ? null : klanList() }, extra || {}); };
  // svim članovima koji su na vezi: novo stanje klana
  const klanPush = K => { for (const id of K.m) toUser(id, klanMsg(id, get(id))); };
  const burzaMsg = () => { const B = burza(); return { type: 'farmaBurza', p: B.p, h: B.h, ev: B.ev, next: B.t + F.BURZA.step, now: now() }; };
  const friendsOk = (u, fid) => u.friends && u.friends[fid] === 'ok';
  // poruka s mojim imanjem (sve osim polja help/gift koja služe samo serveru)
  function view(uid, f, extra) {
    const d = day();
    const { help, gift, tg: _tg, ...rest } = f;
    if (rest.isk) { const { h: _h, ...isk } = rest.isk; isk.left = _h.a.filter(q => q.c.some(p => isk.g[p] == null)).length; rest.isk = isk; } // što je još pod zemljom igrač ne smije saznati
    return Object.assign({ type: 'farma', f: rest, now: now(), day: d, giftsToday: gift && gift.d === d ? gift.to.length : 0 }, extra || {});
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
      list.push({ id: +fid, lv: ff.lv, xp: ff.xp, w: Math.min(left, F.waterable(ff, t).length), left, gift: !gifted, nm: ff.nm || '', ev: ff.ar && ff.ar.ev && t < ff.ar.ev.e && !(ff.ar.ev.v || []).includes(u.id) ? ff.ar.ev.k : 0 });
    }
    return { type: 'farmaFriends', list };
  }

  function topMsg(c, u) {
    const all = [];
    for (const [k, f] of store.docs) if (k.startsWith('farma:') && f.xp > 0) all.push([+k.slice(6), f]);
    all.sort((a, b) => b[1].lv - a[1].lv || F.xpAll(b[1]) - F.xpAll(a[1]) || a[0] - b[0]);
    const row = ([uid, f], i) => { const x = ACC.user(uid); return x ? Object.assign({ rank: i + 1, lv: f.lv, xp: F.xpAll(f), me: uid === u.id }, userRow(x)) : null; };
    const top = all.slice(0, 10).map(row).filter(Boolean);
    const mi = all.findIndex(([uid]) => uid === u.id);
    const out = { type: 'farmaTop', top, me: mi >= 10 ? row(all[mi], mi) : null, players: all.length, imgs: newImgs(c, top.map(x => x.av)) };
    // admin vidi sve koji imaju imanje (i prazna, npr. napravljena samo otvaranjem)
    if (isAdmin && isAdmin(u)) {
      out.all = [];
      for (const [k, f] of store.docs) if (k.startsWith('farma:')) { const x = ACC.user(+k.slice(6)); if (x) out.all.push({ name: x.name || x.uname, uname: x.uname, lv: f.lv, xp: F.xpAll(f), h: f.st ? f.st.h : 0, at: f.at || 0 }); }
      out.all.sort((a, b) => b.lv - a.lv || b.xp - a.xp || a.uname.localeCompare(b.uname));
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

  // ---------- ⚔️ v2.40: izviđanje i napad na tvrđave ----------
  // gusarsko gnijezdo izgleda kao pravo imanje (prazan glavni otok s palmama, a na Školjiću tvrđava)
  function npcView(vb) {
    const d = [];
    for (let i = 0; i < 14; i++) d.push([i % 3 ? 'palma' : 'cempres', 2 + (i * 5) % 9, 2 + (i * 7) % 9]);
    return { lv: 0, xp: 0, hl: 0, gcd: {}, zid: 0, skl: 0, bun: 0, luk: 0, ups: [], plots: [], trees: [], pens: [], land: 12, i2: 10, sel: null, pos: { p: [], t: [], a: [], b: {}, d, h: null }, vb: F.vbPublic(vb), bld: {} };
  }
  /** protivnik za "Traži": ima tvrđavu, nije pod štitom, sličnog ugleda i razine tvrđave */
  function findFoe(u, me, skip) {
    const t = now(), d = day(), all = [];
    for (const [k, f] of store.docs) {
      if (!k.startsWith('farma:') || !f || !f.vb) continue;
      const fid = +k.slice(6);
      if (fid === u.id || fid === skip || !ACC.user(fid)) continue;
      F.vbTick(f, t);
      if (F.vbCheck(f, fid, me, u.id, t, d)) continue;
      const dl = Math.abs(f.vb.l - me.vb.l);
      if (dl > 1) continue;
      all.push([fid, f, Math.abs((f.vb.u || 0) - (me.vb.u || 0)) + 120 * dl + Math.random() * 60]);
    }
    all.sort((a, b) => a[2] - b[2]);
    const pick = all.slice(0, 4);
    return pick.length ? pick[Math.floor(Math.random() * pick.length)] : null;
  }
  function scoutMsg(c, u, me, fid, f, kind) {
    const fu = ACC.user(fid);
    c.vbS = { id: fid, t: Date.now(), kind };
    return { type: 'farmaScout', id: fid, name: fu ? nameOf(fu) : '?', kind, f: F.publicView(f), loot: F.lootMax(f, me), now: now() };
  }

  // ⚔️ v2.50 bitka uživo: preglednik javlja spuštanja vojnika, server na kraju ponovi bitku i podijeli plijen
  const DEP_LATE = 60, DEP_AHEAD = 20, DEP_MAX = 400; // tikovi (6 s kašnjenja mreže, 2 s unaprijed), najviše spuštanja
  // sigurnost: jedan igrač = jedna bitka; inače bi s više kartica istom vojskom odjednom napao više tvrđava (uid → veza)
  const inBattle = new Map();
  /** završi bitku veze c (kraj, odlazak ili nova bitka); T = do kojeg tika (bez T: do kraja vremena) */
  function finish(c, T) {
    const A = c.vbA; if (!A) return;
    c.vbA = null;
    if (inBattle.get(A.uid) === c) inBattle.delete(A.uid);
    const u = ACC.user(A.uid); if (!u) return;
    const me = mine(A.uid), t = now();
    if (A.P.npc) {
      const res = F.attackNpcEnd(me, A.P, t, A.dep, T);
      save(A.uid, me);
      const lv = levelReward(u, me, res.lvUp);
      if (!A.gone) send(A.ws, { type: 'farmaBattle', name: A.name, npc: 1, res: res.res, coins: res.coins, items: {}, du: 0, xp: res.xp });
      toUser(A.uid, view(A.uid, me, lv ? { msg: lv } : null));
      return;
    }
    const fid = A.id, fu = ACC.user(fid), vic = fu ? theirs(fid) : null;
    if (!vic || !vic.vb) { // branitelja više nema: vojska se samo vrati kući
      if (!A.gone) send(A.ws, { type: 'farmaErr', msg: 'Toga igrača više nema.' });
      return;
    }
    const res = F.attackEnd(vic, fid, nameOf(fu), me, A.uid, nameOf(u), t, A.P, A.dep, T);
    save(fid, vic); save(A.uid, me);
    const lv = levelReward(u, me, res.lvUp);
    if (!A.gone) send(A.ws, { type: 'farmaBattle', name: nameOf(fu), id: fid, nk: res.res.nk ? 1 : 0, res: res.res, coins: res.coins, items: res.items, du: res.du, xp: res.xp });
    toUser(A.uid, view(A.uid, me, lv ? { msg: lv } : null));
    const R = res.res, stars = '⭐'.repeat(R.z) || 'bez zvjezdica';
    const lootTxt = [res.coins ? res.coins + ' 🪙' : '', ...Object.keys(res.items).map(it => `${res.items[it]} ${F.ITEMS[it].e}`)].filter(Boolean).join(', ');
    const note = R.z ? `${R.nk ? '☢️ ' + nameOf(u) + ' je ispalio/la NUKLEARKU i' : '⚔️ ' + nameOf(u) + ' je'} napao/la tvoju tvrđavu na Školjiću: srušeno ${R.pct} % (${stars})${lootTxt ? `, oteto: ${lootTxt}` : ''}. Pogledaj izvještaj i osveti se!`
      : `🛡 ${nameOf(u)} je napao/la tvoju tvrđavu, ali obrana je izdržala (${R.pct} %)!${res.defPay ? ` Nagrada za obranu: +${res.defPay} 🪙.` : ''}`;
    push(fid, { note });
    if (tg && tg.can && tg.can(fu) && !tg.active(fid)) tg.send(fu, '🌾 <b>Stancija</b>: ' + note.replace(/[<>&]/g, ''));
  }
  /** veza je otišla (zatvorena ili odjava): nedovršena bitka se odigra do kraja s onim što je spušteno */
  function leave(c) { if (c && c.vbA) { const A = c.vbA; A.gone = true; try { finish(c); } catch (e) { console.error('stancija bitka:', e.message); } } }

  /** obradi poruku; vraća true ako je bila za Stanciju */
  function message(m, c, ws, u) {
    if (!MSGS.has(m.type)) return false;
    if (!u) return true;
    if (flood(c)) return true;
    // bitka koja predugo traje (preglednik je zapeo): odigraj je do kraja
    if (c.vbA && Date.now() - c.vbA.t0 > (F.BK.T * F.BK.dt + 30) * 1000) finish(c);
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
      case 'farmaBurza': send(ws, burzaMsg()); return true;
      case 'farmaKripto': send(ws, kriptoMsg()); return true;
      case 'farmaKlan': {
        const me = mine(u.id), K = myKlan(u.id, me), KL = F.KLAN, k = m.k;
        if (k === 'my' || k === 'list') { send(ws, klanMsg(u.id, me)); return true; }
        if (k === 'create') {
          if (K) { err('Već si u klanu.'); return true; }
          if (me.lv < KL.lv) { err(`Klan možeš osnovati od razine ${KL.lv}.`); return true; }
          const n = cut(F.klanName(m.n), KL.nameMax);
          if (n.length < 3) { err('Ime klana treba imati barem 3 znaka.'); return true; }
          for (const [kk, X] of store.docs) if (kk.startsWith('stklan:') && X && X.m && X.m.length && X.n.toLowerCase() === n.toLowerCase()) { err('Klan s tim imenom već postoji.'); return true; }
          if (me.c < KL.c) { err(`Za osnivanje klana treba ${KL.c} 🪙.`); return true; }
          const seq = (store.get('stklanseq') || 0) + 1; store.put('stklanseq', seq);
          const N = { id: seq, n, e: KL.e.includes(m.e) ? m.e : KL.e[0], o: u.id, m: [u.id], at: now(), kasa: 0, log: [], ch: [] };
          klanLog(N, `${nameOf(u)} je osnovao/la klan`);
          me.c -= KL.c; me.kl = seq; save(u.id, me); store.put(KK(seq), N);
          send(ws, view(u.id, me, { msg: `${N.e} Klan „${n}” je osnovan!` })); send(ws, klanMsg(u.id, me));
          return true;
        }
        if (k === 'join') {
          if (K) { err('Već si u klanu. Prvo izađi iz njega.'); return true; }
          if (me.lv < KL.lv) { err(`U klan možeš od razine ${KL.lv}.`); return true; }
          const J = klanGet(+m.id);
          if (!J || !J.m || !J.m.length) { err('Toga klana više nema.'); return true; }
          if (J.m.length >= KL.max) { err(`Klan je pun (najviše ${KL.max} članova).`); return true; }
          J.m.push(u.id); klanLog(J, `${nameOf(u)} se pridružio/la`); store.put(KK(J.id), J);
          me.kl = J.id; save(u.id, me);
          send(ws, view(u.id, me, { msg: `${J.e} Sad si u klanu „${J.n}”!` })); klanPush(J);
          return true;
        }
        if (!K) { send(ws, klanMsg(u.id, me, { err: 'Nisi u klanu.' })); return true; }
        if (k === 'leave') {
          K.m = K.m.filter(id => id !== u.id); me.kl = 0; save(u.id, me);
          if (!K.m.length) store.put(KK(K.id), Object.assign(K, { m: [], ch: [], log: [] })); // prazan klan nestaje s ljestvice
          else { if (K.o === u.id) { K.o = K.m[0]; const x = ACC.user(K.o); klanLog(K, `${nameOf(u)} je otišao/la, novi vođa je ${x ? nameOf(x) : '?'}`); } else klanLog(K, `${nameOf(u)} je izašao/la iz klana`); store.put(KK(K.id), K); klanPush(K); }
          send(ws, view(u.id, me, { msg: 'Izašao/la si iz klana.' })); send(ws, klanMsg(u.id, me));
          return true;
        }
        if (k === 'kick') {
          const id = +m.id;
          if (K.o !== u.id) { err('Samo vođa klana može izbaciti člana.'); return true; }
          if (id === u.id || !K.m.includes(id)) { err('Nepoznat član.'); return true; }
          K.m = K.m.filter(x => x !== id); const x = ACC.user(id); klanLog(K, `${x ? nameOf(x) : '?'} je izbačen/a iz klana`); store.put(KK(K.id), K);
          const fo = get(id); if (fo && fo.kl === K.id) { fo.kl = 0; save(id, fo); toUser(id, klanMsg(id, fo)); push(id, { note: `🛡️ Izbačen/a si iz klana „${K.n}”.` }); }
          klanPush(K);
          return true;
        }
        if (k === 'chat') {
          const x = cut(String(m.x == null ? '' : m.x).replace(/[\u0000-\u001f]/g, ' ').trim(), KL.txtMax);
          if (!x) return true;
          (K.ch || (K.ch = [])).push({ t: now(), u: u.id, n: nameOf(u), x }); if (K.ch.length > KL.chat) K.ch.splice(0, K.ch.length - KL.chat);
          store.put(KK(K.id), K); klanPush(K);
          return true;
        }
        if (k === 'give') {
          const c = Math.floor(+m.c);
          if (!Number.isFinite(c) || c < 1 || c > 1e6) { err('Neispravan iznos.'); return true; }
          if (me.c < c) { err('Nemaš toliko novčića.'); return true; }
          me.c -= c; K.kasa = (K.kasa || 0) + c; klanLog(K, `${nameOf(u)} je uplatio/la ${c} 🪙 u blagajnu`); store.put(KK(K.id), K); save(u.id, me);
          send(ws, view(u.id, me, { msg: `💰 Uplaćeno ${c} 🪙 u blagajnu klana.` })); klanPush(K);
          return true;
        }
        if (k === 'pay') { // vođa dijeli iz blagajne članu
          const id = +m.id, c = Math.floor(+m.c);
          if (K.o !== u.id) { err('Samo vođa dijeli iz blagajne.'); return true; }
          if (!K.m.includes(id) || !Number.isFinite(c) || c < 1 || c > (K.kasa || 0)) { err('Neispravan iznos ili član.'); return true; }
          const fo = get(id); if (!fo) { err('Taj član nema imanje.'); return true; }
          const left = F.klanPayLeft(fo, day());
          if (c > left) { err(left ? `Taj član danas može dobiti još najviše ${left} 🪙 (dnevno ${KL.payDay} 🪙).` : `Taj član je danas već dobio ${KL.payDay} 🪙 iz blagajne. Pokušaj sutra.`); return true; }
          fo.kp = { d: day(), c: KL.payDay - left + c };
          K.kasa -= c; fo.c += c; save(id, fo); const x = ACC.user(id); klanLog(K, `Vođa je dao/la ${c} 🪙 članu ${x ? nameOf(x) : '?'}`); store.put(KK(K.id), K);
          toUser(id, view(id, fo, { note: `💰 Vođa klana ti je dao/la ${c} 🪙 iz blagajne.` })); klanPush(K);
          return true;
        }
        err('Nepoznato.'); return true;
      }
      case 'farmaBurzaTrade': {
        const me = mine(u.id), B = burza(), k = typeof m.k === 'string' ? m.k : '';
        const r = F.burzaTrade(me, k, m.n, B.p[k]);
        if (r.err) { err(r.err); return true; }
        save(u.id, me);
        send(ws, view(u.id, me, { msg: r.msg })); send(ws, burzaMsg());
        return true;
      }
      case 'farmaKriptoTrade': {
        const me = mine(u.id), r = F.kriptoTrade(me, m.k, m.n, kripto(), m.p, day());
        if (r.err) { if (r.stale) send(ws, kriptoMsg()); err(r.err); return true; }
        save(u.id, me);
        send(ws, view(u.id, me, { msg: r.msg })); send(ws, kriptoMsg());
        return true;
      }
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
      case 'farmaArena': { // 🎭 dođi na priredbu u Areni prijatelja
        const fid = Math.floor(+m.id), fu = ACC.user(fid);
        if (!friendsOk(u, fid) || !fu) { err('Na priredbe možeš samo prijateljima.'); return true; }
        const owner = theirs(fid), me = mine(u.id);
        if (!owner) { err('Ovaj prijatelj još nema Stanciju.'); return true; }
        const res = F.arenaVisit(owner, fid, me, u.id, nameOf(u), now(), day());
        if (res.err) { send(ws, Object.assign(visitMsg(u, fid), { err: res.err })); return true; }
        save(fid, owner); save(u.id, me);
        const lv = levelReward(u, me, res.lvUp);
        send(ws, Object.assign(visitMsg(u, fid), { msg: `${res.E.e} ${res.E.n}: odlična zabava! +${res.c} 🪙` + (lv ? ' ' + lv : '') }));
        toUser(u.id, view(u.id, me));
        push(fid, { note: `${res.E.e} ${nameOf(u)} je došao/la na tvoju priredbu u Areni!` });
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
      case 'farmaVb': {
        if (c.vbA) finish(c);
        const me = mine(u.id), t = now(), d = day(), k = String(m.k);
        F.vbTick(me, t);
        if (!me.vb) { err('Prvo izgradi tvrđavu na Školjiću.'); return true; }
        if (!F.armyCount(me.vb)) { err('Nemaš vojske. Obuči vojnike u tvrđavi.'); return true; }
        if (k === 'gusari') {
          const D = F.vbDay(me.vb, d);
          if (D.g >= F.VB.gusari) { err(`Gusare možeš napasti ${F.VB.gusari} puta na dan. Dođi sutra!`); return true; }
          const vb = F.npcBase(me.vb.l);
          c.vbS = { npc: vb, t: Date.now(), kind: 'gusari' };
          save(u.id, me);
          send(ws, { type: 'farmaScout', id: 0, name: 'Gusarsko gnijezdo', kind: 'gusari', f: npcView(vb), loot: F.npcCoins(vb.l, 100), now: t });
          return true;
        }
        if (k === 'trazi') {
          const fee = F.VB.find * me.vb.l;
          if (me.c < fee) { err(`Traženje protivnika košta ${fee} 🪙.`); return true; }
          const D = F.vbDay(me.vb, d);
          if (D.n >= F.VB.perDay) { err(`Danas si već napao/la ${F.VB.perDay} puta. Vojska se odmara do sutra.`); return true; }
          const hit = findFoe(u, me, c.vbS && c.vbS.id);
          if (!hit) { err('Trenutno nema slobodne tvrđave za napad (svi su pod štitom ili daleko jači/slabiji). Probaj gusare 🏴‍☠️ ili pokušaj kasnije.'); return true; }
          me.c -= fee; save(u.id, me);
          toUser(u.id, view(u.id, me));
          send(ws, scoutMsg(c, u, me, hit[0], hit[1], 'trazi'));
          return true;
        }
        const fid = Math.floor(+m.id), f = fid ? theirs(fid) : null;
        if (!f || !ACC.user(fid)) { err('Toga igrača više nema.'); return true; }
        let osveta = false;
        if (k === 'osveta') {
          const r0 = (me.vb.rp || []).find(r => !r.a && r.id === fid && !r.rv && t - r.t < F.VB.osveta);
          if (!r0) { err('Za osvetu je prekasno (ili si se već osvetio/la).'); return true; }
          osveta = true;
        } else if (k === 'susjed') {
          if (!friendsOk(u, fid)) { err('Napasti možeš samo prijatelja ili protivnika kojeg pronađeš.'); return true; }
        } else { err('Krivo.'); return true; }
        F.vbTick(f, t);
        const why = F.vbCheck(f, fid, me, u.id, t, d, osveta);
        if (why) { err(why); return true; }
        send(ws, scoutMsg(c, u, me, fid, f, k));
        return true;
      }
      case 'farmaAttack': { // v2.50: početak bitke uživo
        if (c.vbA) finish(c); // stara bitka koja nije završena
        if (inBattle.has(u.id)) finish(inBattle.get(u.id)); // bitka u drugoj kartici ili na drugom uređaju: prvo se odigra do kraja
        const S = c.vbS, me = mine(u.id), t = now(), d = day();
        if (!S || Date.now() - S.t > F.VB.scout) { c.vbS = null; err('Izviđanje je isteklo. Potraži protivnika ponovno.'); return true; }
        c.vbS = null;
        let st, name, fid = 0;
        if (S.npc) { st = F.attackNpcStart(me, S.npc, t, d); name = 'Gusarsko gnijezdo'; }
        else {
          fid = S.id; const fu = ACC.user(fid), vic = fu ? theirs(fid) : null;
          if (!vic) { err('Toga igrača više nema.'); return true; }
          st = F.attackStart(vic, fid, me, u.id, t, d, S.kind === 'osveta', !!(m && m.nuke));
          if (st.ok) save(fid, vic);
          name = nameOf(fu);
        }
        if (st.err) { send(ws, view(u.id, me, { err: st.err })); return true; }
        save(u.id, me);
        const P = st.P;
        c.vbA = { uid: u.id, id: fid, name, P, t0: Date.now(), dep: [], n: 0, ws };
        inBattle.set(u.id, c);
        send(ws, { type: 'farmaBattleGo', name, id: fid, npc: S.npc ? 1 : 0, nk: P.nk ? 1 : 0, vb: F.vbPublic(P.snap), army: P.army, g: P.snap.tr || {}, n: P.n, T: F.BK.T, dt: F.BK.dt });
        toUser(u.id, view(u.id, me));
        return true;
      }
      case 'farmaDeploy': { // spuštanja vojnika: [[tik, vojnik, x×10, y×10], …]
        const A = c.vbA;
        if (!A || A.uid !== u.id || !Array.isArray(m.d)) return true;
        const el = (Date.now() - A.t0) / 1000 / F.BK.dt; // koliko tikova je prošlo na serveru
        for (const q of m.d.slice(0, 60)) {
          if (!Array.isArray(q) || q.length !== 4) continue;
          const tk = Math.floor(+q[0]), k = String(q[1]), x = Math.round(+q[2]), y = Math.round(+q[3]);
          if (!Number.isFinite(tk) || !Number.isFinite(x) || !Number.isFinite(y) || !Object.prototype.hasOwnProperty.call(F.TROOPS, k)) continue;
          // ne unatrag u prošlost (nema premotavanja bitke) i ne u budućnost
          if (tk < A.n || tk > F.BK.T || tk > el + DEP_AHEAD || tk < el - DEP_LATE) continue;
          if (A.dep.length >= DEP_MAX) break;
          A.dep.push([tk, k, x, y]); A.n = tk;
        }
        return true;
      }
      case 'farmaAttackEnd': {
        const A = c.vbA;
        if (!A || A.uid !== u.id) return true;
        const el = (Date.now() - A.t0) / 1000 / F.BK.dt;
        let T = Math.floor(+m.T); if (!Number.isFinite(T)) T = F.BK.T;
        T = Math.max(T, A.n, Math.floor(el - DEP_LATE)); // bitka ne može završiti prije nego što je stvarno trajala
        finish(c, T);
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
    if (f.br) f.br.v.forEach(b => { if (b && t >= b.e) out.push({ k: 'v', at: b.e }); });
    if (f.sf) for (const k in f.sf.z) { const Z = f.sf.z[k]; if (Z.b && t >= Z.b.e) out.push({ k: 's', at: Z.b.e }); }
    if (f.kam && f.kam.j && t >= f.kam.j.e) out.push({ k: 'q', at: f.kam.j.e });
    return out;
  }
  const hourZg = () => { try { return +new Date().toLocaleString('en-GB', { timeZone: 'Europe/Zagreb', hour: '2-digit', hour12: false }) % 24; } catch { return new Date().getUTCHours() + 1; } };
  function tgText(items) {
    const crops = {};
    let tr = 0, an = 0, bl = 0, br = 0, ml = 0, km = 0;
    for (const x of items) if (x.k === 'p') crops[x.it] = (crops[x.it] || 0) + 1; else if (x.k === 't') tr++; else if (x.k === 'a') an++; else if (x.k === 'v') br++; else if (x.k === 's') ml++; else if (x.k === 'q') km++; else bl++;
    const lines = [];
    const cs = Object.keys(crops).map(k => { const I = F.ITEMS[k] || { e: '🌱', n: k }; return `${I.e} ${I.n} ×${crops[k]}`; });
    if (cs.length) lines.push('Zrelo za berbu: ' + cs.join(', '));
    if (tr) lines.push(`🌳 Plodovi na stablima: ${tr}`);
    if (an) lines.push(`🐄 Životinje imaju što dati: ${an}`);
    if (bl) lines.push(`🏭 Gotovo u radionicama: ${bl}`);
    if (br) lines.push(`⛵ Brodovi su se vratili: ${br}`);
    if (ml) lines.push(`🍼 Mladunci u safari parku: ${ml}`);
    if (km) lines.push('⛏️ Smjena u kamenolomu je gotova');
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
      + Object.values(f.bld).reduce((a, b) => a + (b.br ? 0 : b.q.filter(j => t >= j.e).length), 0) + F.brodReady(f, t) + F.sfReady(f, t);
    return { lv: f.lv, xp: F.xpAll(f), c: f.c, ready, box: f.box.length, h: f.st.h, o: f.st.o };
  }

  return { message, summary, tgSweep, readyItems, MSGS, get, now, leave };
}

module.exports = { create, MSGS };
