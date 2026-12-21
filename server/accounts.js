/* Korisnički računi: registracija, prijava, profil, statistika i prijatelji.
 * Zapisi u pohrani (store.js):
 *   user:<id>   { id, uname, name, pass, av, img, stats, friends: { <id>: 'ok'|'out'|'in' }, created, seen,
 *                 chips, refills, chipsLast: { d, t, refill } }   (žetoni za poker; chips nema dok se prvi put ne igra)
 *                 duk, dukLast: { n, why, t }, dukDay: { d, bots, daily }, inv: [id predmeta], eq: { fr, bd, ti, tb, kb }
 *                 (dukati i trgovina, vidi public/shop.js; duk nema dok se prvi put ne zatraži)
 *                 terms: { v, at }   (koju verziju uvjeta korištenja je prihvatio pri registraciji i kada; 16+)
 *                 tg: { chat, name, dm, inv, at, map, last }   (povezani Telegram, vidi server/telegram.js)
 *   sess:<hash> { uid, t }   (hash = sha256 tokena; sam token zna samo preglednik; t = zadnje korištenje, istječe nakon 30 dana)
 *   dm:<a>:<b>  { seq, m: [{ id, f, t, at }], r: { <uid>: id zadnje pročitane } }   (a < b; direktne poruke među prijateljima)
 *   (poruke u dm i lobby mogu imati re: { emoji: [uid] } – emoji reakcije)
 *   lobby       { seq, m: [{ id, f, t, at, code? }] }   (grupni chat za sve, zadnjih LOBBY_KEEP poruka)
 *   kvDaily     { d, hist: [{ d, uid, pts }] }   (dnevna nagrada kviza: d = zadnji obračunati dan, hist = zadnjih 30 pobjednika)
 *   sug         { seq, m: [{ id, f, u, t, at, k?, h?, done?, dat?, dn?, dv?, ok? }], seen }   (k = vrsta, h = naslov;
 *                 dat/dn/dv = kada/bilješka/verzija rješenja, ok = autor je vidio da je riješeno)   (kutija za prijedloge; vidi je samo admin,
 *                 seen = id zadnjeg prijedloga koji je pročitao automatski pregled preko /api/prijedlozi)
 */
'use strict';
const crypto = require('crypto');
const Shop = require('../public/shop.js');
const Kriz = require('./krizaljka.js');

const UNAME_RE = /^[\p{L}\p{N}_.-]{3,20}$/u;
const HIST_MAX = 20;
const PASS_MIN = 6, PASS_MAX = 100, FRIENDS_MAX = 200;
const REACTS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const DM_KEEP = 200, LOBBY_KEEP = 100, SUG_KEEP = 500;
// žetoni za poker: svaki račun počinje s WALLET_START; partija pokera košta ulog (žetoni za stolom),
// a nakon partije se na račun vraća ono s čim je igrač završio. Tko padne ispod WALLET_MIN, dobije dopunu do WALLET_MIN.
const WALLET_START = 5000, WALLET_MIN = 1000; // koliko zadnjih poruka po razgovoru se čuva
// vrste igara u statistici
// mjeseci po zagrebačkom vremenu, npr. '2026-12'
const MONTH_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit' });
const monthKey = t => MONTH_FMT.format(new Date(t)).slice(0, 7);
const prevMonth = k => { const [y, m] = k.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
const SKOK_REPV = require('../public/skok.js').REPV;
const MAX_GAME_MS = 3 * 3600e3; // jedna partija se broji najviše 3 sata (npr. ostavljena otvorena)
const STAT_KEYS = ['briskula', 'briskula_meno', 'treseta', 'treseta_meno', 'poker', 'turnir', 'covjece', 'kviz', 'sah', 'niz', 'xo', 'ksp'];
const statKey = (kind, low) => kind === 'poker' || kind === 'turnir' || kind === 'covjece' || kind === 'kviz' || kind === 'sah' || kind === 'niz' || kind === 'xo' || kind === 'ksp' ? kind : (kind === 'treseta' ? 'treseta' : 'briskula') + (low ? '_meno' : '');

// datum po hrvatskom vremenu (dnevni bonus i granica za botove kreću u ponoć)
const today = () => { try { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zagreb' }); } catch { return new Date().toISOString().slice(0, 10); } };
// dnevna ljestvica: više bodova, kod istog broja prednost ima tko je do njih stigao prije
const kvDayCmp = val => (a, b) => val(b) - val(a) || (a.kviz.day.at || 0) - (b.kviz.day.at || 0) || a.id - b.id;
// križaljka: dan se može zadati za testove (BRK_KRIZ_DAY)
const krizDay = () => process.env.BRK_KRIZ_DAY || today();
const prevDay = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
// kazne u sekundama (provjera, otkriveno slovo) i bodovi: maxPts − 1 bod za svakih secPerPt sekundi, najmanje minPts
const KRIZ_RULES = { chk: 20, hint: 30, maxPts: 1000, minPts: 100, secPerPt: 3 };
// prijava (sesija) vrijedi SESSION_TTL od zadnjeg korištenja (BRK_SESSION_DAYS samo za testove/promjenu)
const SESSION_TTL = (+process.env.BRK_SESSION_DAYS > 0 ? +process.env.BRK_SESSION_DAYS : 30) * 864e5, SESSION_TOUCH = 864e5;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
function hashPass(pass) {
  const salt = crypto.randomBytes(16).toString('hex');
  return 's1:' + salt + ':' + crypto.scryptSync(pass, salt, 32).toString('hex');
}
function checkPass(pass, stored) {
  const [v, salt, h] = String(stored || '').split(':');
  if (v !== 's1' || !salt || !h) return false;
  const a = crypto.scryptSync(pass, salt, 32), b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function create(store) {
  const byName = new Map(); // uname (mala slova) -> id
  let nextId = 1;
  store.ready.then(() => {
    for (const [k, u] of store.docs) if (k.startsWith('user:')) { byName.set(u.uname.toLowerCase(), u.id); nextId = Math.max(nextId, u.id + 1); }
  });
  const user = id => store.get('user:' + id) || null;
  const save = u => store.put('user:' + u.id, u);
  const dmKey = (a, b) => 'dm:' + Math.min(a, b) + ':' + Math.max(a, b);
  const norm = s => String(s || '').normalize('NFC').trim();
  let kvTop = null; // popis korisnika s kviz bodovima (gradi se po potrebi)

  // istekle prijave se brišu iz baze jednom na sat
  setInterval(() => { if (!store.isReady()) return; const now = Date.now(); for (const [k, d] of store.docs) if (k.startsWith('sess:') && !(now - (d.t || 0) < SESSION_TTL)) store.del(k); }, 3600e3).unref();
  // snimka rekorda u Skakavcu (v2.49); stara verzija igre ili prošli mjesec = nema snimke
  function skokRep(uid, b) {
    const r = store.get('skokrep:' + uid + ':' + b);
    if (!r || r.v !== SKOK_REPV || (b === 'm' && r.k !== monthKey(Date.now()))) return null;
    return r;
  }
  function newSession(uid) {
    const token = crypto.randomBytes(24).toString('hex');
    store.put('sess:' + sha(token), { uid, t: Date.now() });
    return token;
  }

  // neuspjele prijave po IP adresi (zaštita od pogađanja lozinke)
  const fails = new Map();
  const FAIL_MAX = 10, FAIL_WIN = 10 * 60 * 1000;
  // i po računu (ključ "u:ime"): IP adresa se može mijenjati, pa jedan račun ne smije dobiti više od FAIL_USER pogrešnih lozinki u 10 minuta
  const FAIL_USER = 20;
  const blocked = (ip, max) => { const f = fails.get(ip); return f && Date.now() - f.t < FAIL_WIN && f.n >= (max || FAIL_MAX); };
  const failed = ip => { const f = fails.get(ip); if (!f || Date.now() - f.t > FAIL_WIN) fails.set(ip, { n: 1, t: Date.now() }); else f.n++; };
  // novi računi po IP adresi (zaštita od masovnog otvaranja lažnih računa); lokalno (testovi) bez ograničenja
  const regs = new Map();
  const REG_MAX = 10, REG_WIN = 60 * 60 * 1000;
  const local = ip => !ip || /^(::1|127\.|::ffff:127\.)/.test(ip);
  setInterval(() => { const now = Date.now(); for (const [k, f] of fails) if (now - f.t > FAIL_WIN) fails.delete(k); for (const [k, r] of regs) if (now - r.t > REG_WIN) regs.delete(k); }, 60000).unref();

  const api = {
    SESSION_TTL, ready: store.ready, isReady: store.isReady, kind: store.kind, flush: store.flush, STAT_KEYS, statKey, user, save,
    /** svi računi (npr. za Telegram: koji chat pripada kojem računu) */
    docs: () => { const a = []; for (const [k, u] of store.docs) if (k.startsWith('user:')) a.push(u); return a; },
    byUname: n => { const id = byName.get(norm(n).toLowerCase()); return id ? user(id) : null; },

    /** terms = datum uvjeta koje je igrač prihvatio (16+ i uvjeti korištenja), pamti se s vremenom pristanka */
    register(uname, pass, profile, ip, terms) {
      uname = norm(uname); pass = String(pass || '');
      if (!UNAME_RE.test(uname)) return { error: 'Korisničko ime: 3–20 slova ili brojki (smiju i _ . -).' };
      if (pass.length < PASS_MIN) return { error: `Lozinka mora imati barem ${PASS_MIN} znakova.` };
      if (pass.length > PASS_MAX) return { error: 'Lozinka je predugačka.' };
      if (blocked(ip)) return { error: 'Previše pokušaja, pokušaj ponovno za nekoliko minuta.' };
      if (byName.has(uname.toLowerCase())) { failed(ip); return { error: 'To korisničko ime je zauzeto.' }; }
      const rg = regs.get(ip);
      if (!local(ip) && rg && Date.now() - rg.t < REG_WIN && rg.n >= REG_MAX) return { error: 'S ove mreže je otvoreno previše novih računa. Pokušaj ponovno za sat vremena.' };
      if (!rg || Date.now() - rg.t >= REG_WIN) regs.set(ip, { n: 1, t: Date.now() }); else rg.n++;
      const p = profile || {};
      const u = {
        id: nextId++, uname, name: p.name || uname, pass: hashPass(pass),
        av: p.av || null, img: p.img || null,
        stats: { online: {}, bots: {} }, friends: {}, created: Date.now(), seen: Date.now(),
      };
      if (terms) u.terms = { v: terms, at: Date.now() };
      byName.set(uname.toLowerCase(), u.id);
      save(u);
      return { user: u, token: newSession(u.id) };
    },

    login(uname, pass, ip) {
      if (blocked(ip)) return { error: 'Previše pokušaja, pokušaj ponovno za nekoliko minuta.' };
      const u = api.byUname(uname);
      const uk = u && 'u:' + u.id;
      if (uk && blocked(uk, FAIL_USER)) return { error: 'Previše pogrešnih pokušaja za ovaj račun, pokušaj ponovno za nekoliko minuta.' };
      if (!u || !checkPass(String(pass || ''), u.pass)) { failed(ip); if (uk) failed(uk); return { error: 'Pogrešno korisničko ime ili lozinka.' }; }
      return { user: u, token: newSession(u.id) };
    },

    bySession(token) {
      if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return null;
      const k = 'sess:' + sha(token), s = store.get(k);
      if (!s) return null;
      // prijava istječe nakon SESSION_TTL bez korištenja; svaki dolazak je produžuje (zapis najviše jednom na dan)
      const now = Date.now();
      if (!(now - (s.t || 0) < SESSION_TTL)) { store.del(k); return null; }
      if (now - s.t > SESSION_TOUCH) { s.t = now; store.put(k, s); }
      return user(s.uid);
    },
    logout(token) { if (typeof token === 'string') store.del('sess:' + sha(token)); },

    changePass(u, oldPass, newPass, keep) {
      if (!checkPass(String(oldPass || ''), u.pass)) return { error: 'Stara lozinka nije točna.' };
      newPass = String(newPass || '');
      if (newPass.length < PASS_MIN || newPass.length > PASS_MAX) return { error: `Nova lozinka mora imati barem ${PASS_MIN} znakova.` };
      u.pass = hashPass(newPass); delete u.tempPass; save(u);
      // sve ostale prijave tog računa (drugi uređaji) se odjave, ostaje samo ova (keep = token ove prijave)
      const keepK = typeof keep === 'string' ? 'sess:' + sha(keep) : null;
      for (const [k, d] of store.docs) if (k.startsWith('sess:') && d.uid === u.id && k !== keepK) store.del(k);
      return {};
    },

    /** admin: nova privremena lozinka za korisnika (sve njegove prijave se odjave) */
    resetPass(u) {
      const A = 'abcdefghjkmnpqrstuvwxyz23456789';
      const temp = Array.from({ length: 8 }, () => A[crypto.randomInt(A.length)]).join('');
      u.pass = hashPass(temp); u.tempPass = true; save(u);
      for (const [k, d] of store.docs) if (k.startsWith('sess:') && d.uid === u.id) store.del(k);
      return temp;
    },

    // ---------- povijest partija (zadnjih HIST_MAX po igraču) ----------
    saveGame(doc, uids) {
      store.put('game:' + doc.id, Object.assign(doc, { uids }));
      for (const uid of new Set(uids.filter(Boolean))) {
        const u = user(uid);
        if (!u) continue;
        u.hist = [doc.id].concat(u.hist || []);
        const drop = u.hist.slice(HIST_MAX);
        u.hist = u.hist.slice(0, HIST_MAX);
        save(u);
        // stari zapis se briše kad ga više nitko nema u povijesti
        for (const id of drop) {
          const gd = store.get('game:' + id);
          if (!gd || !(gd.uids || []).some(x => { const o = user(x); return o && (o.hist || []).includes(id); })) store.del('game:' + id);
        }
      }
    },
    game: id => typeof id === 'string' && /^[a-z0-9]{4,20}$/.test(id) ? store.get('game:' + id) || null : null,
    /** kratki popis partija za prikaz */
    history(u) {
      return (u.hist || []).map(id => store.get('game:' + id)).filter(Boolean).map(d => {
        const me = d.uids.indexOf(u.id);
        return { id: d.id, t: d.t, kind: d.kind, low: d.low, mode: d.mode, tour: d.tour, players: d.players.map(p => p.name), me, res: d.result.draw ? 'd' : d.result.winners.includes(me) ? 'w' : 'l', forfeit: d.result.forfeit };
      });
    },

    /** profil (već provjeren u serveru): name, av ('eN' ili 'img'), img (data URL) */
    setProfile(u, p) {
      let ch = false;
      for (const k of ['name', 'av', 'img']) if (k in p && p[k] !== u[k]) { u[k] = p[k]; ch = true; }
      if (ch) save(u);
    },
    touch(u) { u.seen = Date.now(); save(u); },

    /** upiši odigranu partiju: section 'online' ili 'bots', res 'w' | 'l' | 'd', ms = trajanje partije */
    record(u, section, key, res, ms) {
      if (!STAT_KEYS.includes(key) || !['online', 'bots'].includes(section)) return;
      const sec = u.stats[section] || (u.stats[section] = {});
      const s = sec[key] || (sec[key] = { p: 0, w: 0, d: 0 });
      s.p++; if (res === 'w') s.w++; else if (res === 'd') s.d++;
      ms = Math.round(+ms || 0);
      if (ms > 0) s.t = (s.t || 0) + Math.min(ms, MAX_GAME_MS);
      save(u);
    },
    /** zbroj svih igara (online + botovi + igre za jednog): partije, pobjede, odigrano vrijeme (ms) */
    summary(u) {
      const r = { p: 0, w: 0, t: 0 };
      for (const sec of ['online', 'bots']) for (const x of Object.values((u && u.stats && u.stats[sec]) || {})) { r.p += x.p || 0; r.w += x.w || 0; r.t += x.t || 0; }
      for (const x of Object.values(api.soloTimes(u))) r.t += x.t;
      return r;
    },
    /** v2.25.3: vrijeme u igrama za jednog (Skakavac, Galeb, Zmija, Križaljka) i u Stanciji; ide u ukupno "odigrano" */
    soloTimes(u) {
      const out = {};
      if (!u) return out;
      for (const k of ['skok', 'galeb', 'zmija', 'kriz']) { const t = (u[k] && u[k].t) || 0; if (t > 0) out[k] = { t }; }
      if (u.fmt > 0) out.farma = { t: u.fmt };
      return out;
    },
    /** statistika za slanje pregledniku: kao u.stats, plus odjeljak solo { kljuc: { t } } */
    statsOut: u => Object.assign({}, (u && u.stats) || {}, { solo: api.soloTimes(u) }),
    /** vrijeme provedeno u Stanciji (mjeri server dok je imanje otvoreno i vidljivo) */
    addFarmaTime(u, ms) {
      ms = Math.round(+ms || 0);
      if (!u || ms < 1000) return;
      u.fmt = (u.fmt || 0) + Math.min(ms, MAX_GAME_MS);
      save(u);
    },

    // ---------- kviz bodovi (skupljaju se na računu, iz svih kvizova) ----------
    kvizOf: u => (u && u.kviz) || { pts: 0, ok: 0, n: 0, cats: {} },
    /** dodaj bodove za jedno odgovoreno pitanje (pts može biti 0 za netočan odgovor) */
    addKviz(u, pts, cat, ok) {
      pts = Math.max(0, Math.round(+pts || 0));
      if (!u.kviz) { u.kviz = { pts: 0, ok: 0, n: 0, cats: {} }; kvTop = null; }
      const k = u.kviz, day = today();
      if (!k.pts && pts) kvTop = null; // prvi bodovi: korisnik ulazi na ljestvicu
      // dnevni bodovi: prije prelaska na novi dan obračunaj nagradu za prošli (da se ne izgube njegovi bodovi)
      if (pts && (!k.day || k.day.d !== day)) { api.kvDailySettle(); k.day = { d: day, pts: 0, at: 0 }; }
      if (pts) { k.day.pts += pts; k.day.at = Date.now(); }
      k.pts += pts; k.n++;
      if (ok) k.ok++;
      if (cat && /^[a-z]{2,8}$/.test(cat)) {
        const c = k.cats[cat] || (k.cats[cat] = { pts: 0, ok: 0 });
        c.pts += pts; if (ok) c.ok++;
      }
      save(u);
      return k.pts;
    },
    /** odigrana kviz partija u kategoriji: krug u stalnoj sobi (kategorija sobe, 'mix' = Miješano) ili kviz s prijateljima ('mix') */
    addKvizGame(u, cat) {
      if (!/^[a-z]{2,8}$/.test(cat || '')) return;
      if (!u.kviz) { u.kviz = { pts: 0, ok: 0, n: 0, cats: {} }; kvTop = null; }
      const k = u.kviz, c = k.cats[cat] || (k.cats[cat] = { pts: 0, ok: 0 });
      c.g = (c.g || 0) + 1; k.g = (k.g || 0) + 1;
      save(u);
    },
    /** ljestvica: najboljih n po ukupnim bodovima (ili u jednoj kategoriji) + mjesto zadanog korisnika */
    kvizTop(n, cat, me) {
      if (!kvTop) {
        kvTop = [];
        for (const [k, u] of store.docs) if (k.startsWith('user:') && u.kviz && u.kviz.pts > 0) kvTop.push(u);
      }
      // cat 'day' = današnji bodovi (dnevna ljestvica, za nagradu u ponoć)
      const d = today();
      const val = cat === 'day' ? u => (u.kviz.day && u.kviz.day.d === d ? u.kviz.day.pts : 0) : u => (cat ? (u.kviz.cats[cat] || {}).pts || 0 : u.kviz.pts);
      const all = kvTop.filter(u => val(u) > 0).sort(cat === 'day' ? kvDayCmp(val) : (a, b) => val(b) - val(a) || a.id - b.id);
      const row = (u, i) => ({ u, pts: val(u), rank: i + 1 });
      const mi = me ? all.findIndex(u => u.id === me.id) : -1;
      return { top: all.slice(0, n).map(row), me: mi >= 0 ? row(all[mi], mi) : null, players: all.length };
    },
    /**
     * Dnevna nagrada kviza: tko je završio dan (ponoć po hrvatskom vremenu) s najviše kviz bodova toga dana
     * dobije Shop.EARN.kvizDay dukata. Svaki dan se obračunava samo jednom (kvDaily.d), pa se može zvati
     * koliko god često: nakon buđenja servera nadoknadi propuštene dane. Vraća popis novih dodjela.
     */
    kvDailySettle() {
      const d = today(), doc = store.get('kvDaily') || { d: '', hist: [] };
      const byDay = new Map(); // dan -> korisnici s bodovima tog dana
      for (const [k, u] of store.docs) {
        const x = k.startsWith('user:') && u.kviz && u.kviz.day;
        if (!x || !(x.pts > 0) || x.d >= d || x.d <= doc.d) continue;
        if (!byDay.has(x.d)) byDay.set(x.d, []);
        byDay.get(x.d).push(u);
      }
      if (!byDay.size) return [];
      const won = [];
      for (const day of [...byDay.keys()].sort()) {
        const val = u => u.kviz.day.pts;
        const w = byDay.get(day).sort(kvDayCmp(val))[0];
        const n = api.addDuk(w, Shop.EARN.kvizDay, 'prvo mjesto na dnevnoj ljestvici kviza');
        w.kvWin = { d: day, pts: val(w), n, t: Date.now() };
        save(w);
        doc.hist.push({ d: day, uid: w.id, pts: val(w) });
        doc.d = day;
        won.push({ u: w, d: day, pts: val(w), n });
      }
      doc.hist = doc.hist.slice(-30);
      store.put('kvDaily', doc);
      for (const x of won) if (api.onKvDaily) try { api.onKvDaily(x); } catch (e) { console.error(e); }
      return won;
    },
    /** zadnji dobitnik dnevne nagrade kviza ({ d, uid, pts } ili null) */
    kvDailyLast: () => { const h = (store.get('kvDaily') || {}).hist || []; return h[h.length - 1] || null; },

    // ---------- Skakavac (igra skakanja): rekord, broj igara, vrijeme ----------
    skokOf: u => (u && u.skok) || { best: 0, floor: 0, combo: 0, n: 0, t: 0 },
    /** završena igra Skakavca (rezultat je već provjeren u serveru); vraća { best, rec, mrec }
     *  rep = provjerena snimka igre (ili null); sprema se uz rekord svih vremena i mjesečni rekord */
    addSkok(u, score, floor, combo, ms, rep) {
      const k = u.skok || (u.skok = { best: 0, floor: 0, combo: 0, n: 0, t: 0, at: 0 });
      const now = Date.now(), mk = monthKey(now), rec = score > k.best;
      // v2.49: mjesečna ljestvica – stari mjesec se pamti (mp) da se zna prošlomjesečni pobjednik
      if (!k.m || k.m.k !== mk) { if (k.m && k.m.k === prevMonth(mk)) k.mp = k.m; else if (k.mp && k.mp.k !== prevMonth(mk)) delete k.mp; k.m = { k: mk, best: 0, floor: 0, at: 0 }; }
      const mrec = score > k.m.best;
      if (rec) { k.best = score; k.at = now; }
      if (mrec) { k.m.best = score; k.m.floor = floor; k.m.at = now; }
      if (floor > k.floor) k.floor = floor;
      if (combo > k.combo) k.combo = combo;
      k.n++; k.t += Math.min(Math.max(0, ms), MAX_GAME_MS);
      const doc = rep && { v: rep.v, s: rep.s, h: rep.h, d: rep.d, pts: score, floor, at: now };
      // stara snimka više ne odgovara novom rekordu, pa se bez nove snimke briše
      if (rec) { if (doc) store.put('skokrep:' + u.id + ':a', doc); else store.del('skokrep:' + u.id + ':a'); }
      if (mrec) { if (doc) store.put('skokrep:' + u.id + ':m', Object.assign({ k: mk }, doc)); else store.del('skokrep:' + u.id + ':m'); }
      save(u);
      return { best: k.best, rec, mrec };
    },
    /** ljestvica Skakavca: b = 'a' (svih vremena) ili 'm' (ovaj mjesec); najboljih n + mjesto zadanog korisnika */
    skokTop(n, me, b) {
      const mk = monthKey(Date.now()), all = [];
      const of = u => b === 'm' ? (u.skok.m && u.skok.m.k === mk && u.skok.m.best > 0 ? u.skok.m : null) : u.skok.best > 0 ? u.skok : null;
      for (const [k, u] of store.docs) if (k.startsWith('user:') && u.skok && of(u)) all.push(u);
      all.sort((x, y) => of(y).best - of(x).best || (of(x).at || 0) - (of(y).at || 0) || x.id - y.id);
      const row = (u, i) => ({ u, pts: of(u).best, floor: of(u).floor, rank: i + 1, rep: !!skokRep(u.id, b) });
      const mi = me ? all.findIndex(u => u.id === me.id) : -1;
      return { top: all.slice(0, n).map(row), me: mi >= 0 ? row(all[mi], mi) : null, players: all.length };
    },
    /** pobjednik prošlog mjeseca u Skakavcu: { u, pts, floor, k } ili null */
    skokChamp() {
      const pk = prevMonth(monthKey(Date.now()));
      let best = null;
      for (const [k, u] of store.docs) {
        if (!k.startsWith('user:') || !u.skok) continue;
        const m = u.skok.m && u.skok.m.k === pk ? u.skok.m : u.skok.mp && u.skok.mp.k === pk ? u.skok.mp : null;
        if (m && m.best > 0 && (!best || m.best > best.pts || (m.best === best.pts && (m.at || 0) < best.at))) best = { u, pts: m.best, floor: m.floor, at: m.at || 0, k: pk };
      }
      return best;
    },
    /** snimka rekorda (b = 'a' ili 'm'); mjesečna samo ako je iz ovog mjeseca */
    skokRep, monthKey, prevMonth,

    // ---------- Galeb (letenje između jarbola): rekord, jarboli, ribe, broj igara, vrijeme ----------
    galebOf: u => (u && u.galeb) || { best: 0, masts: 0, fish: 0, n: 0, t: 0 },
    /** završena igra Galeba (rezultat je već provjeren u serveru); vraća { best, rec } */
    addGaleb(u, score, masts, fish, ms) {
      const k = u.galeb || (u.galeb = { best: 0, masts: 0, fish: 0, n: 0, t: 0, at: 0 });
      const rec = score > k.best;
      if (rec) { k.best = score; k.at = Date.now(); }
      if (masts > k.masts) k.masts = masts;
      k.fish += fish;
      k.n++; k.t += Math.min(Math.max(0, ms), MAX_GAME_MS);
      save(u);
      return { best: k.best, rec };
    },
    /** ljestvica Galeba: najboljih n po rekordu + mjesto zadanog korisnika */
    galebTop(n, me) {
      const all = [];
      for (const [k, u] of store.docs) if (k.startsWith('user:') && u.galeb && u.galeb.best > 0) all.push(u);
      all.sort((a, b) => b.galeb.best - a.galeb.best || (a.galeb.at || 0) - (b.galeb.at || 0) || a.id - b.id);
      const row = (u, i) => ({ u, pts: u.galeb.best, masts: u.galeb.masts, rank: i + 1 });
      const mi = me ? all.findIndex(u => u.id === me.id) : -1;
      return { top: all.slice(0, n).map(row), me: mi >= 0 ? row(all[mi], mi) : null, players: all.length };
    },

    // ---------- Zmija (grozdovi u vinogradu): rekord, grozdovi, smokve, najduža zmija, broj igara, vrijeme ----------
    zmijaOf: u => (u && u.zmija) || { best: 0, food: 0, figs: 0, len: 0, n: 0, t: 0 },
    /** završena igra Zmije (server ju je već ponovno odigrao iz zapisa poteza); vraća { best, rec } */
    addZmija(u, score, food, figs, len, ms) {
      const k = u.zmija || (u.zmija = { best: 0, food: 0, figs: 0, len: 0, n: 0, t: 0, at: 0 });
      const rec = score > k.best;
      if (rec) { k.best = score; k.at = Date.now(); }
      if (food > (k.most || 0)) k.most = food;
      if (len > k.len) k.len = len;
      k.food += food; k.figs += figs;
      k.n++; k.t += Math.min(Math.max(0, ms), MAX_GAME_MS);
      save(u);
      return { best: k.best, rec };
    },
    /** ljestvica Zmije: najboljih n po rekordu + mjesto zadanog korisnika */
    zmijaTop(n, me) {
      const all = [];
      for (const [k, u] of store.docs) if (k.startsWith('user:') && u.zmija && u.zmija.best > 0) all.push(u);
      all.sort((a, b) => b.zmija.best - a.zmija.best || (a.zmija.at || 0) - (b.zmija.at || 0) || a.id - b.id);
      const row = (u, i) => ({ u, pts: u.zmija.best, food: u.zmija.most || 0, rank: i + 1 });
      const mi = me ? all.findIndex(u => u.id === me.id) : -1;
      return { top: all.slice(0, n).map(row), me: mi >= 0 ? row(all[mi], mi) : null, players: all.length };
    },

    // ---------- Križaljka (dnevna, ista za sve) ----------
    KRIZ: KRIZ_RULES,
    krizDay,
    /** sažetak za klijenta (stanje današnje križaljke + statistika) */
    krizOf(u) {
      const k = (u && u.kriz) || {}, d = krizDay(), day = k.day && k.day.d === d ? k.day : null;
      return { n: k.n || 0, pts: k.pts || 0, streak: k.last === d || k.last === prevDay(d) ? k.streak || 0 : 0, bs: k.bs || 0, best: k.best || 0,
        today: day ? { started: true, done: !!day.done, ms: day.ms || 0, pen: day.pen || 0, pts: day.pts || 0 } : null };
    },
    /** križaljka za dan d (složi se jednom i spremi, pa je cijeli dan ista za sve) */
    krizPuzzle(d) {
      d = d || krizDay();
      let p = store.get('kriz:' + d);
      if (p) return p;
      // izbjegavaj riječi iz zadnjih 30 dana
      const avoid = new Set();
      let x = d;
      for (let i = 0; i < 30; i++) { x = prevDay(x); const o = store.get('kriz:' + x); if (o) for (const w of o.words) avoid.add(w); }
      p = Kriz.generate(d, { avoid });
      store.put('kriz:' + d, p);
      x = d; for (let i = 0; i < 90; i++) x = prevDay(x);
      store.del('kriz:' + x); // stare križaljke ne trebaju
      return p;
    },
    /** otvori današnju križaljku: prvi put kreće vrijeme */
    krizOpen(u) {
      const d = krizDay(), p = api.krizPuzzle(d);
      const k = u.kriz || (u.kriz = { n: 0, pts: 0, streak: 0, bs: 0, best: 0, last: '' });
      if (!k.day || k.day.d !== d) { k.day = { d, at: Date.now(), pen: 0, chk: 0, rev: [] }; save(u); }
      return { p, day: k.day };
    },
    /** provjera upisanih slova (kazna KRIZ.chk sekundi); vraća indekse pogrešnih polja */
    krizCheck(u, g) {
      const day = u.kriz && u.kriz.day;
      if (!day || day.done || day.d !== krizDay()) return null;
      const p = api.krizPuzzle(day.d), bad = [];
      p.sol.forEach((ch, i) => { if (ch && g[i] && g[i] !== ch) bad.push(i); });
      day.pen += KRIZ_RULES.chk; day.chk++;
      save(u);
      return { bad, pen: day.pen };
    },
    /** otkrij jedno slovo (kazna KRIZ.hint sekundi) */
    krizHint(u, i) {
      const day = u.kriz && u.kriz.day;
      if (!day || day.done || day.d !== krizDay()) return null;
      const p = api.krizPuzzle(day.d);
      if (!Number.isInteger(i) || !p.sol[i]) return null;
      if (!day.rev.includes(i)) { day.rev.push(i); day.pen += KRIZ_RULES.hint; save(u); }
      return { i, ch: p.sol[i], pen: day.pen };
    },
    /** predano rješenje: ako je sve točno, upiše vrijeme, bodove i niz dana */
    krizSolve(u, g) {
      const day = u.kriz && u.kriz.day;
      if (!day || day.done) return null;
      const p = api.krizPuzzle(day.d);
      const wrong = p.sol.filter((ch, i) => ch && g[i] !== ch).length;
      if (wrong) return { ok: false, wrong };
      const k = u.kriz, ms = Math.max(1000, Date.now() - day.at);
      const tot = Math.round(ms / 1000) + day.pen; // sekunde s kaznama
      const pts = Math.max(KRIZ_RULES.minPts, KRIZ_RULES.maxPts - Math.floor(tot / KRIZ_RULES.secPerPt));
      day.done = Date.now(); day.ms = ms; day.pts = pts; day.tot = tot;
      k.n = (k.n || 0) + 1; k.pts = (k.pts || 0) + pts; k.t = (k.t || 0) + Math.min(ms, MAX_GAME_MS);
      k.streak = k.last === prevDay(day.d) ? (k.streak || 0) + 1 : 1;
      k.bs = Math.max(k.bs || 0, k.streak);
      k.last = day.d;
      const rec = !k.best || tot < k.best;
      if (rec) k.best = tot;
      save(u);
      return { ok: true, ms, pen: day.pen, tot, pts, rec, streak: k.streak, sol: p.sol };
    },
    /** ljestvica: 'day' = današnja po vremenu (s kaznama), inače ukupni bodovi */
    krizTop(cat, n, me) {
      const d = krizDay(), all = [];
      for (const [key, u] of store.docs) {
        const k = key.startsWith('user:') && u.kriz;
        if (!k) continue;
        if (cat === 'day' ? k.day && k.day.d === d && k.day.done : k.pts > 0) all.push(u);
      }
      if (cat === 'day') all.sort((a, b) => a.kriz.day.tot - b.kriz.day.tot || a.kriz.day.done - b.kriz.day.done || a.id - b.id);
      else all.sort((a, b) => b.kriz.pts - a.kriz.pts || b.kriz.n - a.kriz.n || a.id - b.id);
      const row = (u, i) => ({ u, rank: i + 1, pts: cat === 'day' ? u.kriz.day.pts : u.kriz.pts, tot: cat === 'day' ? u.kriz.day.tot : 0, n: u.kriz.n || 0 });
      const mi = me ? all.findIndex(u => u.id === me.id) : -1;
      return { top: all.slice(0, n).map(row), me: mi >= 0 ? row(all[mi], mi) : null, players: all.length };
    },

    // ---------- žetoni (poker) ----------
    /** koliko je puta danas plaćena pobjeda u pokeru protiv botova (inc: dodaj jednu) */
    chipWinDay(u, inc) {
      const day = today();
      if (!u.chipDay || u.chipDay.d !== day) u.chipDay = { d: day, n: 0 };
      if (inc) { u.chipDay.n++; save(u); }
      return u.chipDay.n;
    },
    chipsOf: u => (u && Number.isFinite(u.chips) ? u.chips : WALLET_START),
    /** promjena stanja žetona nakon partije pokera; vraća novo stanje */
    addChips(u, d) {
      d = Math.round(+d || 0);
      let chips = api.chipsOf(u) + d, refill = false;
      if (chips < WALLET_MIN) { chips = WALLET_MIN; refill = true; u.refills = (u.refills || 0) + 1; }
      u.chips = chips;
      u.chipsLast = { d, t: Date.now(), refill };
      save(u);
      return chips;
    },

    // ---------- dukati i trgovina ----------
    /** stanje dukata; stari računi dobiju početnih 100 + 5 za svaku dosadašnju pobjedu (jednom) */
    dukOf(u) {
      if (!u) return 0;
      if (!Number.isFinite(u.duk)) {
        let wins = 0;
        for (const sec of Object.values(u.stats || {})) for (const x of Object.values(sec || {})) wins += (x && x.w) || 0;
        u.duk = Shop.EARN.start + Math.min(Shop.EARN.oldMax, wins * Shop.EARN.perOldWin);
        save(u);
      }
      return u.duk;
    },
    /** dodaj dukate (why = kratko objašnjenje za obavijest); vraća koliko je stvarno dodano */
    addDuk(u, n, why, bots) {
      n = Math.max(0, Math.round(+n || 0));
      api.dukOf(u);
      const day = today();
      if (!u.dukDay || u.dukDay.d !== day) u.dukDay = { d: day, bots: 0 };
      // protiv botova (partije prijavljuje preglednik) ima dnevna granica
      if (bots) { n = Math.min(n, Math.max(0, Shop.EARN.botDay - u.dukDay.bots)); u.dukDay.bots += n; }
      if (!n) return 0;
      u.duk += n;
      u.dukLast = { n, why: String(why || ''), t: Date.now() };
      save(u);
      return n;
    },
    /** dnevni bonus kod prve prijave u danu */
    daily(u) {
      api.dukOf(u);
      const day = today();
      if (!u.dukDay || u.dukDay.d !== day) u.dukDay = { d: day, bots: 0 };
      if (u.dukDay.daily) return 0;
      u.dukDay.daily = true;
      return api.addDuk(u, Shop.EARN.daily, 'dnevni bonus');
    },
    invOf: u => (u && u.inv) || [],
    eqOf: u => (u && u.eq) || {},
    /** kupnja predmeta iz trgovine; kupljeni predmet se odmah i opremi */
    buy(u, id) {
      const it = Shop.BY_ID[id];
      if (!it || !Number.isFinite(it.price)) return { error: 'Taj predmet ne postoji.' };
      const inv = u.inv || (u.inv = []);
      if (inv.includes(id)) return { error: 'To već imaš.' };
      if (api.dukOf(u) < it.price) return { error: 'Nemaš dovoljno dukata.' };
      u.duk -= it.price;
      inv.push(id);
      (u.eq || (u.eq = {}))[it.slot] = id;
      save(u);
      return { item: it };
    },
    /** opremi kupljeni predmet ili skini (id = null) ono što je u tom mjestu */
    equip(u, slot, id) {
      if (!Shop.SLOTS.some(s => s.id === slot)) return { error: 'Neispravno mjesto.' };
      const eq = u.eq || (u.eq = {});
      if (id == null) { delete eq[slot]; save(u); return {}; }
      const it = Shop.BY_ID[id];
      if (!it || it.slot !== slot || !(u.inv || []).includes(id)) return { error: 'Taj predmet nemaš.' };
      eq[slot] = id; save(u);
      return {};
    },
    /** ukrasi koje vide drugi igrači (okvir, značka, titula) */
    cosOf(u) {
      const eq = (u && u.eq) || {}, o = {};
      for (const k of ['fr', 'bd', 'ti']) if (eq[k] && Shop.BY_ID[eq[k]]) o[k] = eq[k];
      return Object.keys(o).length ? o : null;
    },

    // ---------- prijatelji ----------
    /** zahtjev za prijateljstvo; ako je drugi već poslao zahtjev, odmah ste prijatelji */
    befriend(u, uname) {
      const f = api.byUname(uname);
      if (!f) return { error: 'Nema korisnika s tim imenom.' };
      if (f.id === u.id) return { error: 'To si ti 🙂' };
      const st = u.friends[f.id];
      if (st === 'ok') return { error: f.uname + ' ti je već prijatelj/ica.' };
      if (st === 'out') return { error: 'Zahtjev je već poslan.' };
      if (Object.keys(u.friends).length >= FRIENDS_MAX) return { error: 'Previše prijatelja na popisu.' };
      if (st === 'in') { u.friends[f.id] = 'ok'; f.friends[u.id] = 'ok'; save(u); save(f); return { friend: f, accepted: true }; }
      u.friends[f.id] = 'out'; f.friends[u.id] = 'in'; save(u); save(f);
      return { friend: f };
    },
    accept(u, fid) {
      const f = user(fid);
      if (!f || u.friends[fid] !== 'in') return { error: 'Zahtjev više ne postoji.' };
      u.friends[fid] = 'ok'; f.friends[u.id] = 'ok'; save(u); save(f);
      return { friend: f };
    },
    /** odbij zahtjev, povuci svoj zahtjev ili ukloni prijatelja */
    unfriend(u, fid) {
      const f = user(fid);
      if (!(fid in u.friends)) return {};
      delete u.friends[fid]; save(u);
      if (f && f.friends[u.id]) { delete f.friends[u.id]; save(f); }
      store.del(dmKey(u.id, fid)); // razgovor nestaje s prijateljstvom
      return { friend: f };
    },

    // ---------- emoji reakcije na poruke (grupni chat i poruke prijateljima) ----------
    REACTS,
    /** uključi/isključi reakciju korisnika na poruku u dokumentu k ('lobby' ili dm:a:b);
     *  svaki korisnik ima najviše jednu reakciju po poruci. Vraća nove reakcije { emoji: [uid] } ili null. */
    react(k, id, uid, e) {
      if (!REACTS.includes(e)) return null;
      const d = store.get(k), m = d && d.m.find(x => x.id === id);
      if (!m) return null;
      const had = m.re && m.re[e] && m.re[e].includes(uid);
      const re = {};
      for (const x in m.re || {}) { const a = m.re[x].filter(v => v !== uid); if (a.length) re[x] = a; }
      if (!had) (re[e] = re[e] || []).push(uid);
      if (Object.keys(re).length) m.re = re; else delete m.re;
      store.put(k, d);
      return re;
    },
    // ---------- direktne poruke (samo među prihvaćenim prijateljima) ----------
    dmKey,
    /** cijeli razgovor s prijateljem (ili null ako niste prijatelji) */
    dmGet(u, fid) {
      if (u.friends[fid] !== 'ok') return null;
      return store.get(dmKey(u.id, fid)) || { seq: 0, m: [], r: {} };
    },
    /** pošalji poruku; vraća { msg } ili { error } */
    dmSend(u, fid, text) {
      const f = user(fid);
      if (!f || u.friends[fid] !== 'ok' || f.friends[u.id] !== 'ok') return { error: 'Poruke možeš slati samo prijateljima.' };
      if (!text) return { error: 'Prazna poruka.' };
      const k = dmKey(u.id, fid);
      const d = store.get(k) || { seq: 0, m: [], r: {} };
      const msg = { id: ++d.seq, f: u.id, t: text, at: Date.now() };
      d.m.push(msg);
      if (d.m.length > DM_KEEP) d.m.splice(0, d.m.length - DM_KEEP);
      d.r[u.id] = msg.id; // svoje poruke su pročitane
      store.put(k, d);
      return { msg, friend: f };
    },
    /** označi razgovor pročitanim; vraća id zadnje pročitane poruke ili 0 ako se ništa nije promijenilo */
    dmRead(u, fid) {
      const k = dmKey(u.id, fid), d = store.get(k);
      if (!d || u.friends[fid] !== 'ok' || (d.r[u.id] || 0) >= d.seq) return 0;
      d.r[u.id] = d.seq; store.put(k, d);
      return d.seq;
    },
    // ---------- grupni chat (jedna soba za sve prijavljene) ----------
    lobbyGet: () => store.get('lobby') || { seq: 0, m: [] },
    /** dodaj poruku u grupni chat; code = soba u koju poziva (nije obavezno) */
    lobbyAdd(u, text, code) {
      const d = store.get('lobby') || { seq: 0, m: [] };
      const msg = Object.assign({ id: ++d.seq, f: u.id, t: text, at: Date.now() }, code ? { code } : {});
      d.m.push(msg);
      if (d.m.length > LOBBY_KEEP) d.m.splice(0, d.m.length - LOBBY_KEEP);
      store.put('lobby', d);
      return msg;
    },
    /** obriši poruku iz grupnog chata (svoju, ili bilo koju ako je admin) */
    lobbyDel(u, id, admin) {
      const d = store.get('lobby');
      const i = d ? d.m.findIndex(x => x.id === id) : -1;
      if (i < 0 || (!admin && d.m[i].f !== u.id)) return false;
      d.m.splice(i, 1); store.put('lobby', d);
      return true;
    },
    // ---------- kutija za prijedloge (pišu prijavljeni, čita samo admin) ----------
    sugGet: () => store.get('sug') || { seq: 0, m: [], seen: 0 },
    sugAdd(u, text, kind, title) {
      const d = api.sugGet();
      const s = Object.assign({ id: ++d.seq, f: u.id, u: u.uname, t: text, at: Date.now() }, kind ? { k: kind } : {}, title ? { h: title } : {});
      d.m.push(s);
      if (d.m.length > SUG_KEEP) d.m.splice(0, d.m.length - SUG_KEEP);
      store.put('sug', d);
      return s;
    },
    /** koliko je prijedloga korisnik poslao od trenutka `since` (ms) */
    sugCount: (u, since) => api.sugGet().m.filter(s => s.f === u.id && s.at >= since).length,
    sugDel(id) {
      const d = store.get('sug'), i = d ? d.m.findIndex(s => s.id === id) : -1;
      if (i < 0) return false;
      d.m.splice(i, 1); store.put('sug', d);
      return true;
    },
    /** označi prijedlog riješenim (ili vrati): uz kratku bilješku i verziju u kojoj je riješen */
    sugDone(id, done, info) {
      const d = store.get('sug'), s = d && d.m.find(x => x.id === id);
      if (!s) return null;
      if (done) {
        if (!s.done) s.dat = Date.now();
        s.done = 1;
        if (info && info.note !== undefined) { if (info.note) s.dn = info.note; else delete s.dn; }
        if (info && info.ver !== undefined) { if (info.ver) s.dv = info.ver; else delete s.dv; }
      } else { delete s.done; delete s.dat; delete s.dn; delete s.dv; }
      delete s.ok; // autor još nije vidio novo stanje
      store.put('sug', d);
      return s;
    },
    /** prijedlozi koje je poslao korisnik (najnoviji prvi) */
    sugMine: uid => api.sugGet().m.filter(s => s.f === uid).reverse(),
    /** koliko riješenih prijedloga korisnik još nije vidio */
    sugNews: uid => api.sugGet().m.filter(s => s.f === uid && s.done && !s.ok).length,
    /** korisnik je vidio svoje riješene prijedloge */
    sugAck(uid) {
      const d = store.get('sug');
      if (!d) return;
      let ch = false;
      for (const s of d.m) if (s.f === uid && s.done && !s.ok) { s.ok = 1; ch = true; }
      if (ch) store.put('sug', d);
    },
    /** automatski pregled: zapamti do kojeg je prijedloga stigao */
    sugSeen(id) {
      const d = api.sugGet();
      d.seen = Math.max(0, Math.min(d.seq, Math.floor(+id) || 0));
      store.put('sug', d);
      return d.seen;
    },
    /** broj nepročitanih poruka od prijatelja i vrijeme zadnje poruke */
    dmInfo(uid, fid) {
      const d = store.get(dmKey(uid, fid));
      if (!d || !d.m.length) return { unread: 0, last: 0 };
      const r = d.r[uid] || 0;
      let n = 0;
      for (let i = d.m.length - 1; i >= 0 && d.m[i].id > r; i--) if (d.m[i].f !== uid) n++;
      return { unread: n, last: d.m[d.m.length - 1].at };
    },
  };
  return api;
}

module.exports = { monthKey, prevMonth, create, STAT_KEYS, statKey, WALLET_START, WALLET_MIN, Shop };
