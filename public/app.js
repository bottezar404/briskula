/* Shuffle (Briškula i ostale igre) – klijent */
(function () {
  'use strict';
  const E = window.BriskulaEngine, B = window.BriskulaBot, Art = window.CardArt;
  const T = window.TresetaEngine, TB = window.TresetaBot, AV = window.Avatars;
  const P = window.PokerEngine, PB = window.PokerBot, TR = window.Turnir;
  const CJ = window.CovjeceEngine, CB = window.CovjeceBot;
  const KV = window.KvizEngine, KVB = window.KvizBot, KVS = window.KvizSlike;
  const SH = window.Shop, SK = window.Skakavac, GB = window.Galeb, ZM = window.Zmija, KZ = window.Krizaljka, FM = window.Farma;
  const SA = window.SahEngine, SAB = window.SahBot;
  const NZ = window.NizEngine, NZB = window.NizBot;
  const XO = window.XoEngine, XOB = window.XoBot;
  const KSP = window.KspEngine, KSPB = window.KspBot;
  const engOf = k => k === 'treseta' ? T : k === 'poker' ? P : k === 'covjece' ? CJ : k === 'kviz' ? KV : k === 'sah' ? SA : k === 'niz' ? NZ : k === 'xo' ? XO : k === 'ksp' ? KSP : E;
  const botOf = k => k === 'treseta' ? TB : k === 'poker' ? PB : k === 'covjece' ? CB : k === 'kviz' ? KVB : k === 'sah' ? SAB : k === 'niz' ? NZB : k === 'xo' ? XOB : k === 'ksp' ? KSPB : B;
  // u pokeru, Čovječe i kvizu svatko igra za sebe (i u četvero); "Chi fa meno" postoji samo za briškulu i trešetu
  const solo = k => k === 'poker' || k === 'covjece' || k === 'kviz' || duo(k);
  // igre samo za dvoje
  function duo(k) { return k === 'sah' || k === 'niz' || k === 'xo' || k === 'ksp'; }
  const hasLow = k => k === 'briskula' || k === 'treseta';
  // strana za brojanje pobjeda
  const sideOf = (kind, mode, p) => solo(kind) ? p : E.teamOf(mode, p);
  const $app = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MODE_NAMES = { 2: 'Dvoje', 3: 'Troje', 4: 'Parovi (2 na 2)' };
  const MODE_SHORT = { 2: 'Dvoje', 3: 'Troje', 4: 'Parovi' };
  const LEVEL_NAMES = { easy: 'Lako', normal: 'Srednje', hard: 'Teško' };
  const LOW_NAME = 'Chi fa meno';
  const CJ_NAME = 'Čovječe ne ljuti se';
  const KV_NAME = 'Kviz ' + KV.NAME;
  const KIND_NAMES = { briskula: 'Briškula', treseta: 'Trešeta', poker: 'Poker', turnir: 'Turnir', covjece: CJ_NAME, kviz: KV_NAME, sah: 'Šah', niz: 'Četiri u nizu', xo: 'Križić-kružić', ksp: 'Kamen, škare, papir', skok: SK.NAME, galeb: GB.NAME, zmija: ZM.NAME, kriz: 'Križaljka', farma: FM.NAME };
  const KINDS = [['briskula', 'Briškula'], ['treseta', 'Trešeta'], ['poker', 'Poker'], ['turnir', 'Turnir'], ['covjece', 'Čovječe'], ['kviz', 'Kviz'], ['sah', 'Šah'], ['niz', '4 u nizu'], ['xo', 'Križić-kružić'], ['ksp', 'Kamen škare papir']];
  // izbornik ima i Skakavca, Galeba, Zmiju, Križaljku i Stanciju (igre za jednog, nema sobe ni botova)
  const MENU_KINDS = KINDS.concat([['skok', SK.NAME], ['galeb', GB.NAME], ['zmija', ZM.NAME], ['kriz', 'Križaljka'], ['farma', FM.NAME]]);
  // ikone za mrežu izbora igre
  const KIND_ICON = { briskula: '🃏', treseta: '🎴', poker: '♠️', turnir: '🏆', covjece: '🎲', kviz: '🧠', sah: '♟️', niz: '🔴', xo: '❌', ksp: '✊', skok: '🦗', galeb: '🕊️', zmija: '🐍', kriz: '✏️', farma: '🌾' };
  const soloMenu = k => k === 'skok' || k === 'galeb' || k === 'zmija' || k === 'kriz' || k === 'farma';
  const LOWS = [[0, 'Obično'], [1, LOW_NAME]];
  const kindLabel = (k, low) => (k === 'treseta' ? ' · Trešeta' : k === 'poker' ? ' · Poker' : k === 'covjece' ? ' · ' + CJ_NAME : k === 'kviz' ? ' · ' + KV_NAME : k === 'sah' ? ' · Šah' : k === 'niz' ? ' · Četiri u nizu' : k === 'xo' ? ' · Križić-kružić' : k === 'ksp' ? ' · Kamen, škare, papir' : '') + (low && hasLow(k) ? ' · ' + LOW_NAME : '');
  // naziv igre za prijatelje, pozive i sl., npr. "Trešeta · Chi fa meno"
  const whatName = (k, low) => k === 'turnir' ? 'Turnir' : (KIND_NAMES[k] || 'Briškula') + (low && hasLow(k) ? ' · ' + LOW_NAME : '');
  // u pokeru i Čovječe se u četvero ne igra u parovima
  const modeName = (kind, mode, short) => solo(kind) && mode === 4 ? 'Četvero' : (short ? MODE_SHORT : MODE_NAMES)[mode];
  const modeSeg = kind => duo(kind) ? [[2, 'Dvoje (jedan na jedan)']] : [[2, 'Dvoje'], [3, 'Troje'], [4, solo(kind) ? 'Četvero' : 'Parovi']];
  // šah se igra samo u dvoje
  const modeOf = (kind, m) => duo(kind) ? 2 : +m;
  // naslov za turnir, npr. "Turnir 2/3 · Trešeta"
  // redni broj igre u turniru (kad je igra gotova, već je upisana u rezultate)
  const tourLabel = (t, g) => t ? `Turnir ${Math.min(g && g.phase === 'over' ? t.results.length : t.idx + 1, t.stages.length)}/${t.stages.length} · ` : '';
  const TOUR_ABBR = { briskula: 'Briš.', treseta: 'Treš.', meno: 'Meno', poker: 'Poker' };

  // ---------- postavke ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('brk_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('brk_' + k, JSON.stringify(v)); } catch { } },
  };
  // je li igrač već bio ovdje prije (za skočni prozor "Što je novo" nakon updatea)
  const HAD_DATA = (() => { try { return Object.keys(localStorage).some(k => k.startsWith('brk_')); } catch { return false; } })();

  const S = {
    name: store.get('name', ''),
    showPoints: store.get('showPoints', true),
    showSt: store.get('showSt', true), // kratka statistika (pobjede) ispod avatara u igri
    sound: store.get('sound', true),
    botMode: store.get('botMode', 2), botLevel: store.get('botLevel', 'normal'),
    onMode: store.get('onMode', 2),
    // vrsta igre: briškula, "Chi fa meno" (pobjeđuje tko ima manje bodova) ili trešeta
    // igra (briškula ili trešeta) i "Chi fa meno" (na manje) za obje
    kind: store.get('kind', store.get('low', false) ? 'meno' : 'briskula'),
    naManje: store.get('naManje', store.get('kind', null) === 'meno' || (store.get('kind', null) == null && store.get('low', false)) ? 1 : 0),
    target: store.get('target', 41), // trešeta: do koliko bodova
    akuze: store.get('akuze', 1), // trešeta: igra se s akužanjem (1) ili bez (0)
    // profil: generički avatar 'eN' ili 'img' (vlastita slika)
    avatar: store.get('avatar', 'e' + Math.floor(Math.random() * AV.N)),
    avatarImg: store.get('avatarImg', ''),
    turnTime: store.get('turnTime', 30), // online: sekunde za potez (0 = bez ograničenja)
    sahClock: store.get('sahClock', 10), // šah online: minute na satu po igraču (0 = bez sata)
    // Skakavac: upravljanje na mobitelu ('prst' = povlačenje po ekranu, 'gumbi') i automatski skok (1/0)
    skCtrl: store.get('skCtrl', 'prst'),
    skAuto: store.get('skAuto', matchMedia('(pointer: coarse)').matches ? 1 : 0),
  };
  if (!/^e\d{1,2}$/.test(S.avatar) && !(S.avatar === 'img' && S.avatarImg)) S.avatar = 'e0';
  if (!KIND_NAMES[S.kind]) S.kind = 'briskula'; // stari 'meno' = briškula na manje
  S.naManje = S.naManje ? 1 : 0;
  if (![21, 31, 41].includes(S.target)) S.target = 41;
  S.akuze = S.akuze === 0 ? 0 : 1;
  const AKUZE_OPTS = [[1, 'S akužanjem'], [0, 'Bez akužanja']];
  if (![0, 15, 30, 60].includes(S.turnTime)) S.turnTime = 30;
  const TURN_OPTS = [[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, 'Bez']];
  if (![0, 3, 5, 10, 15].includes(S.sahClock)) S.sahClock = 10;
  const SAH_OPTS = [[3, '3+2'], [5, '5+3'], [10, '10+5'], [15, '15+10'], [0, 'Bez sata']];
  function save() { for (const k in S) store.set(k, S[k]); syncProfile(); }

  // ---------- avatari ----------
  const imgCache = {}; // id -> data URL (slike igrača koje je poslao server)
  const myAv = () => S.avatar === 'img' && S.avatarImg ? (imgCache.me = S.avatarImg, 'i:me') : S.avatar;
  const profileMsg = () => Object.assign({ type: 'profile', name: S.name }, S.avatar === 'img' && S.avatarImg ? { av: 'img', img: S.avatarImg } : { av: S.avatar });
  function avatar(seat, cls, extra) {
    if (!seat) return `<span class="av ${cls || ''} empty"></span>`;
    // ukrasi iz trgovine: okvir (klasa fr-…) i značka u kutu
    const cos = seat.cos || {}, fr = SH.BY_ID[cos.fr], bd = SH.BY_ID[cos.bd];
    return `<span class="av ${cls || ''}${fr ? ' fr ' + fr.id.replace('_', '-') : ''}">${AV.inner(seat.av, imgCache, seat.name)}${bd ? `<span class="avbd" title="${esc(bd.name)}">${bd.v}</span>` : ''}${extra || ''}</span>`;
  }
  // statistika: zbroj svih igara (online + botovi) – partije, pobjede, odigrano vrijeme (ms)
  function statSum(stats) {
    const r = { p: 0, w: 0, t: 0 };
    for (const sec of ['online', 'bots', 'solo']) for (const x of Object.values((stats && stats[sec]) || {})) { r.p += x.p || 0; r.w += x.w || 0; r.t += x.t || 0; } // solo: samo vrijeme (Stancija, Skakavac…)
    return r;
  }
  const fmtTime = ms => { const m = Math.floor((+ms || 0) / 60000); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
  const fmtHours = ms => { const h = (+ms || 0) / 3600e3; return h < 1 ? fmtTime(ms) : (h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)) + ' h'; };
  const fmtShort = ms => { const m = Math.floor((+ms || 0) / 60000); return m < 60 ? m + 'm' : Math.round(m / 60) + 'h'; }; // kratko, za pločicu ispod avatara
  const stTitle = st => `Pobjeda: ${st.w} · Partija: ${st.p} · Odigrano: ${fmtTime(st.t)}`;
  // avatar u igri s pločicom ispod: broj pobjeda (prijavljeni), "bot" ili "gost"
  function avWrap(who, cls, extra) {
    if (!S.showSt) return avatar(who, cls, extra);
    const lab = who.bot ? '<span class="cml secret">bot</span>'
      : who.st ? `<span class="cml" title="${stTitle(who.st)}">🏆 ${who.st.w} · ⏱ ${fmtShort(who.st.t)}</span>`
      : '<span class="cml secret" title="Gost (nije prijavljen)">gost</span>';
    return `<span class="avw">${avatar(who, cls, extra)}${lab}</span>`;
  }
  // titula iz trgovine (uz ime)
  const tiHtml = cos => { const t = cos && SH.BY_ID[cos.ti]; return t ? `<span class="ti">${esc(t.name)}</span>` : ''; };
  // moji ukrasi (vide se i u igri protiv botova)
  const myCos = () => { const eq = loggedIn() && acc.user.eq || {}, o = {}; for (const k of ['fr', 'bd', 'ti']) if (eq[k]) o[k] = eq[k]; return o; };

  // ---------- korisnički račun (obavezan: bez prijave se vidi samo ekran za prijavu/registraciju) ----------
  const acc = { user: null, friends: [], storage: null, err: '', tab: 'login', busy: false, hist: null, game: null, reset: null };
  const loggedIn = () => !!acc.user;
  const STAT_ROWS = [['briskula', 'Briškula'], ['briskula_meno', 'Briškula · ' + LOW_NAME], ['treseta', 'Trešeta'], ['treseta_meno', 'Trešeta · ' + LOW_NAME], ['poker', 'Poker'], ['turnir', 'Turnir'], ['covjece', CJ_NAME], ['kviz', KV_NAME], ['sah', 'Šah'], ['niz', 'Četiri u nizu'], ['xo', 'Križić-kružić'], ['ksp', 'Kamen, škare, papir']];
  let profSent = '', profTimer = null;
  // profDirty (u pregledniku): ime/avatar promijenjeni na ovom uređaju, a server ih još nije potvrdio.
  // Tada pri ponovnom spajanju vrijedi ime s ovog uređaja; inače uvijek ono s računa (da stari uređaj ne vrati staro ime).
  const sameProfile = u => !!u && (u.name || u.uname) === S.name && (u.av || null) === (S.avatar || null);
  function syncProfile() {
    if (!loggedIn() || !net) return;
    if (JSON.stringify(profileMsg()) !== profSent) store.set('profDirty', true);
    clearTimeout(profTimer);
    profTimer = setTimeout(flushProfile, 700);
  }
  function flushProfile() {
    clearTimeout(profTimer); profTimer = null;
    if (!loggedIn() || !net) return;
    const m = JSON.stringify(profileMsg());
    if (m !== profSent) { profSent = m; net.send(profileMsg()); }
  }
  // ime/avatar promijenjeni na drugom uređaju istog računa
  function onMyProfile(m) {
    if (profTimer) return; // upravo pišem novo ime ovdje: moje se šalje za trenutak
    if (sameProfile(m)) { store.set('profDirty', false); return; }
    if (store.get('profDirty', false)) return; // moja promjena je poslana, potvrda stiže
    S.name = m.name;
    if (m.av === 'img' && m.img) { S.avatarImg = m.img; S.avatar = 'img'; }
    else if (/^e\d{1,2}$/.test(m.av || '')) S.avatar = m.av;
    profSent = JSON.stringify(profileMsg());
    for (const k of ['name', 'avatar', 'avatarImg']) store.set(k, S[k]);
    const nameEl = document.getElementById('name');
    if (nameEl && document.activeElement === nameEl) return;
    if (!room || modal || !room.game || room.game.phase === 'over') render();
  }
  function onAccount(m) {
    if (m.imgs) Object.assign(imgCache, m.imgs);
    if (m.storage) acc.storage = m.storage;
    const was = acc.user;
    acc.user = m.user; acc.friends = m.friends || [];
    // Telegram: tek povezan → obavijest; poveznica za povezivanje se tada više ne treba
    const tgWas = acc.tg && acc.tg.on;
    acc.tg = m.user ? m.tg || null : null;
    if (acc.tg && acc.tg.on) { acc.tgUrl = null; if (was && tgWas === false) { toast('✅ Telegram je povezan!'); sfx.chat(); } }
    // zarađeni dukati: kratka obavijest (samo za nove, ne kod svakog osvježavanja)
    const dl = m.user && m.user.dukLast;
    if (dl && dl.t > (store.get('dukSeen', 0) || 0)) {
      store.set('dukSeen', dl.t);
      if (Date.now() - dl.t < 60000 && !(m.user.kvWin && m.user.kvWin.t === dl.t)) setTimeout(() => toast(`+${dl.n} ${SH.cur(dl.n)} · ${dl.why}`), was ? 600 : 1500);
    }
    // dnevna nagrada kviza: čestitka kod sljedećeg otvaranja (jednom, najviše 3 dana poslije)
    const kw = m.user && m.user.kvWin;
    if (kw && kw.t > (store.get('kvWinSeen', 0) || 0)) {
      store.set('kvWinSeen', kw.t);
      if (Date.now() - kw.t < 3 * 86400e3) setTimeout(() => { beep(880, .15); toast(`🏆 Čestitamo! Bio/la si prvi/a na dnevnoj ljestvici kviza (${kw.d.split('-').reverse().join('.')}.) i dobivaš ${kw.n} ${SH.cur(kw.n)}!`, 7000); }, was ? 600 : 1800);
    }
    applyTheme();
    if (!was !== !m.user) kvTopAt = 0; // prijava/odjava: ljestvicu treba osvježiti (gost ↔ račun)
    if (dm.with && !acc.friends.some(f => f.id === dm.with && f.status === 'ok')) dm.with = null;
    else if (dm.with && m.user && 'img' in m.user) net.send({ type: 'dmOpen', id: dm.with }); // nova veza: dohvati propušteno
    if (!m.user) {
      dm.conv = {};
      if (m.expired || was) store.set('auth', null);
      store.set('profDirty', false);
      if (m.expired) toast('Prijava je istekla, prijavi se ponovno.');
    } else if ('img' in m.user) {
      // nakon prijave profil dolazi iz računa (isti na svim uređajima)
      const u = m.user;
      if (sameProfile(u)) store.set('profDirty', false);
      if (store.get('profDirty', false) && S.name) {
        // novo ime s ovog uređaja nije stiglo do servera (npr. veza je pukla): pošalji ga sad
        profSent = JSON.stringify(profileMsg()); net.send(profileMsg());
      } else {
        if (u.name) S.name = u.name;
        if (u.av === 'img' && u.img) { S.avatarImg = u.img; S.avatar = 'img'; }
        else if (/^e\d{1,2}$/.test(u.av || '')) S.avatar = u.av;
        profSent = JSON.stringify(profileMsg());
        store.set('profDirty', false);
        save();
      }
    } else if (sameProfile(m.user)) store.set('profDirty', false);
    // grupni chat je samo za prijavljene: nakon prijave (i svake nove veze) pretplata, nakon odjave sve se briše
    if (m.user && (!lobby.sub || 'img' in m.user)) { lobby.sub = false; lobbySub(); }
    else if (!m.user) lobbyReset();
    if (!was && m.user && modal === 'account') modal = null;
    gate.wait = false;
    if (!m.user) { modal = null; if (room && !room.local) { room = null; chat.open = false; } if (ctrl === net) ctrl = null; }
    // poveznica ?soba=KOD: nakon prijave ravno u sobu
    if (m.user && gate.join) { const code = gate.join; gate.join = null; ctrl = getNet(); ctrl.send({ type: 'join', code }); }
    // poveznica ?dm=KORISNIK (npr. iz Telegrama): nakon prijave otvori razgovor s tim prijateljem
    if (m.user && gate.dm) {
      const f = acc.friends.find(x => x.status === 'ok' && x.uname.toLowerCase() === gate.dm);
      gate.dm = null;
      if (f) setTimeout(() => openDm(f.id), 0);
    }
    if (m.user && gate.farma) { gate.farma = false; if (!room) setTimeout(startFarma, 0); }
    // prijava s privremenom lozinkom (admin reset): odmah ponudi promjenu
    if (!was && m.user && m.user.tempPass) { modal = 'account'; acc.err = ''; }
    // upravo riješen prijedlog dok je kutija otvorena: osvježi "Moji prijedlozi"
    if (m.user && m.user.sugRes && modal === 'sug' && net) net.send({ type: 'sugMine' });
    acc.busy = false;
    if (!room || modal || !room.game || room.game.phase === 'over') render();
  }
  function friendCounts() {
    const ok = acc.friends.filter(f => f.status === 'ok');
    return { on: ok.filter(f => f.at).length, req: acc.friends.filter(f => f.status === 'in').length, msg: ok.reduce((a, f) => a + (f.unread || 0), 0) };
  }
  // poziv u sobu od prijatelja
  function showInvite(m) {
    let el = document.getElementById('invite');
    if (!el) { el = document.createElement('div'); el.id = 'invite'; el.className = 'invite'; document.body.appendChild(el); }
    const what = whatName(m.kind, m.low);
    el.innerHTML = `<div><b>${esc(m.from)}</b> te zove u sobu<br><span class="muted">${esc(what)} · ${esc(modeName(m.kind, m.mode, true))} · ${esc(m.code)}</span></div>
      <button class="small" id="invGo">Uđi</button><button class="ghost small" id="invX" aria-label="Zatvori">✕</button>`;
    el.hidden = false;
    sfx.chat();
    clearTimeout(showInvite.t); showInvite.t = setTimeout(() => { el.hidden = true; }, 30000);
    el.querySelector('#invX').onclick = () => { el.hidden = true; };
    el.querySelector('#invGo').onclick = () => { el.hidden = true; joinRoomCode(m.code); };
  }
  function joinRoomCode(code) {
    if (room && room.code === code) return;
    if (room && room.game && room.game.phase !== 'over' && !confirmLeave()) return;
    if (room) leave();
    modal = null;
    if (!S.name) { S.name = 'Igrač' + Math.floor(Math.random() * 900 + 100); save(); }
    ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'join', code });
  }
  // partija protiv botova: rezultat se javi serveru za statistiku (samo kad je igrač prijavljen)
  function reportBotGame(kind, low, res, mode, ms, level) {
    if (loggedIn() && net) net.send({ type: 'stat', kind, low: !!low, res, mode, ms: Math.round(ms || 0), level });
  }
  // žetoni na računu (poker): 5.000
  const fmtChips = n => Math.round(+n || 0).toLocaleString('hr-HR');
  const walletHtml = n => `<span class="wallet" title="Žetoni na računu">🪙 ${fmtChips(n)}</span>`;
  // dukati (valuta za trgovinu)
  const dukHtml = n => `<span class="duk" title="Dukati"><i class="dk"></i>${fmtChips(n)}</span>`;
  function agoText(t) {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return 'upravo';
    if (m < 60) return `prije ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `prije ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'jučer' : `prije ${d} dana`;
  }
  function friendWhere(f) {
    const a = f.at;
    if (!a) return f.seen ? 'Offline · ' + agoText(f.seen) : 'Offline';
    if (a.where === 'menu') return 'Online · u izborniku';
    if (a.where === 'solo') return 'Igra: ' + (KIND_ICON[a.kind] ? KIND_ICON[a.kind] + ' ' : '') + (KIND_NAMES[a.kind] || a.kind);
    if (a.kvName) return 'Kviz soba: ' + a.kvName + ' · ' + a.mode + (a.mode === 1 ? ' igrač' : a.mode < 5 ? ' igrača' : ' igrača');
    const what = whatName(a.kind, a.low);
    const pre = a.where === 'bots' ? 'Igra s botovima: ' : a.where === 'game' ? 'Igra: ' : a.where === 'watch' ? 'Gleda: ' : 'U sobi: ';
    return pre + what + ' · ' + modeName(a.kind, a.mode, true);
  }

  let room = null;       // trenutni prikaz sobe (lokalne ili online)
  let ctrl = null;       // kontroler: LocalGame ili Net
  let profOpen = false;  // početni zaslon: otvoreni podaci o igraču (gumb gore lijevo)
  let modal = null;      // 'rules' | 'last' | 'settings' | null
  let installEvt = null;

  function toast(t, ms) {
    const el = document.getElementById('toast');
    el.textContent = t; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), ms || 2600);
  }

  // ---------- zvuk ----------
  let actx = null;
  function beep(f, d, type) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.12, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + d);
      o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
    } catch { }
  }
  const sfx = { play: () => beep(420, .08), win: () => { beep(660, .12); setTimeout(() => beep(880, .18), 110); }, turn: () => beep(520, .1, 'sine'), chat: () => { beep(740, .06, 'sine'); setTimeout(() => beep(990, .08, 'sine'), 70); } };

  // ---------- lokalna igra protiv botova ----------
  class LocalGame {
    constructor(mode, level, name, kind, target, low, akuze) {
      this.mode = mode; this.level = level; this.local = true; this.kind = kind || 'briskula'; this.low = !!low; this.target = target || 41; this.akuze = akuze !== false;
      // turnir: briškula → trešeta → chi fa meno, ukupni bodovi po mjestu u svakoj igri
      this.tour = this.kind === 'turnir' ? TR.newTour(mode) : null;
      if (this.tour) { this.kind = TR.stageKind(this.tour); this.low = TR.stageLow(this.tour); }
      this.E = engOf(this.kind); this.B = botOf(this.kind);
      const botNames = E.shuffle(['Jure', 'Mare', 'Ante', 'Luce', 'Frane', 'Tonka']);
      this.names = [name || 'Ti'].concat(botNames.slice(0, mode - 1).map(n => 'Bot ' + n));
      this.avs = this.names.map((n, i) => i ? AV.forName(n) : null);
      this.wins = Array(mode === 4 && !solo(this.kind) ? 2 : mode).fill(0);
      this.signals = []; this.dealer = Math.floor(Math.random() * mode) - 1;
      this.start();
    }
    start() {
      if (this.tour) {
        if (this.tour.done) this.tour = TR.newTour(this.mode);
        const k = TR.stageKind(this.tour);
        this.low = TR.stageLow(this.tour);
        if (k !== this.kind) {
          this.kind = k; this.E = engOf(k); this.B = botOf(k);
          this.wins = Array(this.mode === 4 && !solo(k) ? 2 : this.mode).fill(0);
        }
      }
      this.dealer = (this.dealer + 1) % this.mode;
      this.kvStop();
      // kviz: pitanja iz zadnjih partija se ne ponavljaju odmah (pamti se u pregledniku)
      const kvUsed = this.kind === 'kviz' ? store.get('kvUsed', []) : undefined;
      this.st = this.E.newGame(this.mode, { names: this.names, bots: this.names.map((_, i) => i > 0), dealer: this.dealer, low: this.low, target: this.target, akuze: this.tour ? true : this.akuze, exclude: kvUsed });
      if (this.kind === 'kviz') store.set('kvUsed', kvUsed.concat(this.st.qs.map(q => q.id)).slice(-800));
      this.counted = false; this.t0 = Date.now(); // trajanje partije (sati igranja u statistici)
      this.signals = [];
      this.emit(); this.schedule();
    }
    view() {
      return {
        type: 'room', local: true, code: null, mode: this.mode, level: this.level, low: this.low, kind: this.kind, target: this.target, host: true, you: 0, wins: this.wins, tour: this.tour,
        seats: this.names.map((n, i) => ({ name: n, bot: i > 0, connected: true, av: i ? this.avs[i] : myAv(), st: i || !loggedIn() ? null : statSum(acc.user.stats), cos: i ? null : myCos() })),
        game: this.E.viewFor(this.st, 0), signals: this.signals.slice(-6),
      };
    }
    emit() {
      const st = this.st;
      // kraj partije: pobjeda se upiše jednom (poker može završiti i kad svi odustanu)
      if (st.phase === 'over' && !this.counted) {
        this.counted = true;
        if (!st.result.draw) this.wins[sideOf(this.kind, this.mode, st.result.winners[0])]++;
        if (this.tour && !this.tour.done) TR.record(this.tour, this.kind, st.result);
        reportBotGame(this.kind, this.low, st.result.draw ? 'd' : st.result.winners.includes(0) ? 'w' : 'l', this.mode, Date.now() - this.t0, this.level);
        if (this.tour && this.tour.done) {
          const sd = TR.standings(this.tour);
          reportBotGame('turnir', false, sd.every(x => x.place === 1) ? 'd' : sd.find(x => x.p === 0).place === 1 ? 'w' : 'l');
        }
      }
      onRoom(this.view());
    }
    kvStop() { (this.kvB || []).forEach(clearTimeout); this.kvB = []; this.kvQ = -1; }
    // kviz: svi odgovaraju istodobno; botovi svaki u svoje vrijeme, pitanje se zatvori kad istekne vrijeme
    kvSchedule() {
      const st = this.st;
      if (st.phase === 'collect') { this.kvStop(); this.timer = setTimeout(() => { KV.collect(st); this.emit(); this.schedule(); }, st.wait); }
      else if (st.phase === 'play') {
        this.timer = setTimeout(() => { if (KV.timeUp(st)) { this.emit(); this.schedule(); } }, Math.max(0, st.qEnd - Date.now()) + 150);
        if (this.kvQ !== st.trickNo) {
          this.kvStop(); this.kvQ = st.trickNo;
          st.players.forEach((pl, p) => {
            if (!p) return;
            const pick = KVB.plan(st, p, this.level);
            this.kvB.push(setTimeout(() => { if (this.st === st && st.phase === 'play' && this.kvQ === st.trickNo && KV.play(st, p, pick.move)) { this.emit(); this.schedule(); } }, Math.min(pick.delay, st.qTime - 50)));
          });
        }
      } else this.kvStop();
    }
    schedule() {
      clearTimeout(this.timer);
      const st = this.st;
      if (this.kind === 'kviz') return this.kvSchedule();
      // kamen, škare, papir: bot bira sam (ne vidi moj odabir); nakon otkrivanja pauza pa novi krug
      if (this.kind === 'ksp') {
        if (st.phase === 'collect') this.timer = setTimeout(() => { if (this.E.collect(st)) { this.emit(); this.schedule(); } }, 2600);
        else if (st.phase === 'play' && !st.picks[1]) this.timer = setTimeout(() => {
          if (this.E.play(st, 1, this.B.choose(this.E.viewFor(st, 1), this.level))) { this.emit(); this.schedule(); }
        }, st.picks[0] ? 300 + Math.random() * 400 : 700 + Math.random() * 1100);
        return;
      }
      const pk = this.kind === 'poker', cj = this.kind === 'covjece';
      // šah: bot odgovara na moju ponudu remija dok sam ja na potezu
      if (this.kind === 'sah' && st.phase === 'play' && st.turn === 0 && st.offer === 0) {
        this.timer = setTimeout(() => {
          const a = this.B.choose(this.E.viewFor(st, 1), this.level);
          if (this.E.play(st, 1, a === 'draw' ? 'draw' : 'decline')) { if (a !== 'draw') this.signals.push({ id: Math.random(), from: -1, text: st.players[1].name + ' odbija remi.' }); this.emit(); this.schedule(); }
        }, 900);
        return;
      }
      if (st.phase === 'collect') this.timer = setTimeout(() => {
        this.E.collect(st);
        this.emit(); this.schedule();
      }, this.kind === 'treseta' ? 1000 : pk ? 1000 : cj ? 850 : 1350);
      else if (st.phase === 'play' && st.turn !== 0) this.timer = setTimeout(() => {
        const c = this.B.choose(this.E.viewFor(st, st.turn), this.level);
        this.E.play(st, st.turn, c); this.emit(); this.schedule();
      }, this.kind === 'treseta' ? 400 + Math.random() * 300 : pk ? 700 + Math.random() * 600 : cj ? 450 + Math.random() * 250 : this.kind === 'sah' ? 250 + Math.random() * 300 : this.kind === 'niz' || this.kind === 'xo' ? 450 + Math.random() * 350 : 650 + Math.random() * 450);
    }
    play(c) { if (this.E.play(this.st, 0, c)) { this.emit(); this.schedule(); } }
    next() {
      const st = this.st;
      if (st.phase !== 'hand') return;
      // poker: ako sam ispao/la, botovi odigraju ostatak odmah (da se zna poredak)
      if (this.kind === 'poker' && st.players[0].out) PB.finish(st, this.level);
      else this.E.nextHand(st);
      this.signals = []; this.emit(); this.schedule();
    }
    signal(text, team) {
      this.signals.push({ id: Math.random(), from: 0, text, team: team ? 0 : null });
      this.emit();
    }
    rematch() { this.start(); }
    leave() {
      clearTimeout(this.timer); this.kvStop();
      // poker napušten prije kraja: ulog je izgubljen (kao i online)
      if (this.kind === 'poker' && this.st.phase !== 'over' && !this.counted) { this.counted = true; reportBotGame('poker', false, 'l', this.mode, Date.now() - this.t0, this.level); }
    }
  }

  // ---------- online veza ----------
  class Net {
    constructor() {
      this.token = store.get('token', null); this.q = []; this.retry = 0; this.alive = true; this.ok = false;
      this.connect();
    }
    connect() {
      const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + location.pathname.replace(/[^/]*$/, '') + 'ws';
      let ws;
      try { ws = new WebSocket(url); } catch { return this.later(); }
      this.ws = ws;
      ws.onopen = () => {
        this.retry = 0; this.ok = true;
        ws.send(JSON.stringify(Object.assign(profileMsg(), { type: 'hello', token: this.token, auth: store.get('auth', null) || undefined, hidden: document.visibilityState === 'hidden' })));
        if (live.sub) ws.send(JSON.stringify({ type: 'live' }));
        const q = this.q; this.q = []; q.forEach(m => ws.send(JSON.stringify(m)));
        render();
      };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'welcome') {
          this.token = m.token; store.set('token', m.token);
          // ponovno spajanje usred partije protiv botova: server opet zna da igram (prijatelji, sati igranja)
          if (ctrl instanceof LocalGame && room && loggedIn()) this.send({ type: 'botGame', kind: ctrl.kind, low: ctrl.low, mode: ctrl.mode, ago: Date.now() - ctrl.t0 });
          soloSent = null; soloSync();
        }
        else if (m.type === 'room') { if (m.imgs) Object.assign(imgCache, m.imgs); if (ctrl === this) onRoom(m); }
        else if (m.type === 'left') { if (ctrl === this) { room = null; chat.open = false; render(); } }
        // server nas više nema ni u jednoj sobi (obrisana dok nismo bili spojeni ili je server ponovno pokrenut): ne ostavljaj prikaz sobe koje nema
        else if (m.type === 'roomGone') { if (ctrl === this && room) { room = null; chat.open = false; modal = null; render(); toast('Soba više ne postoji. Napravi novu ili uđi u drugu.', 4000); } }
        else if (m.type === 'error') { sug.busy = false; toast(m.msg); }
        else if (m.type === 'info') toast(m.msg);
        else if (m.type === 'auth') { store.set('auth', m.token); if (m.fresh) toast('Račun je napravljen. Dobrodošao/la!'); }
        else if (m.type === 'account') onAccount(m);
        else if (m.type === 'myProfile') onMyProfile(m);
        else if (m.type === 'authError') { acc.err = m.msg; acc.busy = false; if (modal === 'account' || mustLogin()) render(); else toast(m.msg); }
        else if (m.type === 'invite') showInvite(m);
        else if (m.type === 'history') { acc.hist = m; acc.game = null; if (modal === 'history') render(); }
        else if (m.type === 'game') { acc.game = m.game; if (modal === 'history') render(); }
        else if (m.type === 'userInfo') { if (m.imgs) Object.assign(imgCache, m.imgs); acc.prof = m.user; if (modal === 'profile') render(); }
        else if (m.type === 'adminReset') { acc.reset = m; if (modal === 'account') render(); }
        else if (m.type === 'tgLink') { acc.tgUrl = { url: m.url, t: Date.now() }; acc.tgReq = false; if (modal === 'account') render(); }
        else if (m.type === 'sugList') { sug.list = m.list; if (acc.user) acc.user.sugN = m.list.filter(x => !x.done).length; if (modal === 'sug' || !room) render(); }
        else if (m.type === 'sugMine') { sug.mine = m.list; if (acc.user) acc.user.sugRes = 0; if (modal === 'sug' || !room) render(); }
        else if (m.type === 'sugOk') { sug.sent = true; sug.busy = false; sug.draft = ''; if (modal === 'sug') render(); toast('Hvala na prijedlogu!'); }
        else if (m.type === 'kvList') { kvRooms = m.rooms || []; kvListPaint(); }
        else if (m.type === 'liveList') { if (m.imgs) Object.assign(imgCache, m.imgs); live.games = m.games || []; livePaint(); }
        else if (m.type === 'watchEnd') { if (ctrl === this && room && room.spec) { room = null; chat.open = false; if (modal !== 'live') modal = null; render(); } if (m.msg) toast(m.msg, 3500); }
        else if (m.type === 'skokTop') { if (m.imgs) Object.assign(imgCache, m.imgs); skTop = m; skTopAt = Date.now(); skTopPaint(); }
        else if (m.type === 'kriz') krizOpen(m);
        else if (m.type === 'farma' || m.type === 'farmaFriends' || m.type === 'farmaVisit' || m.type === 'farmaTop' || m.type === 'farmaErr' || m.type === 'farmaScout' || m.type === 'farmaBattleGo' || m.type === 'farmaBattle' || m.type === 'farmaBurza' || m.type === 'farmaKlan') {
          if (m.imgs) Object.assign(imgCache, m.imgs);
          if (m.type === 'farma' && acc.user) { const f = m.f, fm = acc.user.fm || {}; acc.user.fm = Object.assign({}, fm, { lv: f.lv, xp: f.xp, c: f.c, box: f.box.length, h: f.st.h }); }
          if (farmaRun) farmaRun.msg(m);
          else if (m.note) toast(m.note, 4000);
          else if (m.type === 'farmaErr') toast(m.msg);
        }
        else if (m.type === 'krizChk' || m.type === 'krizHint' || m.type === 'krizWrong' || m.type === 'krizDone') { if (krizRun) krizRun.msg(m); if (m.type === 'krizDone') kzTopAt = 0; }
        else if (m.type === 'krizTop') { if (m.imgs) Object.assign(imgCache, m.imgs); kzTop[m.cat] = m; kzTopPaint(); }
        else if (m.type === 'galebTop') { if (m.imgs) Object.assign(imgCache, m.imgs); gbTop = m; gbTopAt = Date.now(); gbTopPaint(); }
        else if (m.type === 'galebSaved') { gbTopAt = 0; if (m.rec) toast('🏆 Novi rekord u Galebu je spremljen na račun!'); }
        else if (m.type === 'zmijaTop') { if (m.imgs) Object.assign(imgCache, m.imgs); zmTop = m; zmTopAt = Date.now(); zmTopPaint(); }
        else if (m.type === 'zmijaSaved') { zmTopAt = 0; if (m.rec) toast('🏆 Novi rekord u Zmiji je spremljen na račun!'); }
        else if (m.type === 'skokRep') { if (m.err) { toast(m.err); skTopPaint(); } else startSkokReplay(m); }
        else if (m.type === 'skokSaved') { skTopAt = 0; if (m.rec) toast('🏆 Novi rekord u Skakavcu je spremljen na račun!'); else if (m.norep) toast('Rezultat nije ušao na ljestvicu jer nema ispravne snimke igre. Osvježi stranicu i pokušaj ponovno.'); }
        else if (m.type === 'kvTop') { if (m.imgs) Object.assign(imgCache, m.imgs); kvTop = m; kvTopPaint(); }
        else if (m.type === 'poke') onPoke(m);
        else if (m.type === 'poked') toast('👉 ' + m.name + ' je bocnut/a!');
        else if (m.type === 'dm' || m.type === 'dmMsg' || m.type === 'dmSeen' || m.type === 'dmRead' || m.type === 'dmReact') onDm(m);
        else if (m.type === 'lobbyDenied') { lobbyReset(); render(); }
        else if (m.type === 'lobby' || m.type === 'lobbyMsg' || m.type === 'lobbyDel' || m.type === 'lobbyWho' || m.type === 'lobbyReact') onLobby(m);
      };
      ws.onclose = () => { this.ok = false; if ((ctrl === this && room) || mustLogin()) render(); this.later(); };
    }
    later() { if (!this.alive) return; this.retry++; setTimeout(() => this.connect(), Math.min(8000, 500 * this.retry)); }
    send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); else this.q.push(m); }
    play(c) { this.send({ type: 'play', card: c }); }
    signal(text, team) { this.send({ type: 'signal', text, team }); }
    chat(text) { this.send({ type: 'chat', text }); }
    rematch() { this.send({ type: 'start', fillBots: true }); } // tko je izašao, mjesto preuzima bot
    next() { this.send({ type: 'next' }); }
    leave() { this.send({ type: 'leave' }); }
  }
  let net = null;
  function getNet() { if (!net) net = new Net(); return net; }

  // ---------- stanje ----------
  let prev = null;
  const seenSignals = new Map();
  function onRoom(r) {
    // timer za potez: server šalje koliko je ostalo, ovdje to pretvaramo u lokalni rok
    r.turnDeadline = r.turnLeft != null ? Date.now() + r.turnLeft : 0;
    // kviz: rok za odgovor na pitanje
    r.qDeadline = r.game && r.game.kind === 'kviz' && r.game.phase === 'play' ? Date.now() + r.game.qLeft : 0;
    r.clockAt = Date.now(); // šah: vrijeme na satu je izmjereno sada
    const old = room; room = r;
    const g = r.game, og = old && old.game;
    if (g && og) {
      if (g.kind === 'kviz' && og.kind === 'kviz') kvSound(g, og);
      else if (g.kind === 'covjece' && og.kind === 'covjece') cjSound(g, og);
      else if (g.kind === 'sah' && og.kind === 'sah') sahSound(g, og);
      else if (g.kind === 'niz' && og.kind === 'niz') nizSound(g, og);
      else if (g.kind === 'xo' && og.kind === 'xo') nizSound(g, og);
      else if (g.kind === 'ksp' && og.kind === 'ksp') kspSound(g, og);
      else if (g.trick.length > og.trick.length || (g.kind === 'poker' && g.log && og.log && g.trickNo > og.trickNo && g.log.length && g.log[g.log.length - 1].p >= 0)) sfx.play();
      if (g.phase === 'play' && g.turn === g.you && !(og.phase === 'play' && og.turn === og.you)) sfx.turn();
      if (g.phase === 'over' && og.phase !== 'over') setTimeout(() => sfx.win(), 200);
    }
    for (const s of r.signals || []) if (!seenSignals.has(s.id)) seenSignals.set(s.id, Date.now());
    chatUpdate(r, old);
    if (pendingInv.length && !r.local && r.code && net) { pendingInv.forEach(id => net.send({ type: 'invite', id })); pendingInv = []; }
    render();
  }

  // ---------- partije uživo: popis i gledanje ----------
  // Server šalje popis partija koje upravo traju; gledatelj vidi samo stol (bez karata u ruci) i ne igra.
  const live = { sub: false, games: null };
  function liveSub() { if (!live.sub && !window.BRK_OFFLINE) { live.sub = true; getNet().send({ type: 'live' }); } }
  const liveN = () => (live.games || []).length;
  function liveBtnHtml() { return `👁 Gledaj partije uživo${liveN() ? ` <span class="live-n">${liveN()}</span>` : ''}`; }
  function livePaint() {
    const b = document.getElementById('liveBtn'); if (b) b.innerHTML = liveBtnHtml();
    if (modal === 'live') renderModal();
  }
  const liveIcon = k => ({ briskula: '🃏', treseta: '🂡', poker: '♠️', turnir: '🏆', covjece: '🎲', kviz: '❓', sah: '♞', niz: '🔴', xo: '❌', ksp: '✊' }[k] || '🃏');
  function liveAgo(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'upravo počela' : 'traje ' + m + ' min'; }
  function liveHtml() {
    const gs = live.games;
    const rows = !gs ? '<p class="muted">Učitavanje…</p>' : !gs.length ? '<p class="muted live-empty">Trenutno nitko ne igra online. Napravi sobu i pozovi prijatelje, ili navrati malo kasnije.</p>'
      : `<ul class="live-list">${gs.map(x => {
        const what = whatName(x.kind, x.low) + (x.kind === 'turnir' ? ' (' + (KIND_NAMES[x.stage] || '') + ')' : '');
        const pairs = x.mode === 4 && !solo(x.stage);
        const names = pairs ? [[0, 2], [1, 3]].map(t => t.map(i => esc(x.players[i].name)).join(' & ')).join(' <i>vs</i> ') : x.players.map(p => esc(p.name)).join(', ');
        return `<li class="${x.code === (room && room.code) ? 'cur' : ''}">
          <div class="live-av">${x.players.map(p => avatar(p, 'xs')).join('')}</div>
          <div class="live-txt"><b>${liveIcon(x.kind)} ${esc(what)} · ${esc(modeName(x.stage, x.mode, true))}</b>
            <span class="live-pl">${names}</span>
            <span class="muted">${liveAgo(x.at)}${x.hand > 1 ? ' · ' + x.hand + '. ruka' : ''}${x.watchers ? ' · 👁 ' + x.watchers : ''}</span></div>
          <button class="small" data-watch="${esc(x.code)}">Gledaj</button></li>`;
      }).join('')}</ul>`;
    return `<h2>👁 Partije uživo</h2>
      <p class="muted" style="margin-top:-6px">Gledaj kako drugi igraju. Kao gledatelj vidiš stol, odigrane karte i rezultat, ali ne i karte u rukama igrača.</p>
      ${rows}
      <button id="close" style="width:100%;margin-top:10px">Zatvori</button>`;
  }
  function bindLive(el) { el.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => watchGame(b.dataset.watch)); }
  function watchGame(code) {
    if (room && room.code === code) { modal = null; return render(); }
    if (room && !room.spec && room.game && room.game.phase !== 'over' && !confirmLeave()) return;
    if (room) leave();
    modal = null;
    if (!S.name) { S.name = 'Igrač' + Math.floor(Math.random() * 900 + 100); save(); }
    ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'watch', code });
    render();
  }
  // traka na vrhu za gledatelja i broj gledatelja za igrače
  function specBar(r) {
    if (r.spec) return `<div class="spec-bar">👁 Gledaš partiju${r.watchers && r.watchers.length > 1 ? ` · još ${r.watchers.length - 1} ${r.watchers.length - 1 === 1 ? 'gledatelj' : 'gledatelja'}` : ''}<button class="ghost small" id="specLive">Druge partije</button><button class="small" id="specOut">Izađi</button></div>`;
    return '';
  }
  function bindSpecBar() {
    const o = $app.querySelector('#specOut'); if (o) o.onclick = leave;
    const l = $app.querySelector('#specLive'); if (l) l.onclick = () => { liveSub(); modal = 'live'; render(); };
  }
  const watchTag = r => r.watchers && r.watchers.length && !r.spec ? `<span class="watch-n" title="Gledaju: ${esc(r.watchers.join(', '))}">👁 ${r.watchers.length}</span>` : '';

  // ---------- chat (samo online sobe) ----------
  const CHAT_MAX = 200;
  const chat = { open: false, read: {}, el: null, key: '', rpick: null };
  const chatKey = (r, m) => 'c:' + r.code + ':' + m.id;
  function chatUnread(r) {
    if (!r || !r.chat) return 0;
    const last = chat.read[r.code] || 0;
    return r.chat.filter(m => m.id > last && m.from !== r.you).length;
  }
  function chatUpdate(r, old) {
    const msgs = r.chat || [];
    const sameRoom = old && old.code === r.code;
    const fresh = msgs.filter(m => !seenSignals.has(chatKey(r, m)));
    // poruke koje su već bile kad smo ušli u sobu ne iskaču kao mjehurići
    for (const m of msgs) if (!seenSignals.has(chatKey(r, m))) seenSignals.set(chatKey(r, m), sameRoom ? Date.now() : 0);
    if (!(r.code in chat.read)) chat.read[r.code] = sameRoom ? 0 : msgs.reduce((a, m) => Math.max(a, m.id), 0);
    if (chat.open) chat.read[r.code] = msgs.reduce((a, m) => Math.max(a, m.id), chat.read[r.code]);
    if (sameRoom && fresh.some(m => m.from !== r.you)) {
      if (!chat.open) {
        sfx.chat();
        const m = fresh.filter(x => x.from !== r.you).pop();
        if (!r.game) toast(m.name + ': ' + (m.text.length > 60 ? m.text.slice(0, 60) + '…' : m.text));
      }
    }
  }
  function chatBtn() {
    if (!room || room.local || !room.code) return '';
    const n = chatUnread(room);
    return `<button class="ghost small chat-btn ${chat.open ? 'on' : ''}" id="chatBtn" aria-label="Chat">💬${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</button>`;
  }
  function bindChatBtn() {
    const b = $app.querySelector('#chatBtn');
    if (b) b.onclick = () => setChat(!chat.open);
  }
  function setChat(open) {
    chat.open = open;
    if (open) { dm.with = null; lobby.open = false; }
    if (open && room) chat.read[room.code] = (room.chat || []).reduce((a, m) => Math.max(a, m.id), 0);
    render();
    if (open && chat.el && window.matchMedia('(min-width: 900px)').matches) chat.el.querySelector('input').focus();
  }
  function renderChat() {
    const show = chat.open && room && !room.local && room.code;
    document.body.classList.toggle('chat-open', !!show);
    // kviz: na mobitelu chat je niža traka pa se ispod nje i dalje vidi pitanje i može odgovarati
    document.body.classList.toggle('chat-kv', !!(show && room.game && room.game.kind === 'kviz'));
    if (!show) { if (chat.el) chat.el.hidden = true; return; }
    if (!chat.el) {
      const el = chat.el = document.createElement('div');
      el.id = 'chat'; el.className = 'chat';
      el.innerHTML = `<div class="chat-head"><b>Chat</b><span class="muted" id="chatRoom"></span><button class="ghost small" id="chatClose" aria-label="Zatvori">✕</button></div>
        <div class="chat-list" id="chatList"></div>
        <form class="chat-form" id="chatForm" autocomplete="off">
          <input id="chatIn" maxlength="${CHAT_MAX}" placeholder="Napiši poruku…" enterkeyhint="send">
          <button type="submit">Pošalji</button>
        </form>
        <p class="muted chat-spec">👁 Gledatelji mogu čitati chat, ali ne i pisati.</p>`;
      document.body.appendChild(el);
      el.querySelector('#chatClose').onclick = () => setChat(false);
      // emoji reakcije na poruke u sobi (kao u grupnom chatu)
      el.querySelector('#chatList').onclick = e => {
        const b = e.target.closest('[data-rx],[data-rxadd]'); if (!b || !room) return;
        if (b.dataset.rxadd) chat.rpick = chat.rpick === +b.dataset.rxadd ? null : +b.dataset.rxadd;
        else { if (net) net.send({ type: 'chatReact', id: +b.dataset.mid, e: b.dataset.rx }); chat.rpick = null; }
        chat.key = ''; renderChat();
      };
      el.querySelector('#chatForm').onsubmit = e => {
        e.preventDefault();
        const inp = el.querySelector('#chatIn');
        const t = inp.value.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
        if (!t || !ctrl || !ctrl.chat) return;
        ctrl.chat(t); inp.value = '';
      };
      chat.key = '';
    }
    chat.el.hidden = false;
    chat.el.classList.toggle('spec', !!room.spec);
    const msgs = room.chat || [];
    const me = acc.user ? acc.user.id : 0, canRx = !!me && room.you >= 0;
    const key = room.code + ':' + msgs.map(m => m.id).join(',') + ':' + room.you + ':' + room.seats.map(s => s ? s.av : '').join(',') + ':' + reKey(msgs) + ':' + chat.rpick + ':' + me;
    if (key === chat.key) return;
    chat.key = key;
    chat.el.querySelector('#chatRoom').textContent = 'soba ' + room.code;
    const list = chat.el.querySelector('#chatList');
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.innerHTML = msgs.length ? msgs.map(m => {
      const mine = m.from === room.you;
      const time = new Date(m.t).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' });
      const dot = room.mode === 4 ? `<span class="dot t${m.from % 2}"></span>` : '';
      const st = room.seats[m.from];
      const av = st ? avatar(st, 'xs') : '';
      return `<div class="msg ${mine ? 'mine' : ''}"><div class="who">${av}${dot}${mine ? 'Ti' : esc(m.name)} <span class="t">${time}</span></div><div class="txt">${esc(m.text)}</div>${canRx ? reactsHtml(m, me, chat.rpick === m.id) : roReactsHtml(m)}</div>`;
    }).join('') : '<p class="muted chat-empty">Još nema poruka. Pozdravi ostale!</p>';
    if (atBottom || msgs.length && msgs[msgs.length - 1].from === room.you) list.scrollTop = list.scrollHeight;
  }

  // ---------- emoji reakcije na poruke (grupni chat i poruke prijateljima) ----------
  const REACTS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
  // ispod poruke: postojeće reakcije (klik = uključi/isključi svoju) + gumb za dodavanje, a otvoren izbornik ima svih 6
  function reactsHtml(x, me, picking) {
    const re = x.re || {};
    const chips = Object.keys(re).filter(e => re[e].length).map(e => `<button class="rx ${re[e].includes(me) ? 'on' : ''}" data-rx="${e}" data-mid="${x.id}">${e}${re[e].length > 1 ? ` <span>${re[e].length}</span>` : ''}</button>`).join('');
    const pick = picking ? `<div class="rx-pick">${REACTS.map(e => `<button data-rx="${e}" data-mid="${x.id}">${e}</button>`).join('')}</div>` : '';
    return `<div class="rxs">${chips}<button class="rx add ${picking ? 'on' : ''}" data-rxadd="${x.id}" aria-label="Reakcija" title="Reakcija">${picking ? '✕' : '☺︎+'}</button></div>${pick}`;
  }
  // gledatelji samo vide reakcije
  function roReactsHtml(x) {
    const re = x.re || {}, ks = Object.keys(re).filter(e => re[e].length);
    return ks.length ? `<div class="rxs">${ks.map(e => `<span class="rx">${e}${re[e].length > 1 ? ` <span>${re[e].length}</span>` : ''}</span>`).join('')}</div>` : '';
  }
  const reKey = msgs => msgs.map(x => x.re ? JSON.stringify(x.re) : '').join('|');

  const DM_MAX = 500;
  const dm = { with: null, conv: {}, el: null, key: '' }; // conv[id] = { msgs, seen }
  const friendById = id => acc.friends.find(f => f.id === id);
  const dmVisible = () => !!dm.with && loggedIn() && document.visibilityState === 'visible';
  function openDm(id) {
    const f = friendById(id);
    if (!f || f.status !== 'ok' || !net) return;
    dm.with = id; chat.open = false; lobby.open = false; modal = null; f.unread = 0;
    net.send({ type: 'dmOpen', id });
    hideDmNote();
    render();
    if (dm.el && window.matchMedia('(min-width: 900px)').matches) dm.el.querySelector('input').focus();
  }
  function closeDm() { dm.with = null; render(); }
  function onDm(m) {
    const id = m.with;
    const cv = dm.conv[id] || (dm.conv[id] = { msgs: [], seen: 0 });
    const f = friendById(id);
    if (m.type === 'dm') { cv.msgs = m.msgs || []; cv.seen = m.seen || 0; cv.loaded = true; }
    else if (m.type === 'dmSeen') cv.seen = Math.max(cv.seen, m.seen || 0);
    else if (m.type === 'dmRead') { if (f) f.unread = 0; }
    else if (m.type === 'dmReact') { const x = cv.msgs.find(y => y.id === m.mid); if (x) { if (Object.keys(m.re).length) x.re = m.re; else delete x.re; } return renderDm(); }
    else if (m.type === 'dmMsg') {
      const x = m.msg;
      if (!cv.msgs.some(y => y.id === x.id)) cv.msgs.push(x);
      if (cv.msgs.length > 200) cv.msgs.shift();
      const mine = acc.user && x.f === acc.user.id;
      if (!mine) {
        if (dm.with === id && dmVisible()) net.send({ type: 'dmRead', id });
        else {
          if (f) f.unread = (f.unread || 0) + 1;
          if (f) f.last = x.at;
          sfx.chat();
          if (dm.with !== id) showDmNote(f || { id, name: m.from || m.uname }, x.t);
        }
      }
    }
    if (m.type === 'dm' || m.type === 'dmSeen') return renderDm();
    if (!room || !room.game || modal === 'friends') render(); else renderDm();
  }
  // obavijest o novoj poruci (kad razgovor nije otvoren)
  function showDmNote(f, text) {
    let el = document.getElementById('dmNote');
    if (!el) { el = document.createElement('div'); el.id = 'dmNote'; el.className = 'invite dm-note'; document.body.appendChild(el); }
    el.innerHTML = `<div>💬 <b>${esc(f.name)}</b><br><span class="muted">${esc(text.length > 80 ? text.slice(0, 80) + '…' : text)}</span></div>
      <button class="small" id="dmGo">Odgovori</button><button class="ghost small" id="dmX" aria-label="Zatvori">✕</button>`;
    el.hidden = false;
    clearTimeout(showDmNote.t); showDmNote.t = setTimeout(hideDmNote, 9000);
    el.querySelector('#dmX').onclick = hideDmNote;
    el.querySelector('#dmGo').onclick = () => openDm(f.id);
  }
  // 👉 Bocni: prijatelj ti je zatresao ekran
  function poke(id) { if (net && id) net.send({ type: 'poke', id }); }
  function onPoke(m) {
    const b = document.body;
    b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    clearTimeout(onPoke.t); onPoke.t = setTimeout(() => b.classList.remove('shake'), 900);
    try { navigator.vibrate && navigator.vibrate([120, 60, 120, 60, 200]); } catch { }
    beep(300, .09, 'square'); setTimeout(() => beep(300, .09, 'square'), 140);
    let el = document.getElementById('pokeNote');
    if (!el) { el = document.createElement('div'); el.id = 'pokeNote'; el.className = 'invite poke-note'; document.body.appendChild(el); }
    el.innerHTML = `<div>👉 <b>${esc(m.name)}</b> te bocka!</div>
      <button class="small" id="pokeBack">👉 Bocni natrag</button>${friendById(m.from) ? '<button class="ghost small" id="pokeMsg" aria-label="Poruka">💬</button>' : ''}<button class="ghost small" id="pokeX" aria-label="Zatvori">✕</button>`;
    el.hidden = false;
    const hide = () => { el.hidden = true; };
    clearTimeout(onPoke.h); onPoke.h = setTimeout(hide, 8000);
    el.querySelector('#pokeX').onclick = hide;
    el.querySelector('#pokeBack').onclick = () => { hide(); poke(m.from); };
    const pm = el.querySelector('#pokeMsg'); if (pm) pm.onclick = () => { hide(); openDm(m.from); };
  }
  function hideDmNote() { const el = document.getElementById('dmNote'); if (el) el.hidden = true; }
  function dmTime(t) {
    const d = new Date(t), now = new Date();
    const hm = d.toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return hm;
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'jučer ' + hm;
    return d.getDate() + '.' + (d.getMonth() + 1) + '. ' + hm;
  }
  function renderDm() {
    const f = dm.with && loggedIn() && friendById(dm.with);
    const show = !!(f && f.status === 'ok');
    if (show) document.body.classList.add('chat-open');
    else if (!(chat.open && room && !room.local && room.code) && !lobbyShown()) document.body.classList.remove('chat-open');
    if (!show) { if (dm.el) dm.el.hidden = true; return; }
    if (!dm.el) {
      const el = dm.el = document.createElement('div');
      el.id = 'dm'; el.className = 'chat dm';
      el.innerHTML = `<div class="chat-head"><span id="dmAv"></span><span class="dm-who"><b id="dmName"></b><span class="muted" id="dmSub"></span></span><button class="ghost small" id="dmPoke" aria-label="Bocni" title="Bocni (zatrese mu/joj ekran)">👉</button><button class="ghost small" id="dmBack" aria-label="Prijatelji">👥</button><button class="ghost small" id="dmClose" aria-label="Zatvori">✕</button></div>
        <div class="chat-list" id="dmList"></div>
        <form class="chat-form" id="dmForm" autocomplete="off">
          <input id="dmIn" maxlength="${DM_MAX}" placeholder="Poruka…" enterkeyhint="send">
          <button type="submit">Pošalji</button>
        </form>`;
      document.body.appendChild(el);
      el.querySelector('#dmClose').onclick = closeDm;
      el.querySelector('#dmPoke').onclick = () => poke(dm.with);
      el.querySelector('#dmBack').onclick = () => { dm.with = null; modal = 'friends'; render(); };
      el.querySelector('#dmList').onclick = e => {
        const b = e.target.closest('[data-rx],[data-rxadd]'); if (!b || !dm.with) return;
        if (b.dataset.rxadd) { dm.rpick = dm.rpick === +b.dataset.rxadd ? null : +b.dataset.rxadd; renderDm(); return; }
        net.send({ type: 'dmReact', id: dm.with, mid: +b.dataset.mid, e: b.dataset.rx }); dm.rpick = null; renderDm();
      };
      el.querySelector('#dmForm').onsubmit = e => {
        e.preventDefault();
        const inp = el.querySelector('#dmIn');
        const t = inp.value.replace(/\s+/g, ' ').trim().slice(0, DM_MAX);
        if (!t || !dm.with || !net) return;
        net.send({ type: 'dmSend', id: dm.with, text: t }); inp.value = '';
      };
      dm.key = '';
    }
    dm.el.hidden = false;
    const cv = dm.conv[f.id] || { msgs: [], seen: 0 };
    const head = f.id + ':' + f.name + ':' + f.av + ':' + friendWhere(f);
    if (dm.head !== head) {
      dm.head = head;
      dm.el.querySelector('#dmAv').innerHTML = avatar({ av: f.av, name: f.name }, '', `<span class="pres ${f.at ? 'on' : ''}"></span>`);
      dm.el.querySelector('#dmName').textContent = f.name;
      dm.el.querySelector('#dmSub').textContent = friendWhere(f);
      dm.el.querySelector('#dmPoke').hidden = !f.at;
    }
    const me = acc.user.id;
    const lastMine = cv.msgs.filter(x => x.f === me).pop();
    const seenId = lastMine && cv.seen >= lastMine.id ? lastMine.id : 0;
    const key = f.id + ':' + cv.msgs.map(x => x.id).join(',') + ':' + seenId + ':' + !!cv.loaded + ':' + reKey(cv.msgs) + ':' + dm.rpick;
    if (key === dm.key) return;
    const switched = !dm.key.startsWith(f.id + ':');
    dm.key = key;
    const list = dm.el.querySelector('#dmList');
    const atBottom = switched || list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.innerHTML = cv.msgs.length ? cv.msgs.map(x => {
      const mine = x.f === me;
      return `<div class="msg ${mine ? 'mine' : ''}"><div class="who">${mine ? 'Ti' : esc(f.name)} <span class="t">${dmTime(x.at)}</span></div><div class="txt">${esc(x.t)}</div>${reactsHtml(x, me, dm.rpick === x.id)}${x.id === seenId ? '<div class="seen">Viđeno ✓</div>' : ''}</div>`;
    }).join('') : `<p class="muted chat-empty">${cv.loaded ? 'Još nema poruka. Napiši nešto ' + esc(f.name) + '!' : 'Učitavanje…'}</p>`;
    if (atBottom || (cv.msgs.length && cv.msgs[cv.msgs.length - 1].f === me)) list.scrollTop = list.scrollHeight;
  }
  document.addEventListener('visibilitychange', () => { if (dmVisible() && net) { const f = friendById(dm.with); if (f && f.unread) { f.unread = 0; render(); } net.send({ type: 'dmRead', id: dm.with }); } });

  // ---------- grupni chat: jedna soba za sve koji su online ----------
  // čitati mogu i gosti, pisati prijavljeni; klik na ime: dodaj za prijatelja / poruka / pozovi
  const LOBBY_MAX = 200;
  const lobby = { open: false, sub: false, loaded: false, msgs: [], users: {}, who: [], guests: 0, read: +store.get('lobbyRead', 0) || 0, view: 'chat', pick: null, el: null, key: '', fkey: '' };
  const lobbyShown = () => lobby.open && loggedIn() && !window.BRK_OFFLINE && (!room || !room.game);
  function lobbyReset() { lobby.sub = false; lobby.open = false; lobby.loaded = false; lobby.msgs = []; lobby.who = []; lobby.users = {}; lobby.pick = null; lobby.key = ''; }
  const lobbyUser = id => lobby.users[id] || { id, name: 'Igrač', uname: '', av: 'e0' };
  function lobbySub() {
    if (window.BRK_OFFLINE || lobby.sub || !loggedIn()) return;
    lobby.sub = true; getNet().send({ type: 'lobbyOpen' });
  }
  function lobbyUnread() {
    const me = acc.user ? acc.user.id : 0;
    return lobby.msgs.filter(x => x.id > lobby.read && x.f !== me).length;
  }
  function lobbyMarkRead() {
    const last = lobby.msgs.reduce((a, x) => Math.max(a, x.id), 0);
    if (last > lobby.read) { lobby.read = last; store.set('lobbyRead', last); }
  }
  const lobbyBadge = () => { const n = lobbyUnread(); return n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''; };
  const lobbyOnText = () => lobby.loaded ? (lobby.who.length + lobby.guests) + ' online' : '';
  // brojke na gumbima (bez ponovnog crtanja izbornika, da se ne izgubi upisani tekst)
  function lobbyBadges() {
    if (farmaRun) farmaRun.chatBadge();
    document.querySelectorAll('[data-lobbyb]').forEach(el => { el.innerHTML = lobbyBadge(); });
    document.querySelectorAll('[data-lobbyn]').forEach(el => { el.textContent = lobbyOnText(); });
  }
  function setLobby(open) {
    lobby.open = open; lobby.pick = null;
    if (open) { chat.open = false; dm.with = null; side.open = false; lobby.view = 'chat'; lobbySub(); lobbyMarkRead(); }
    render();
    if (open && lobby.el && loggedIn() && window.matchMedia('(min-width: 900px)').matches) lobby.el.querySelector('#lcIn').focus();
  }
  function onLobby(m) {
    if (m.imgs) Object.assign(imgCache, m.imgs);
    if (m.users) Object.assign(lobby.users, m.users);
    if (m.type === 'lobby') {
      const first = !lobby.loaded;
      lobby.msgs = m.msgs || []; lobby.who = m.who || []; lobby.guests = m.guests || 0; lobby.loaded = true;
      // prvi put: stare poruke se ne broje kao nepročitane
      if (first && !lobby.read) lobbyMarkRead();
    } else if (m.type === 'lobbyMsg') {
      if (!lobby.msgs.some(x => x.id === m.msg.id)) lobby.msgs.push(m.msg);
      if (lobby.msgs.length > 100) lobby.msgs.shift();
      if (lobbyShown() && document.visibilityState === 'visible') lobbyMarkRead();
    } else if (m.type === 'lobbyDel') lobby.msgs = lobby.msgs.filter(x => x.id !== m.id);
    else if (m.type === 'lobbyWho') { lobby.who = m.who || []; lobby.guests = m.guests || 0; }
    else if (m.type === 'lobbyReact') { const x = lobby.msgs.find(y => y.id === m.id); if (x) { if (Object.keys(m.re).length) x.re = m.re; else delete x.re; } renderLobbyChat(); return; }
    if (lobbyShown()) lobbyMarkRead();
    renderLobbyChat(); lobbyBadges();
  }
  document.addEventListener('visibilitychange', () => { if (lobbyShown() && document.visibilityState === 'visible') { lobbyMarkRead(); lobbyBadges(); } });
  // soba u koju se može pozvati iz grupnog chata (moja soba, ima slobodno mjesto, još se ne igra)
  const lobbyRoom = () => room && !room.local && room.code && !room.game && room.seats.some(s => !s || s.bot) ? room : null;
  function lobbyPickHtml() {
    const u = lobbyUser(lobby.pick), me = acc.user && acc.user.id === u.id;
    const f = loggedIn() ? friendById(u.id) : null;
    const on = lobby.who.includes(u.id);
    let btns = '';
    if (me) btns = '<span class="muted">To si ti.</span>';
    else if (!f) btns = `<button class="small" data-lc="add">+ Dodaj za prijatelja</button>`;
    else if (f.status === 'out') btns = '<span class="muted">Zahtjev za prijateljstvo je poslan.</span>';
    else if (f.status === 'in') btns = `<button class="small" data-lc="accept">Prihvati prijateljstvo</button>`;
    else {
      btns = `<button class="ghost small" data-lc="dm">💬 Poruka</button>`;
      if (f.at && f.at.open && f.at.code && !(room && room.code === f.at.code)) btns += `<button class="ghost small" data-lc="join">Pridruži se</button>`;
      if (f.at && f.at.where !== 'game' && !(room && f.at.code === room.code)) btns += `<button class="small" data-lc="invite">Pozovi u igru</button>`;
    }
    if (loggedIn()) btns = `<button class="ghost small" data-prof="${esc(u.uname)}">👤 Profil</button>` + btns;
    return `<div class="lc-pick">
      <div class="lc-pick-head">${avatar({ av: u.av, name: u.name }, 'md', on ? '<span class="pres on"></span>' : '')}
        <span class="n"><b>${esc(u.name)}</b><span class="muted">${esc(u.uname)}${f && f.status === 'ok' ? ' · prijatelj/ica' : ''}${f && f.status === 'ok' && f.at ? ' · ' + esc(friendWhere(f)) : on ? ' · online' : ''}</span></span>
        <button class="ghost small" data-lc="unpick" aria-label="Zatvori">✕</button></div>
      <div class="lc-pick-btns">${btns}</div></div>`;
  }
  function lobbyAct(a, b) {
    const u = lobbyUser(lobby.pick);
    switch (a) {
      case 'unpick': lobby.pick = null; break;
      case 'add': net.send({ type: 'friendAdd', uname: u.uname }); lobby.pick = null; break;
      case 'accept': net.send({ type: 'friendAccept', id: u.id }); lobby.pick = null; break;
      case 'dm': lobby.open = false; lobby.pick = null; openDm(u.id); return;
      case 'join': { const f = friendById(u.id); lobby.open = false; lobby.pick = null; if (f && f.at) joinRoomCode(f.at.code); break; }
      case 'invite':
        lobby.pick = null;
        if (room && !room.local && room.code) net.send({ type: 'invite', id: u.id });
        else { lobby.open = false; inviteFromMenu(u.id); }
        break;
      case 'who': lobby.view = lobby.view === 'who' ? 'chat' : 'who'; lobby.pick = null; break;
      case 'close': setLobby(false); return;
      case 'del': net.send({ type: 'lobbyDel', id: +b.dataset.id }); return;
      case 'rjoin': lobby.open = false; joinRoomCode(b.dataset.code); return;
      case 'room': {
        const r = lobbyRoom(); if (!r) return;
        const inp = lobby.el.querySelector('#lcIn');
        const t = inp.value.replace(/\s+/g, ' ').trim().slice(0, LOBBY_MAX) || ('Tražim igrače: ' + whatName(r.tour ? 'turnir' : r.kind, r.low) + ' · ' + modeName(r.tour ? 'turnir' : r.kind, r.mode, true));
        net.send({ type: 'lobbySend', text: t, code: r.code }); inp.value = '';
        return;
      }
    }
    render();
  }
  function renderLobbyChat() {
    const show = lobbyShown();
    if (show) document.body.classList.add('chat-open');
    if (!show) { if (lobby.el) lobby.el.hidden = true; return; }
    if (!lobby.el) {
      const el = lobby.el = document.createElement('div');
      el.id = 'lobbyChat'; el.className = 'chat lobby-chat';
      el.innerHTML = `<div class="chat-head"><b>Grupni chat</b><span class="muted" data-lobbyn></span><button class="ghost small" data-lc="who" id="lcWho" aria-label="Tko je online">👥</button><button class="ghost small" data-lc="close" aria-label="Zatvori">✕</button></div>
        <div class="chat-list" id="lcList"></div>
        <div id="lcPick"></div>
        <form class="chat-form" id="lcForm" autocomplete="off">
          <input id="lcIn" maxlength="${LOBBY_MAX}" placeholder="Poruka za sve…" enterkeyhint="send">
          <button type="button" class="ghost" data-lc="room" id="lcRoom" title="Pozovi sve u svoju sobu" aria-label="Pozovi sve u svoju sobu">📣</button>
          <button type="submit">Pošalji</button>
        </form>`;
      document.body.appendChild(el);
      el.onclick = e => {
        const b = e.target.closest('[data-lc],[data-lu],[data-rx],[data-rxadd]'); if (!b) return;
        if (b.dataset.lu) { lobby.pick = +b.dataset.lu; renderLobbyChat(); return; }
        if (b.dataset.rxadd) { lobby.rpick = lobby.rpick === +b.dataset.rxadd ? null : +b.dataset.rxadd; renderLobbyChat(); return; }
        if (b.dataset.rx) { net.send({ type: 'lobbyReact', id: +b.dataset.mid, e: b.dataset.rx }); lobby.rpick = null; renderLobbyChat(); return; }
        lobbyAct(b.dataset.lc, b);
      };
      el.querySelector('#lcForm').onsubmit = e => {
        e.preventDefault();
        const inp = el.querySelector('#lcIn');
        const t = inp.value.replace(/\s+/g, ' ').trim().slice(0, LOBBY_MAX);
        if (!t || !net) return;
        net.send({ type: 'lobbySend', text: t }); inp.value = '';
      };
      lobby.key = '';
    }
    const el = lobby.el;
    el.hidden = false;
    const me = acc.user ? acc.user.id : 0, admin = !!(acc.user && acc.user.lobbyAdmin);
    el.querySelector('#lcRoom').hidden = !lobbyRoom();
    el.querySelector('#lcWho').classList.toggle('on', lobby.view === 'who');
    el.querySelector('#lcPick').innerHTML = lobby.pick ? lobbyPickHtml() : '';
    el.querySelector('[data-lobbyn]').textContent = lobbyOnText();
    const list = el.querySelector('#lcList');
    const ukey = id => { const u = lobbyUser(id); return u.name + u.av; };
    const key = lobby.view + ':' + lobby.loaded + ':' + me + ':' + admin + ':' + (lobby.view === 'who'
      ? lobby.who.map(ukey).join(',') + ':' + lobby.guests + ':' + acc.friends.map(f => f.id + f.status).join(',')
      : lobby.msgs.map(x => x.id + ukey(x.f)).join(',') + ':' + reKey(lobby.msgs) + ':' + lobby.rpick);
    if (key === lobby.key) return;
    const switched = !lobby.key.startsWith(lobby.view + ':');
    lobby.key = key;
    const atBottom = switched || list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    if (lobby.view === 'who') {
      const isF = id => acc.friends.some(f => f.id === id && f.status === 'ok');
      const ids = lobby.who.slice().sort((a, b) => (b === me) - (a === me) || isF(b) - isF(a) || lobbyUser(a).name.localeCompare(lobbyUser(b).name, 'hr'));
      list.innerHTML = `<p class="muted lc-who-head">Online: ${lobby.who.length} ${lobby.who.length === 1 ? 'prijavljeni' : 'prijavljenih'}${lobby.guests ? ` i ${lobby.guests} ${lobby.guests === 1 ? 'gost' : 'gostiju'}` : ''}</p>
        <ul class="lc-who">${ids.map(id => { const u = lobbyUser(id); return `<li><button class="lc-u" data-lu="${id}">${avatar({ av: u.av, name: u.name, cos: u.cos }, 'xs', '<span class="pres on"></span>')}<b>${esc(u.name)}</b>${tiHtml(u.cos)}${id === me ? ' <span class="muted">(ti)</span>' : isF(id) ? ' <span class="tag">prijatelj</span>' : ''}</button></li>`; }).join('')}</ul>
        <p class="muted lc-who-head">Klikni na ime da dodaš prijatelja ili pozoveš u igru.</p>`;
      return;
    }
    list.innerHTML = !lobby.loaded ? '<p class="muted chat-empty">Učitavanje…</p>'
      : lobby.msgs.length ? lobby.msgs.map(x => {
        const u = lobbyUser(x.f), mine = x.f === me;
        const del = mine || admin ? `<button class="lc-del" data-lc="del" data-id="${x.id}" aria-label="Obriši poruku" title="Obriši">✕</button>` : '';
        const join = x.code ? `<button class="small lc-join" data-lc="rjoin" data-code="${esc(x.code)}"${room && room.code === x.code ? ' disabled' : ''}>${room && room.code === x.code ? 'Tvoja soba ' : 'Uđi u sobu '}${esc(x.code)}</button>` : '';
        return `<div class="msg ${mine ? 'mine' : ''}"><div class="who"><button class="lc-u" data-lu="${u.id}">${avatar({ av: u.av, name: u.name, cos: u.cos }, 'xs')}${mine ? 'Ti' : esc(u.name)}${tiHtml(u.cos)}</button> <span class="t">${dmTime(x.at)}</span>${del}</div><div class="txt">${esc(x.t)}${join}</div>${reactsHtml(x, me, lobby.rpick === x.id)}</div>`;
      }).join('') : '<p class="muted chat-empty">Još nema poruka. Pozdravi sve koji su online!</p>';
    if (atBottom || (lobby.msgs.length && lobby.msgs[lobby.msgs.length - 1].f === me)) list.scrollTop = list.scrollHeight;
  }
  function lobbyBtn(id, cls) {
    if (window.BRK_OFFLINE || !loggedIn()) return ''; // gosti ne vide grupni chat
    return `<button class="${cls || 'ghost small'} lobby-btn" id="${id}">💬 Grupni chat <span class="muted lb-n" data-lobbyn>${lobbyOnText()}</span><span data-lobbyb>${lobbyBadge()}</span></button>`;
  }

  // ---------- ekran za prijavu (igra je samo za prijavljene) ----------
  // wait: u pregledniku je spremljena prijava, čekamo da je server potvrdi (bez treptanja obrasca)
  // join: kod sobe iz poveznice ?soba=KOD, ulazi se nakon prijave
  const gate = { wait: !window.BRK_OFFLINE && !!store.get('auth', null), join: null };
  const mustLogin = () => !window.BRK_OFFLINE && !loggedIn();
  function renderGate() {
    // otvoreni prozor (npr. "Moj račun" nakon odjave) se zatvara; ostaje samo "Što je novo"
    if (modal !== 'notes') modal = null;
    renderModal();
    if (room && !room.local) room = null;
    renderChat(); renderDm(); renderLobbyChat(); renderSideF();
    const inv = document.getElementById('invite'); if (inv) inv.hidden = true;
    const fan = ['kupe-1', 'spade-13', 'dinari-3', 'bate-12'].map((c, i) => `<div style="transform: rotate(${(i - 1.5) * 12}deg) translateY(${Math.abs(i - 1.5) * 6}px)">${Art.face(c)}</div>`).join('');
    const reg = acc.tab === 'register';
    const offline = !gate.wait && net && !net.ok && net.retry > 1;
    const body = gate.wait
      ? '<p class="gate-wait">Prijava…</p>'
      : `${gate.join ? `<p class="gate-inv">Pozvan/a si u sobu <b>${esc(gate.join)}</b>. ${reg ? 'Napravi račun' : 'Prijavi se'} i odmah ulaziš u nju.</p>` : ''}
        ${authFormHtml()}
        ${offline ? '<p class="warn">Nema veze sa serverom, pokušavam ponovno…</p>' : ''}`;
    // obrazac se crta ponovno (npr. stigne greška): upisano i fokus ostaju
    const keep = [...$app.querySelectorAll('.gate input[id]')].map(i => [i.id, i.value]);
    const focus = $app.contains(document.activeElement) && document.activeElement.id;
    $app.innerHTML = `<div class="menu gate">
      <div class="logo"><div class="fan">${fan}</div><h1>Shuffle</h1></div>
      <p class="gate-sub">Briškula, trešeta, poker, šah, Čovječe ne ljuti se, kviz, Skakavac, Galeb, Zmija i križaljka. Igraj protiv botova ili online s prijateljima.</p>
      <div class="panel gate-box">${body}</div>
      ${gate.wait ? '' : `<p class="muted gate-note">${reg ? 'Ne treba e-mail: samo korisničko ime i lozinka. Na računu ti se pamte ime, avatar, statistika, dukati i prijatelji, na svakom uređaju.' : 'Za igru je potreban račun. Nemaš ga? Odaberi „Novi račun”, gotovo je za pola minute.'}</p>`}
      ${verLine()}
      ${legalLine()}
    </div>`;
    for (const [id, v] of keep) { const i = $app.querySelector('#' + id); if (i && v) i.value = v; }
    if (focus) { const f = $app.querySelector('#' + focus); if (f) f.focus(); }
    bindAccountModal($app, !!focus);
    bindNotes($app);
  }

  // igre za jednog: server javi prijateljima da igram (npr. "Igra: 🌾 Stancija")
  let soloSent = null;
  function soloSync() {
    // skrivena kartica se ne broji (ni kao "u igri" ni u vremenu igranja Stancije)
    const k = document.hidden ? '' : farmaRun ? 'farma' : skokRun ? 'skok' : galebRun ? 'galeb' : zmijaRun ? 'zmija' : krizRun ? 'kriz' : '';
    if (k === soloSent || !net || !loggedIn()) return;
    soloSent = k; net.send({ type: 'solo', k: k || null });
  }
  setInterval(soloSync, 1500);
  document.addEventListener('visibilitychange', () => soloSync());
  // ---------- prikaz ----------
  // izbornik, ekran prijave i soba su .menu koji se pomiče sam (ne cijela stranica). Svaki render() ga
  // napravi ispočetka (npr. kad se prijatelj spoji ili stigne poruka), pa bi skočio na vrh: zapamti
  // koliko je bio pomaknut i vrati ga ako je nakon crtanja i dalje isti ekran.
  function screenKey() {
    if (mustLogin()) return 'gate';
    if (skokRun || galebRun || zmijaRun || krizRun || farmaRun) return null;
    if (!room) return 'home';
    return room.game ? null : 'soba:' + (room.code || '');
  }
  function render() {
    const key = screenKey(), old = $app.firstElementChild;
    const top = key && old && old.classList.contains('menu') && old.dataset.scr === key ? old.scrollTop : 0;
    renderScreen();
    const cur = $app.firstElementChild;
    if (key && cur && cur.classList.contains('menu') && screenKey() === key) {
      cur.dataset.scr = key;
      if (top && cur !== old) cur.scrollTop = top;
    }
  }
  function renderScreen() {
    if (mustLogin()) { renderGate(); return; }
    if (skokRun || galebRun || zmijaRun || krizRun || farmaRun) { /* Skakavac, Galeb, Zmija i Križaljka crtaju sami preko cijelog ekrana */ }
    else if (!room) { maybeWhatsNew(); renderMenu(); }
    else if (!room.game) renderLobby();
    else renderGame();
    renderModal();
    renderChat();
    renderDm();
    renderLobbyChat();
    renderSideF();
    if (farmaRun) farmaRun.chatBadge();
  }

  // izbor igre: mreža pločica s ikonom i imenom (radi s bindSegs kao i seg)
  function kindGrid(name, opts, val) {
    return `<div class="seg kind-grid" data-seg="${name}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}"><span class="kg-ic${v === 'poker' || v === 'sah' ? ' kg-dark' : ''}" aria-hidden="true">${KIND_ICON[v] || '🎮'}</span><span class="kg-nm${t.length > 12 ? ' kg-long' : ''}">${t}</span></button>`).join('')}</div>`;
  }
  function seg(name, opts, val) {
    return `<div class="seg" data-seg="${name}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  }

  const KIND_DESC = {
    briskula: 'Klasična briškula: pobjeđuje tko skupi više bodova.',
    treseta: 'Trešeta: bez briškule, mora se odgovoriti na boju. Igra se u više ruku, do zadanog broja bodova.',
    poker: 'Poker (Texas Hold\'em) s običnim kartama (52 karte): 2 karte u ruci, 5 na stolu, ulaže se žetonima. Pobjeđuje tko pokupi sve žetone. Prijavljenima se žetoni pamte na računu.',
    covjece: CJ_NAME + ': društvena igra s kockom. Svatko ima 4 figure, iz kućice se izlazi šesticom, a tko stane na tuđu figuru, vraća je u kućicu. Pobjeđuje tko prvi dovede sve figure u cilj.',
    sah: 'Šah: klasična igra za dvoje, po svim pravilima (rokada, en passant, promocija, pat, remi). Online se igra sa šahovskim satom, a protiv botova bez sata.',
    ksp: 'Kamen, škare, papir: igra za dvoje. U svakom krugu oboje istodobno odaberete kamen, škare ili papir. Kamen tupi škare, škare režu papir, papir zamata kamen, a partiju dobiva tko prvi dobije 3 kruga.',
    xo: 'Križić-kružić: igra za dvoje na ploči 3 × 3. Naizmjence upisujete križić i kružić, a pobjeđuje tko prvi složi tri svoja znaka u red, stupac ili dijagonalu.',
    niz: 'Četiri u nizu: igra za dvoje na uspravnoj ploči sa 7 stupaca. Naizmjence ubacujete žetone, a pobjeđuje tko prvi složi četiri svoja u nizu – vodoravno, okomito ili dijagonalno.',
    skok: SK.NAME + ': skači s grančice na grančicu sve više prema nebu. Ekran se diže sve brže, a tko se zaleti i preskoči više katova odjednom, slaže kombo i dobiva puno više bodova.',
    galeb: GB.NAME + ': galeb leti iznad luke, a dodirom zamahne krilima. Proleti kroz procjep između jarbola brodova i tereta na dizalicama, hvataj ribe i ne diraj more. Što dalje letiš, to je brže.',
    zmija: ZM.NAME + ': zmija gmiže po livadi ograđenoj suhozidom i jede grozdove, a svaki grozd je produži. Smokva donosi dodatne bodove, ali brzo nestane. Ne udaraj u zid, kamenje ni u svoj rep. Što je zmija sitija, to je brža.',
    farma: FM.NAME + ': tvoje imanje uz more. Sadi pšenicu, rajčice i lubenice, uzgajaj masline i lozu, drži kokoši, koze i pčele, a u mlinu, konobi i uljari radi kruh, vino i maslinovo ulje. Sve raste u stvarnom vremenu, i kad nisi tu. Ispunjavaj narudžbe, penji se po razinama i posjećuj imanja prijatelja.',
    kriz: 'Križaljka: svaki dan nova, ista za sve igrače. Upiši pojmove vodoravno i okomito što brže možeš i usporedi vrijeme s ostalima na dnevnoj ljestvici.',
    kviz: KV_NAME + ': kviz općeg znanja. Svi odgovaraju na ista pitanja u isto vrijeme, a tko točno odgovori brže, dobije više bodova. Tri runde po pet pitanja, u finalu dvostruki bodovi.',
    turnir: 'Turnir: tri igre zaredom, <b>briškula → trešeta → chi fa meno</b> (briškula u kojoj pobjeđuje tko skupi manje bodova). U svakoj igri dobiješ bod za svakog protivnika kojeg nadigraš; pobjeđuje tko na kraju ima najviše bodova. U četvero se sve tri igraju u parovima.',
  };
  function kindDesc(kind, low) {
    if (kind === 'turnir') return KIND_DESC.turnir + ` Trešeta se igra do ${S.target}.`;
    if (!low || !hasLow(kind)) return KIND_DESC[kind];
    return kind === 'treseta'
      ? `Trešeta „${LOW_NAME}”: pobjeđuje tko skupi <b>manje</b> bodova. Partija traje dok netko ne dođe do cilja.`
      : `Briškula „${LOW_NAME}”: pobjeđuje tko skupi <b>manje</b> bodova.`;
  }
  function renderMenu() {
    const fan = ['kupe-1', 'spade-13', 'dinari-3', 'bate-12'].map((c, i) => `<div style="transform: rotate(${(i - 1.5) * 12}deg) translateY(${Math.abs(i - 1.5) * 6}px)">${Art.face(c)}</div>`).join('');
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
    $app.innerHTML = `<div class="menu home">
      ${homeTopHtml()}
      <div class="logo"><div class="fan">${fan}</div><h1>Shuffle</h1></div>
      ${lobbyBtn('lobbyBtn', 'ghost lobby-main')}
      <div class="panel home-kinds">
        <h2>Vrsta igre</h2>
        ${kindGrid('kind', MENU_KINDS, S.kind)}
        ${hasLow(S.kind) ? seg('naManje', LOWS, S.naManje) : ''}
        ${S.kind === 'treseta' || S.kind === 'turnir' ? seg('target', [[21, 'Do 21'], [31, 'Do 31'], [41, 'Do 41']], S.target) : ''}
        ${S.kind === 'treseta' && !S.naManje ? seg('akuze', AKUZE_OPTS, S.akuze) : ''}
        <p class="muted" style="margin:0">${kindDesc(S.kind, S.naManje)}</p>
      </div>
      <div class="home-play">
      ${S.kind === 'skok' ? skokPanelHtml() : S.kind === 'galeb' ? galebPanelHtml() : S.kind === 'zmija' ? zmijaPanelHtml() : S.kind === 'kriz' ? krizPanelHtml() : S.kind === 'farma' ? farmaPanelHtml() : `<div class="panel">
        <h2>Igraj protiv botova</h2>
        ${seg('botMode', modeSeg(S.kind), modeOf(S.kind, S.botMode))}
        ${seg('botLevel', [['easy', 'Lako'], ['normal', 'Srednje'], ['hard', 'Teško']], S.botLevel)}
        <button id="playBots" style="width:100%">Igraj</button>
      </div>
      ${window.BRK_OFFLINE ? '<p class="muted" style="text-align:center">Ovo je probna verzija samo s botovima. Online igra radi kad se aplikacija postavi na server.</p>' : `<div class="panel">
        <h2>Online s drugim igračima</h2>
        ${S.kind === 'kviz' ? `<div class="muted" style="margin-bottom:6px">Kviz sobe – uđi kad hoćeš, pitanja se stalno vrte</div>
        <div class="kv-rooms" id="kvList">${kvListHtml()}</div>
        <div class="kv-top" id="kvTop">${kvTopHtml()}</div>
        <div class="muted" style="margin:12px 0 6px">Ili napravi svoju sobu za prijatelje (2–4 igrača, s botovima):</div>` : ''}
        ${seg('onMode', modeSeg(S.kind), modeOf(S.kind, S.onMode))}
        ${S.kind === 'sah' ? `<div class="muted" style="margin-bottom:6px">Šahovski sat (minute + sekunde po potezu)</div>${seg('sahClock', SAH_OPTS, S.sahClock)}` : ''}
        <div class="stack">
          <div class="row"><button id="create">Napravi sobu</button><button id="quick" class="ghost">Brza igra</button></div>
          <button id="liveBtn" class="ghost live-btn">${liveBtnHtml()}</button>
          <div class="row"><input id="code" maxlength="5" placeholder="Kod sobe" style="text-transform:uppercase"><button id="join" class="ghost" style="flex:0 0 auto">Uđi</button></div>
        </div>
        <p class="muted" style="margin:10px 0 0">Napravi sobu i pošalji link prijateljima. Prazna mjesta možeš popuniti botovima.</p>
      </div>`}`}
      </div>
      <div class="links">
        <button class="ghost small" id="rules">Pravila</button>
        <button class="ghost small" id="settings">Postavke</button>
        ${installEvt ? '<button class="small" id="install">Instaliraj aplikaciju</button>' : ''}
      </div>
      ${isIOS ? '<p class="muted" style="text-align:center">Na iPhoneu: Podijeli → „Dodaj na početni zaslon” za aplikaciju.</p>' : ''}
      ${sugLine()}
      ${verLine()}
      ${legalLine()}
    </div>`;
    bindSugLine($app);
    const nameEl = $app.querySelector('#name');
    nameEl.oninput = () => { S.name = nameEl.value.trim(); save(); };
    // prazno ime se ne sprema: vrati ime s računa (ili nasumično za gosta)
    nameEl.onblur = () => { if (!S.name) { S.name = (loggedIn() && (acc.user.name || acc.user.uname)) || 'Igrač' + Math.floor(Math.random() * 900 + 100); nameEl.value = S.name; save(); } };
    $app.querySelector('#avBtn').onclick = () => { profOpen = false; modal = 'avatar'; render(); };
    bindHomeTop();
    const psb = $app.querySelector('#profStats');
    if (psb) psb.onclick = () => { profOpen = false; if (loggedIn()) { modal = 'stats'; net && net.send({ type: 'account' }); } else { modal = 'account'; acc.err = ''; } render(); };
    bindSegs();
    const needName = () => { if (!S.name) { S.name = 'Igrač' + Math.floor(Math.random() * 900 + 100); save(); } };
    if (S.kind === 'skok') { bindSkokPanel(needName); }
    else if (S.kind === 'galeb') { bindGalebPanel(needName); }
    else if (S.kind === 'zmija') { bindZmijaPanel(needName); }
    else if (S.kind === 'kriz') { bindKrizPanel(); }
    else if (S.kind === 'farma') { bindFarmaPanel(); }
    else $app.querySelector('#playBots').onclick = () => {
      needName();
      const low = hasLow(S.kind) && !!S.naManje;
      if (loggedIn() && net) net.send({ type: 'botGame', kind: S.kind, low, mode: modeOf(S.kind, S.botMode) }); // prijatelji vide u kojoj si igri
      ctrl = new LocalGame(modeOf(S.kind, S.botMode), S.botLevel, S.name, S.kind, S.target, low, !!S.akuze);
    };
    if (!window.BRK_OFFLINE && S.kind === 'kviz') { kvListSub(); kvListPaint(); kvTopAsk(); kvTopPaint(); }
    if (!window.BRK_OFFLINE && !soloMenu(S.kind)) {
    $app.querySelector('#create').onclick = () => { needName(); ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'create', mode: modeOf(S.kind, S.onMode), level: 'normal', kind: S.kind, low: !!S.naManje, target: S.target, akuze: !!S.akuze, turnTime: S.turnTime, sahClock: S.sahClock }); };
    $app.querySelector('#quick').onclick = () => { needName(); ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'quick', mode: modeOf(S.kind, S.onMode), kind: S.kind, low: !!S.naManje }); };
    const join = () => {
      const c = $app.querySelector('#code').value.trim().toUpperCase();
      if (c.length < 4) return toast('Upiši kod sobe');
      needName(); ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'join', code: c });
    };
    $app.querySelector('#join').onclick = join;
    liveSub();
    $app.querySelector('#liveBtn').onclick = () => { liveSub(); modal = 'live'; render(); };
    $app.querySelector('#code').onkeydown = e => { if (e.key === 'Enter') join(); };
    }
    $app.querySelector('#rules').onclick = () => { modal = 'rules'; render(); };
    $app.querySelector('#settings').onclick = () => { modal = 'settings'; render(); };
    const lb = $app.querySelector('#lobbyBtn'); if (lb) lb.onclick = () => setLobby(!lobby.open);
    bindNotes($app);
    bindAccountRow();
    const ib = $app.querySelector('#install');
    if (ib) ib.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); };
  }

  function bindSegs() {
    $app.querySelectorAll('[data-seg]').forEach(el => {
      el.querySelectorAll('button').forEach(b => b.onclick = () => {
        const k = el.dataset.seg; const v = b.dataset.v;
        S[k] = /^\d+$/.test(v) ? +v : v; save(); render();
      });
    });
  }

  function link() { return location.origin + location.pathname + '?soba=' + room.code; }

  function renderLobby() {
    const r = room;
    const full = r.seats.every(Boolean);
    const conn = net && net.ok;
    $app.innerHTML = `<div class="menu">
      <div class="topbar"><button class="ghost small" id="leave">← Izlaz</button><div class="mid">${r.tour ? tourLabel(r.tour) + modeName('turnir', r.mode) : modeName(r.kind, r.mode) + kindLabel(r.kind, r.low)}${r.isPublic ? ' · javna igra' : ''}</div>${chatBtn()}</div>
      <div class="panel" style="text-align:center">
        <div class="muted">Kod sobe</div>
        <div class="code">${esc(r.code)}</div>
        <div class="row center-row">${r.isPublic ? '' : '<button id="share" class="ghost small">Pošalji poziv</button>'}${lobbyBtn('lobbyBtn2')}${loggedIn() ? `<button id="inviteF" class="ghost small">👥 Prijatelji${friendCounts().on ? ` <span class="on-n">${friendCounts().on}</span>` : ''}${friendCounts().msg ? `<span class="badge">${friendCounts().msg}</span>` : ''}</button>` : ''}</div>
        ${conn ? '' : '<p class="muted">Spajanje na server…</p>'}
      </div>
      <div class="panel">
        <h2>Igrači</h2>
        <ul class="seats">${r.seats.map((s, i) => `<li>
          ${s && s.uname && loggedIn() ? `<button class="prof-link" data-prof="${esc(s.uname)}" title="Profil igrača">${avatar(s, 'md')}</button>` : avatar(s, 'md')}
          <span class="n">${s ? esc(s.name) + (i === r.you ? ' (ti)' : '') + ' ' + tiHtml(s.cos) : '<span class="muted">čeka se igrač…</span>'}${s && s.st ? `<span class="cmt">🏆 ${s.st.w} pobjeda · ⏱ ${fmtHours(s.st.t)} odigrano</span>` : ''}${s && s.wallet != null && r.kind === 'poker' && !r.tour ? `<span class="cmt">${walletHtml(s.wallet)}</span>` : ''}</span>
          ${r.mode === 4 && !solo(r.kind) ? `<span class="tag team${i % 2}">${i % 2 ? 'Par B' : 'Par A'}</span>` : ''}
          ${r.kind === 'covjece' ? `<span class="cj-dot c${CJ.COLORS[r.mode][i]}" title="${CJ.COLOR_NAMES[CJ.COLORS[r.mode][i]]}"></span>` : ''}
          ${s && s.bot ? '<span class="tag">bot</span>' : ''}
          ${s && !s.bot && !s.connected ? '<span class="tag">odspojen</span>' : ''}
          ${s && s.uname && i !== r.you && loggedIn() && !acc.friends.some(f => f.uname === s.uname) ? `<button class="ghost small" data-addf="${esc(s.uname)}" title="Dodaj za prijatelja">+👥</button>` : ''}
          ${(!s || s.bot) && i !== r.you ? `<button class="ghost small" data-seat="${i}">Sjedni ovdje</button>` : ''}
          ${r.host && s && s.bot ? `<button class="ghost small" data-kick="${i}">✕</button>` : ''}
        </li>`).join('')}</ul>
        ${r.tour && (r.tour.idx > 0 || r.tour.done) ? tourTable(r, true) : ''}
        ${r.mode === 4 && !solo(r.kind) ? '<p class="muted">Par A (1. i 3. mjesto) igra protiv para B (2. i 4.). Klikni „Sjedni ovdje” da promijeniš mjesto.</p>' : ''}
        ${r.host && !r.isPublic ? `
          <div class="muted" style="margin-bottom:6px">Vrsta igre</div>
          ${kindGrid('roomKind', r.mode === 2 ? KINDS : KINDS.filter(k => !duo(k[0])), r.tour ? 'turnir' : r.kind || 'briskula')}
          ${hasLow(r.kind) && !r.tour ? seg('roomLow', LOWS, r.low ? 1 : 0) : ''}
          ${r.tour ? `<p class="muted" style="margin-top:-4px">${KIND_DESC.turnir}</p>` : ''}
          ${r.kind === 'treseta' || r.tour ? seg('roomTarget', [[21, 'Do 21'], [31, 'Do 31'], [41, 'Do 41']], r.target) : ''}
          ${r.kind === 'treseta' && !r.tour && !r.low ? seg('roomAkuze', AKUZE_OPTS, r.akuze === false ? 0 : 1) : ''}
          ${r.kind === 'kviz' ? '' : r.kind === 'sah' ? `<div class="muted" style="margin-bottom:6px">Šahovski sat (minute + sekunde po potezu)</div>
          ${seg('roomClock', SAH_OPTS, r.sahClock || 0)}` : `<div class="muted" style="margin-bottom:6px">Vrijeme za potez</div>
          ${seg('roomTime', TURN_OPTS, r.turnTime || 0)}`}
          ${r.kind === 'covjece' || r.kind === 'kviz' || duo(r.kind) ? `<p class="muted" style="margin-top:-4px">${KIND_DESC[r.kind]}</p>` : ''}
          <p class="muted" style="margin-top:-4px">${turnTimeDesc(r.turnTime, r.kind)}</p>`
        : r.tour ? `<p class="muted">${KIND_DESC.turnir} Trešeta se igra do ${r.target}.</p>`
        : r.kind === 'poker' ? `<p class="muted">Igra se <b>poker</b> (Texas Hold'em s običnim kartama). Ulog je ${P.START_CHIPS} žetona s računa${loggedIn() ? '' : ' (gosti igraju bez računa)'}.</p>`
        : r.kind === 'covjece' ? `<p class="muted">Igra se <b>${CJ_NAME}</b>: svatko za sebe, pobjeđuje tko prvi dovede sve 4 figure u cilj.</p>`
        : r.kind === 'sah' ? `<p class="muted">Igra se <b>šah</b>, jedan na jedan. Boje se izmjenjuju svake partije.</p>`
        : r.kind === 'niz' ? `<p class="muted">Igra se <b>Četiri u nizu</b>, jedan na jedan. Boje (i tko počinje) se izmjenjuju svake partije.</p>`
        : r.kind === 'ksp' ? `<p class="muted">Igra se <b>Kamen, škare, papir</b>, jedan na jedan, do ${KSP.WIN} dobivena kruga.</p>`
        : r.kind === 'xo' ? `<p class="muted">Igra se <b>Križić-kružić</b>, jedan na jedan. Križić igra prvi, a znakovi se izmjenjuju svake partije.</p>`
        : r.kind === 'kviz' ? `<p class="muted">Igra se <b>${KV_NAME}</b>: ${KV.ROUNDS * KV.PER_ROUND} pitanja, svi odgovaraju u isto vrijeme, brži točan odgovor nosi više bodova.</p>`
        : r.kind === 'treseta' ? `<p class="muted">Igra se <b>trešeta</b>${r.low ? ' ' + LOW_NAME + ' (pobjeđuje tko ima manje)' : r.akuze === false ? ' bez akužanja' : ''} do ${r.target} bodova.</p>`
        : r.low ? `<p class="muted">Igra se <b>${LOW_NAME}</b>: pobjeđuje tko skupi manje bodova.</p>` : ''}
        ${!r.host || r.isPublic ? `<p class="muted">${turnTimeDesc(r.turnTime, r.kind)}</p>` : ''}
        ${r.host ? `
          <div class="muted" style="margin-bottom:6px">Jačina botova</div>
          ${seg('roomLevel', [['easy', 'Lako'], ['normal', 'Srednje'], ['hard', 'Teško']], r.level)}
          <div class="row"><button class="ghost" id="addBot" ${full ? 'disabled' : ''}>+ Dodaj bota</button>
          <button id="start">${full ? 'Započni igru' : 'Započni (botovi popune)'}</button></div>`
        : `<p class="muted" style="text-align:center">Čekamo da domaćin pokrene igru…</p>`}
      </div>
    </div>`;
    $app.querySelector('#leave').onclick = leave;
    bindChatBtn();
    const lb2 = $app.querySelector('#lobbyBtn2'); if (lb2) lb2.onclick = () => setLobby(!lobby.open);
    const sh = $app.querySelector('#share');
    if (sh) sh.onclick = async () => {
      const url = link();
      if (navigator.share) { try { await navigator.share({ title: 'Shuffle', text: (r.tour ? 'Dođi na turnir (briškula, trešeta, chi fa meno)' : (r.kind === 'sah' ? 'Dođi na partiju šaha' : r.kind === 'covjece' || r.kind === 'kviz' || r.kind === 'niz' || r.kind === 'xo' || r.kind === 'ksp' ? 'Dođi igrati ' + KIND_NAMES[r.kind] : 'Dođi na partiju ' + ({ treseta: 'trešete', poker: 'pokera' }[r.kind] || 'briškule'))) + '! Kod: ' + r.code, url }); return; } catch { } }
      try { await navigator.clipboard.writeText(url); toast('Link kopiran'); } catch { toast(url); }
    };
    $app.querySelectorAll('[data-seat]').forEach(b => b.onclick = () => ctrl.send({ type: 'seat', seat: +b.dataset.seat }));
    $app.querySelectorAll('[data-addf]').forEach(b => b.onclick = () => net.send({ type: 'friendAdd', uname: b.dataset.addf }));
    const invF = $app.querySelector('#inviteF'); if (invF) invF.onclick = () => { modal = 'friends'; render(); };
    if (r.host) {
      $app.querySelector('#addBot').onclick = () => ctrl.send({ type: 'addBot' });
      $app.querySelector('#start').onclick = () => ctrl.send({ type: 'start', fillBots: true });
      $app.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => ctrl.send({ type: 'kick', seat: +b.dataset.kick }));
      $app.querySelectorAll('[data-seg="roomKind"] button').forEach(b => b.onclick = () => { if (b.dataset.v !== (r.tour ? 'turnir' : r.kind)) ctrl.send({ type: 'variant', kind: b.dataset.v, low: !!r.low }); });
      $app.querySelectorAll('[data-seg="roomLow"] button').forEach(b => b.onclick = () => ctrl.send({ type: 'variant', kind: r.kind || 'briskula', low: b.dataset.v === '1' }));
      $app.querySelectorAll('[data-seg="roomTarget"] button').forEach(b => b.onclick = () => ctrl.send({ type: 'target', target: +b.dataset.v }));
      $app.querySelectorAll('[data-seg="roomAkuze"] button').forEach(b => b.onclick = () => { S.akuze = +b.dataset.v; save(); ctrl.send({ type: 'akuze', akuze: b.dataset.v === '1' }); });
      $app.querySelectorAll('[data-seg="roomClock"] button').forEach(b => b.onclick = () => { S.sahClock = +b.dataset.v; save(); ctrl.send({ type: 'sahClock', sahClock: +b.dataset.v }); });
      $app.querySelectorAll('[data-seg="roomTime"] button').forEach(b => b.onclick = () => { S.turnTime = +b.dataset.v; save(); ctrl.send({ type: 'turnTime', turnTime: +b.dataset.v }); });
      $app.querySelectorAll('[data-seg="roomLevel"] button').forEach(b => b.onclick = () => ctrl.send({ type: 'level', level: b.dataset.v }));
    }
  }

  function turnTimeDesc(t, kind) {
    if (kind === 'sah') {
      const m = room && room.sahClock;
      return m ? `⏱ Šahovski sat: svaki igrač ima <b>${m} min</b> za cijelu partiju, a za svaki odigrani potez dobije još <b>${SA.CLOCKS[m]} s</b>. Kome istekne vrijeme, gubi. (Sat radi kad igraju dva igrača.)` : '⏱ Bez šahovskog sata.';
    }
    if (kind === 'kviz') return `⏱ Svako pitanje traje <b>${KV.QTIME / 1000} s</b>. Tko ne odgovori na vrijeme, za to pitanje dobije 0 bodova.`;
    if (!t) return '⏱ Bez ograničenja vremena za potez.';
    if (kind === 'ksp') return `⏱ Svaki igrač ima <b>${t} s</b> za odabir u krugu. Tko ne odabere na vrijeme, dobije slučajan odabir.`;
    const after = kind === 'covjece' ? 'potez se odigra automatski i igra ide dalje.' : kind === 'poker' ? 'provjeri (ako može) ili odustane od ruke.' : 'gubi partiju.';
    return `⏱ Svaki igrač ima <b>${t} s</b> za potez. Tko ne odigra na vrijeme, ${after}`;
  }
  // odbrojavanje oko avatara igrača na potezu
  function turnRing(r, g, p) {
    if (!r.turnDeadline || g.phase !== 'play' || g.turn !== p) return '';
    const total = (r.turnTime || 30) * 1000, left = Math.max(0, r.turnDeadline - Date.now());
    return `<span class="tt" style="--d:${total}ms;--e:-${total - left}ms"><svg viewBox="0 0 40 40"><circle class="trk" cx="20" cy="20" r="18"/><circle class="run" cx="20" cy="20" r="18" pathLength="100"/></svg><b class="ttn" data-dl="${r.turnDeadline}">${Math.ceil(left / 1000)}</b></span>`;
  }
  let tickBeep = 0;
  setInterval(() => {
    const els = document.querySelectorAll('[data-dl]');
    for (const el of els) {
      const s = Math.max(0, Math.ceil((+el.dataset.dl - Date.now()) / 1000));
      if (el.textContent !== String(s)) el.textContent = s;
      el.classList.toggle('low', s <= (+el.dataset.low || 10));
    }
    // kviz: kratki zvuk u zadnje 3 sekunde dok nisam odgovorio/la
    const kg = room && room.game;
    if (kg && kg.kind === 'kviz' && room.qDeadline && kg.phase === 'play' && kg.legal && kg.legal.length) {
      const s = Math.ceil((room.qDeadline - Date.now()) / 1000);
      if (s <= 3 && s > 0 && s !== tickBeep) { tickBeep = s; beep(880, .05, 'square'); }
    }
    // kratki zvuk u zadnjih 5 sekundi kad sam ja na potezu
    const g = room && room.game;
    if (g && room.turnDeadline && g.phase === 'play' && g.turn === g.you) {
      const s = Math.ceil((room.turnDeadline - Date.now()) / 1000);
      if (s <= 5 && s > 0 && s !== tickBeep) { tickBeep = s; beep(880, .05, 'square'); }
    }
  }, 250);

  function leave() {
    if (ctrl) ctrl.leave();
    if (ctrl instanceof LocalGame && net) net.send({ type: 'botGame', off: true });
    ctrl = null; room = null; modal = null; chat.open = false;
    if (location.search) history.replaceState(null, '', location.pathname);
    render();
  }

  // relativni položaj igrača p u odnosu na mene
  function posOf(p, g) {
    const rel = (p - Math.max(0, g.you) + g.mode) % g.mode; // gledatelj (you = -1) gleda s 1. mjesta
    if (g.mode === 2) return ['bottom', 'top'][rel];
    if (g.mode === 3) return ['bottom', 'right', 'left'][rel];
    return ['bottom', 'right', 'top', 'left'][rel];
  }

  function suitOrder(TS) { return s => (s === TS ? 10 : 0) + E.SUITS.indexOf(s); }
  function sortHand(h, TS, G) {
    const so = suitOrder(TS);
    G = G || E;
    return h.slice().sort((a, b) => so(E.suitOf(a)) - so(E.suitOf(b)) || G.strength(a) - G.strength(b));
  }
  // bodovi za prikaz: u trešeti bele (trećine), npr. 3⅔
  const ptsText = (g, b) => g.kind === 'treseta' ? T.fmt(b) : String(b);

  // oblačići (znakovi, chat) iznad avatara i sistemske poruke
  function gameBubbles(r, now) {
    const bubbles = {};
    for (const s of r.signals || []) {
      const t = seenSignals.get(s.id) || 0;
      if (now - t < 4000 && s.from >= 0) bubbles[s.from] = s;
    }
    for (const m of r.chat || []) {
      const t = seenSignals.get(chatKey(r, m)) || 0;
      if (now - t < 4000 && !(bubbles[m.from] && (seenSignals.get(bubbles[m.from].id) || 0) > t)) bubbles[m.from] = { text: m.text.length > 40 ? m.text.slice(0, 40) + '…' : m.text, team: null, chat: true };
    }
    const sysMsg = (r.signals || []).filter(s => s.from < 0 && now - (seenSignals.get(s.id) || 0) < 5000).pop();
    return { bubbles, sysMsg };
  }

  let flyTimer = null, enterKeys = new Set();
  function renderGame() {
    if (room.game.kind === 'poker') return renderPoker();
    if (room.game.kind === 'covjece') return renderCovjece();
    if (room.game.kind === 'sah') return renderSah();
    if (room.game.kind === 'niz') return renderNiz();
    if (room.game.kind === 'xo') return renderXo();
    if (room.game.kind === 'ksp') return renderKsp();
    if (room.game.kind === 'kviz') return renderKviz();
    const r = room, g = r.game;
    // gledatelj: stol se crta s 1. mjesta (dolje), ali bez karata i bez "Ti"
    const spec = g.you < 0, me = spec ? 0 : g.you, TI = spec ? -9 : me;
    const tre = g.kind === 'treseta';
    // online: po pravilima se bodovi broje sami, pa se tijekom ruke ne prikazuju (samo ukupni rezultat)
    const secret = !r.local;
    const G = engOf(g.kind);
    const myTurn = !spec && g.phase === 'play' && g.turn === me;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    // trešeta: akuže se vide tijekom prvog štiha
    if (tre && g.trickNo <= 1 && g.phase === 'play' && g.akuze && g.akuze.length) {
      for (let p = 0; p < g.mode; p++) {
        const a = g.akuze.filter(x => x.p === p);
        if (a.length && !bubbles[p]) bubbles[p] = { text: 'Akuža: ' + a.map(x => x.text + ' (' + x.pts + ')').join(', '), team: null, akuza: true };
      }
    }

    const plate = (p) => {
      const pl = g.players[p];
      const seat = r.seats[p];
      const off = seat && !seat.bot && !seat.connected;
      const turn = g.phase === 'play' && g.turn === p;
      // u parovima bodovi nisu po igraču nego zajedno za par (vidi pairBox)
      const pts = g.mode === 4 || secret ? '' : S.showPoints ? `<span class="pts">${ptsText(g, pl.points)}</span>` : `<span class="muted">${pl.wonCount}</span>`;
      const who = seat || { name: pl.name };
      const av = avWrap(who, turn ? 'turn' : '', bubble(p) + turnRing(r, g, p));
      // avatar s oblačićem poruke iznad njega, pa pločica s imenom i bodovima
      return `<div class="pl pl-${p === me ? 'me' : posOf(p, g)}">${av}<div class="nameplate ${turn ? 'turn' : ''}">
        ${g.mode === 4 ? `<span class="dot t${p % 2}"></span>` : ''}<span class="nm">${esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''} ${pts}</div></div>`;
    };
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].team != null ? 'team' : ''} ${bubbles[p].chat ? 'chatb' : ''} ${bubbles[p].akuza ? 'akuza' : ''}">${esc(bubbles[p].text)}</div>` : '';

    let seats = '';
    for (let p = 0; p < g.mode; p++) {
      if (p === me) continue;
      const pos = posOf(p, g);
      const isPartner = !spec && g.mode === 4 && (p - me + 4) % 4 === 2;
      const n = g.players[p].handCount;
      let cards;
      if (isPartner && g.partnerHand) cards = `<div class="partner-hand">${sortHand(g.partnerHand, g.trumpSuit).map(c => `<div class="card sm">${Art.face(c)}</div>`).join('')}</div>`;
      else if (tre) {
        // karte koje su svi vidjeli (akuža, izvučene iz špila) okrenute su licem
        const known = sortHand((g.known && g.known[p]) || [], null, T);
        const hidden = n - known.length;
        const side = pos !== 'top';
        const shown = side ? Math.min(hidden, 3) : hidden;
        cards = `<div class="tcards ${side ? 'side' : ''}">
          ${known.length ? `<div class="known">${known.map(c => `<div class="card sm">${Art.face(c)}</div>`).join('')}</div>` : ''}
          ${hidden ? `<div class="backs">${Array.from({ length: shown }, () => `<div class="card sm">${Art.back()}</div>`).join('')}</div>` : ''}
          ${side && n ? `<div class="hc">${n}</div>` : ''}
        </div>`;
      }
      else cards = `<div class="backs">${Array.from({ length: n }, () => `<div class="card sm">${Art.back()}</div>`).join('')}</div>`;
      seats += `<div class="seat ${pos}">${pos === 'top' ? cards + plate(p) : plate(p) + cards}</div>`;
    }

    // parovi: zbrojeni bodovi para (ili broj štihova ako su bodovi skriveni)
    const myT = E.teamOf(g.mode, me);
    const [MI, VI] = spec ? ['Par A', 'Par B'] : ['Mi', 'Vi'];
    const teamSum = (t, k) => g.players[t][k] + g.players[t + 2][k];
    const pairVal = t => S.showPoints ? ptsText(g, teamSum(t, 'points')) : teamSum(t, 'wonCount');
    const pairRows = g.mode === 4 ? [[myT, MI], [1 - myT, VI]].map(([t, n]) => `<div class="ts"><span><i class="dot t${t}"></i> ${n}</span><b>${pairVal(t)}</b></div>`).join('') : '';
    const pairHead = S.showPoints ? 'Bodovi parova' : 'Štihovi parova';
    // ukupni rezultat (dobivene partije) za online briškulu
    const winRows = (g.mode === 4 ? [[myT, MI], [1 - myT, VI]] : g.players.map((_, i) => (me + i) % g.mode).map(q => [q, q === TI ? 'Ti' : esc(g.players[q].name.replace(/^Bot /, ''))]))
      .map(([t, n]) => `<div class="ts"><span>${g.mode === 4 ? `<i class="dot t${t}"></i> ` : ''}${n}</span><b>${(r.wins || [])[t] || 0}</b></div>`).join('');

    // špil + briškula (u trešeti nema briškule; u dvoje se vuče iz špila)
    let deck;
    if (tre) {
      const names = g.mode === 4 ? [MI, VI] : g.players.map((pl, i) => i === TI ? 'Ti' : pl.name.replace(/^Bot /, ''));
      const order = g.mode === 4 ? [myT, 1 - myT] : g.players.map((_, i) => (me + i) % g.mode);
      deck = `<div class="tinfo">
        ${g.deckCount > 0 ? `<div class="tdeck"><div class="card sm">${Art.back()}</div><div class="count">${g.deckCount}</div></div>` : ''}
        <div class="tscore"><div class="muted">Ruka ${g.handNo} · do ${g.target}</div>
          ${order.map(t => `<div class="ts"><span>${g.mode === 4 ? `<i class="dot t${t}"></i> ` : ''}${esc(g.mode === 4 ? names[t === myT ? 0 : 1] : names[t])}</span><b>${g.score[t]}${g.mode === 4 && !secret ? ` <em title="${S.showPoints ? 'bodovi u ovoj ruci' : 'štihovi u ovoj ruci'}">+${pairVal(t)}</em>` : ''}</b></div>`).join('')}
          ${g.mode === 4 && !secret ? `<div class="muted tsh">+ ${S.showPoints ? 'ova ruka' : 'štihovi u ruci'}</div>` : ''}
        </div></div>`;
    } else if (g.deckCount > 0) {
      deck = `<div class="deck">
        <div class="card sm trump">${Art.face(g.trump)}</div>
        ${g.deckCount > 1 ? `<div class="card sm pile">${Art.back()}</div>` : ''}
        <div class="count">${g.deckCount}</div></div>`;
    } else {
      deck = `<div class="trumpinfo">${Art.suit(g.trumpSuit, .85)}<span>briškula</span></div>`;
    }
    if (r.tour && (tre ? g.mode !== 4 : secret || g.mode !== 4)) {
      // turnir: umjesto broja pobjeda prikaži bodove turnira
      const rows = g.players.map((_, i) => (me + i) % g.mode).map(q => `<div class="ts"><span>${q === TI ? 'Ti' : esc(g.players[q].name.replace(/^Bot /, ''))}</span><b>${TR.fmt(r.tour.points[q])}</b></div>`).join('');
      deck += `<div class="tscore pscore"><div class="muted">Turnir (bodovi)</div>${rows}</div>`;
    }
    else if (!tre && secret) deck += `<div class="tscore pscore"><div class="muted">Rezultat (partije)</div>${winRows}</div>`;
    else if (!tre && g.mode === 4) deck += `<div class="tscore pscore"><div class="muted">${pairHead}</div>${pairRows}</div>`;

    // štih
    const showTrick = g.trick.length ? g.trick : [];
    let winIdx = -1;
    if (g.phase === 'collect') winIdx = G.trickWinnerIndex(g.trick, g.trumpSuit);
    const newKeys = new Set();
    const trickHtml = showTrick.map((t, i) => {
      const key = g.handNo + ':' + g.trickNo + ':' + t.p;
      newKeys.add(key);
      const enter = !enterKeys.has(key) ? 'enter' : '';
      return `<div class="card pos-${posOf(t.p, g)} ${enter} ${i === winIdx ? 'win' : ''}">${Art.face(t.card)}</div>`;
    }).join('');
    enterKeys = newKeys;

    // poruka
    let status = '';
    if (g.phase === 'play') status = (myTurn ? 'Na potezu si' : 'Igra ' + esc(g.players[g.turn].name) + '…') + (r.turnDeadline ? ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s` : '');
    else if (g.phase === 'collect') {
      const w = g.trick[winIdx].p;
      let pts = g.trick.reduce((s, t) => s + G.points(t.card), 0);
      const lastOne = tre && g.deckCount === 0 && g.players.every(pl => pl.handCount === 0);
      if (lastOne) pts += T.LAST_BELE;
      status = (w === TI ? 'Tvoj štih' : (!spec && g.mode === 4 && w % 2 === me % 2 ? 'Štih za vaš par' : 'Štih nosi ' + esc(g.players[w].name))) + (pts && !secret ? ` (+${ptsText(g, pts)})` : '') + (lastOne ? ' · zadnji štih' : '');
    }
    else if (g.phase === 'hand') status = 'Kraj ruke';
    if (sysMsg) status = esc(sysMsg.text);

    const hand = sortHand(g.hand, g.trumpSuit, G);
    const legal = myTurn ? (tre ? T.legalCards(g.hand, g.trick) : g.hand) : [];
    let handHtml = hand.map(c => {
      const ok = legal.includes(c);
      return `<div class="card ${ok ? 'playable' : ''} ${myTurn && !ok ? 'dim' : ''} ${!tre && E.suitOf(c) === g.trumpSuit ? 'trumpcard' : ''}" data-card="${c}">${Art.face(c)}</div>`;
    }).join('');
    if (spec) {
      // gledatelj: karte igrača dolje su okrenute (u trešeti se vide samo one koje su svi vidjeli)
      const known = tre ? sortHand((g.known && g.known[0]) || [], null, T) : [];
      const n = g.players[0].handCount;
      handHtml = known.map(c => `<div class="card">${Art.face(c)}</div>`).join('') + Array.from({ length: Math.max(0, n - known.length) }, () => `<div class="card">${Art.back()}</div>`).join('');
    }
    const handN = spec ? g.players[0].handCount : hand.length;
    const many = tre ? (spec ? g.players[0].handCount : hand.length) > 1 : (spec ? g.players[0].handCount : hand.length) > 5;

    let sigList = [];
    if (tre) { if (g.mode === 4) sigList = [['Kucam', 0], ['Strišo', 0], ['Volo', 0]]; }
    else if (g.mode === 4) sigList = ['Imam briškulu', 'Nemam briškulu', 'Imam asa', 'Imam tricu'].concat(g.low ? ['Nosim ja', 'Ne mogu pustiti'] : ['Karikaj!', 'Ne karikaj']).map(t => [t, 1]);
    const sigs = spec || g.phase === 'over' || g.phase === 'hand' ? '' : `<div class="signals ${tre ? 'tre' : ''}">
      ${sigList.map(([t, team]) => `<button class="team" data-sig="${t}" ${team ? 'data-team="1"' : ''}>${t}</button>`).join('')}
      ${['👍', '😂', '😮', '🙈', '😤'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}
    </div>`;

    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x) && !(secret && !tre) && !r.tour) tally = g.mode === 4 ? ` · ${r.wins[me % 2]}:${r.wins[1 - me % 2]}` : ` · pobjede ${r.wins[me]}`;

    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${tourLabel(r.tour, g)}${(g.kind === 'treseta' || g.low || r.tour ? MODE_SHORT : MODE_NAMES)[g.mode]}${kindLabel(g.kind || 'briskula', g.low)}${r.code ? ' · ' + esc(r.code) : (g.kind === 'treseta' && g.low ? '' : ' · ' + LEVEL_NAMES[r.level])}${tally}${watchTag(r)}</div>
        <button class="ghost small" id="last" ${g.lastTrick ? '' : 'disabled'}>Zadnji štih</button>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="table mode${g.mode} ${g.mode >= 3 ? 'has-left' : ''} ${tre ? 'tre' : ''}">
        ${seats}${deck}
        <div class="trick" id="trick">${trickHtml}</div>
        <div class="status">${status}</div>
      </div>
      <div class="me ${tre ? 'tre' : ''}">
        <div class="hand ${myTurn ? 'myturn' : ''} ${many ? 'many' : ''} ${tre && handN >= 7 ? 'rows2' : ''} ${spec ? 'spec' : ''}" style="--n:${handN};--r:${Math.ceil(handN / 2)};--r1:${Math.ceil(handN / 2) - 1}">${handHtml}</div>
        <div class="mypl">${plate(me)}</div>
        ${sigs}
      </div>`;

    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#last').onclick = () => { modal = 'last'; render(); };
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    $app.querySelectorAll('.hand .card.playable').forEach(el => el.onclick = () => {
      el.style.transform = 'translateY(-30px)';
      ctrl.play(el.dataset.card);
    });
    $app.querySelectorAll('.hand .card.dim').forEach(el => el.onclick = () => toast('Moraš odgovoriti na boju'));
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, !!b.dataset.team);
    });

    clearTimeout(flyTimer);
    if (g.phase === 'collect') {
      const w = g.trick[winIdx].p;
      flyTimer = setTimeout(() => { const t = document.getElementById('trick'); if (t) t.className = 'trick fly-' + posOf(w, g); }, tre ? 600 : 850);
    }
    // osvježi kad mjehurići isteknu
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }

  // ---------- poker ----------
  const pk = { key: '', open: false, amt: 0 }; // stanje gumba za povišenje
  const chipsHtml = n => `<span class="chips">${n}</span>`;
  const ACT_NAMES = { fold: 'Pas', check: 'Provjera', call: 'Prati', raise: 'Povišenje', bet: 'Ulog', sb: 'Mali blind', bb: 'Veliki blind' };
  function pokerLastActs(g) {
    // zadnji potez svakog igrača u ovom krugu ulaganja
    const out = {};
    for (const e of g.log) {
      if (e.a === 'street' || e.a === 'end') { for (const k in out) if (out[k].a !== 'fold') delete out[k]; continue; }
      if (e.p >= 0) out[e.p] = e;
    }
    return out;
  }
  function actText(e) {
    if (!e) return '';
    if (e.allIn && e.a !== 'fold') return 'All-in';
    return ACT_NAMES[e.a] || '';
  }
  function renderPoker() {
    const r = room, g = r.game;
    const spec = g.you < 0, me = spec ? 0 : g.you;
    const now = Date.now();
    const L = g.legal;
    const myTurn = !!L;
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const acts = pokerLastActs(g);
    const hr = g.phase === 'hand' || g.phase === 'over' ? g.handResult : null;
    const winners = new Set(hr ? [].concat(...hr.pots.map(x => x.winners)) : []);
    const plate = p => {
      const pl = g.players[p];
      const seat = r.seats[p];
      const off = seat && !seat.bot && !seat.connected;
      const turn = g.phase === 'play' && g.turn === p;
      const who = seat || { name: pl.name };
      const av = avWrap(who, turn ? 'turn' : '', bubble(p) + turnRing(r, g, p));
      return `<div class="pl pl-${p === me ? 'me' : posOf(p, g)} ${pl.folded || pl.out ? 'folded' : ''}">${av}<div class="nameplate ${turn ? 'turn' : ''}">
        ${g.dealer === p ? '<span class="dealer" title="Djelitelj">D</span>' : ''}<span class="nm">${esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''} ${pl.out ? '' : chipsHtml(pl.chips)}</div></div>`;
    };
    // ispod igrača: zadnji potez i ulog u ovom krugu
    const betPill = p => {
      const pl = g.players[p];
      const tag = pl.out ? 'Ispao/la' : winners.has(p) ? 'Dobitak' : actText(acts[p]);
      if (!tag && !pl.bet) return '';
      return `<div class="pbet">${tag ? `<span class="act ${winners.has(p) ? 'won' : ''} ${pl.allIn && !pl.folded ? 'allin' : ''}">${tag}</span>` : ''}${pl.bet ? chipsHtml(pl.bet) : ''}</div>`;
    };
    const best = hr && hr.hands ? hr.hands : {};
    let seats = '';
    for (let p = 0; p < g.mode; p++) {
      if (p === me) continue;
      const pos = posOf(p, g), pl = g.players[p];
      const shown = g.shown && g.shown[p];
      const cards = pl.out ? '' : `<div class="pcards ${pl.folded ? 'folded' : ''}">${shown
        ? shown.map(c => `<div class="card sm ${best[p] && best[p].best.includes(c) ? 'best' : ''}">${Art.face(c)}</div>`).join('')
        : Array.from({ length: pl.handCount }, () => `<div class="card sm">${Art.back()}</div>`).join('')}</div>`;
      const hn = shown && best[p] ? `<div class="hname">${esc(best[p].name)}</div>` : '';
      seats += `<div class="seat ${pos}">${pos === 'top' ? cards + plate(p) + hn + betPill(p) : plate(p) + cards + hn + betPill(p)}</div>`;
    }
    // stol: 5 karata, lonac, blindovi
    const myBest = best[me] ? best[me].best : (!spec && g.hand.length && g.board.length >= 3 ? P.bestFive(g.hand.concat(g.board)) : []);
    const board = Array.from({ length: 5 }, (_, i) => g.board[i]
      ? `<div class="card bc ${hr && myBest.includes(g.board[i]) && winners.has(me) ? 'best' : ''}">${Art.face(g.board[i])}</div>`
      : '<div class="card bc slot"></div>').join('');
    const potNow = g.pot;
    const center = `<div class="pboard">
        <div class="bcards">${board}</div>
        <div class="pot">Lonac ${chipsHtml(potNow)}</div>
      </div>`;
    const blinds = `<div class="tscore pblinds"><div class="muted">Ruka ${g.handNo}</div>
        <div class="ts"><span>Blindovi</span><b>${g.sb}/${g.bb}</b></div>
        <div class="muted">${g.blindsIn === 1 ? 'rastu od sljedeće ruke' : 'rastu za ' + g.blindsIn + ' ruke'}</div>${loggedIn() && acc.user.chips != null ? `<div class="muted" title="Žetoni na računu">Račun ${walletHtml(acc.user.chips)}</div>` : ''}</div>`;

    // poruka
    let status = '';
    const streetName = ['Prije flopa', 'Flop', 'Turn', 'River'][g.street] || '';
    if (g.phase === 'play') status = (myTurn ? 'Na potezu si' : 'Igra ' + esc(g.players[g.turn].name) + '…') + ' · ' + streetName + (r.turnDeadline ? ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s` : '');
    else if (g.phase === 'collect') status = g.players.filter(pl => !pl.out && !pl.folded && !pl.allIn).length <= 1 ? 'Otkrivanje karata…' : streetName + ' gotov…';
    else if (hr) status = hr.pots.map(x => x.winners.map(w => esc(g.players[w].name)).join(' i ') + ' nosi ' + x.amount + (x.hand ? ' · ' + esc(x.hand) : '')).join(' · ');
    if (sysMsg) status = esc(sysMsg.text);

    // moje karte i potezi
    const mine = g.players[me];
    const hand = g.hand.slice().sort((a, b) => P.pv(b) - P.pv(a));
    // gledatelj: karte igrača dolje vide se tek kad ih otkrije (kao i za ostale)
    const specCards = spec && !mine.out ? (g.shown && g.shown[me] ? g.shown[me].map(c => `<div class="card ${best[me] && best[me].best.includes(c) ? 'best' : ''} ${mine.folded ? 'dim' : ''}">${Art.face(c)}</div>`)
      : Array.from({ length: mine.handCount }, () => `<div class="card ${mine.folded ? 'dim' : ''}">${Art.back()}</div>`)).join('') : '';
    const handHtml = spec ? specCards : hand.map(c => `<div class="card ${hr && myBest.includes(c) && winners.has(me) ? 'best' : ''} ${mine.folded ? 'dim' : ''}">${Art.face(c)}</div>`).join('');
    const myHandName = g.hand.length === 2 && g.board.length >= 3 && !mine.folded ? P.handName(P.evaluate(g.hand.concat(g.board))) : '';
    let actions = '';
    if (myTurn) {
      const key = g.handNo + ':' + g.trickNo;
      if (pk.key !== key) { pk.key = key; pk.open = false; pk.amt = L.minTo; }
      pk.amt = Math.max(L.minTo, Math.min(L.maxTo, pk.amt));
      const potAfter = potNow + L.toCall;
      const pre = [['Min', L.minTo], ['½ lonca', L.bet + L.toCall + Math.round(potAfter / 2)], ['Lonac', L.bet + L.toCall + potAfter]]
        .map(([t, v]) => [t, Math.max(L.minTo, Math.min(L.maxTo, v))]);
      const raiseWord = L.curBet ? 'Povisi' : 'Uloži';
      actions = `<div class="pact">
        <button class="ghost fold" data-act="fold">Odustani</button>
        <button class="${L.check ? 'ghost' : ''}" data-act="${L.check ? 'check' : 'call'}">${L.check ? 'Provjeri' : L.toCall >= mine.chips ? 'Prati (all-in ' + L.toCall + ')' : 'Prati ' + L.toCall}</button>
        ${L.canRaise ? `<button data-act="open" class="${pk.open ? 'on' : ''}">${raiseWord}…</button>` : ''}
      </div>
      ${L.canRaise && pk.open ? `<div class="praise">
        <div class="row"><input type="range" id="raiseR" min="${L.minTo}" max="${L.maxTo}" step="${Math.max(1, Math.min(g.sb, L.maxTo - L.minTo))}" value="${pk.amt}"><b id="raiseV">${pk.amt}</b></div>
        <div class="row pre">${pre.map(([t, v]) => `<button class="ghost small" data-to="${v}">${t}</button>`).join('')}<button class="ghost small" data-to="${L.maxTo}">Sve</button></div>
        <button id="raiseGo" style="width:100%">${raiseWord} na <span id="raiseV2">${pk.amt}</span>${pk.amt >= L.maxTo ? ' (all-in)' : ''}</button>
      </div>` : ''}`;
    } else if (!spec && g.phase !== 'over' && g.phase !== 'hand') {
      actions = `<div class="signals">${['👍', '😂', '😮', '🙈', '😤', '🤑'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    }
    const myInfo = spec ? (mine.out ? '<div class="hname">Ispao/la</div>' : g.shown && g.shown[me] && best[me] ? `<div class="hname">${esc(best[me].name)}</div>` : '') : mine.out ? '<div class="hname">Ispao/la si – gledaš do kraja</div>' : myHandName ? `<div class="hname">${esc(myHandName)}</div>` : '';

    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x) && !r.tour) tally = ` · pobjede ${r.wins[me]}`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${tourLabel(r.tour, g)}Poker · ${modeName('poker', g.mode, true)}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="table poker mode${g.mode} ${g.mode >= 3 ? 'has-left' : ''}">
        ${seats}${blinds}${center}
        <div class="status">${status}</div>
      </div>
      <div class="me poker">
        ${betPill(me)}
        <div class="hand">${handHtml}</div>
        <div class="mypl">${plate(me)}${myInfo}</div>
        ${actions ? `<div class="pctl">${actions}</div>` : ''}
      </div>`;

    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    $app.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'open') { pk.open = !pk.open; return render(); }
      ctrl.play(a);
    });
    const rr = $app.querySelector('#raiseR');
    const setAmt = v => {
      pk.amt = Math.max(L.minTo, Math.min(L.maxTo, Math.round(+v)));
      if (rr) rr.value = pk.amt;
      $app.querySelector('#raiseV').textContent = pk.amt;
      $app.querySelector('#raiseGo').innerHTML = `${L.curBet ? 'Povisi' : 'Uloži'} na <span id="raiseV2">${pk.amt}</span>${pk.amt >= L.maxTo ? ' (all-in)' : ''}`;
    };
    if (rr) rr.oninput = () => setAmt(rr.value);
    $app.querySelectorAll('[data-to]').forEach(b => b.onclick = () => setAmt(b.dataset.to));
    const go = $app.querySelector('#raiseGo');
    if (go) go.onclick = () => { pk.open = false; ctrl.play(pk.amt >= L.maxTo ? 'allin' : 'raise:' + pk.amt); };
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }

  const placeText = k => k + '. mjesto';
  // ---------- Čovječe ne ljuti se ----------
  // ploča 11 × 11 polja: koordinate su središta polja; boja 0 ima kućicu gore lijevo,
  // ostale boje su ista ploča zakrenuta za 90° (u smjeru kazaljke)
  const CJ_HEX = ['#d8443c', '#2f78d0', '#2ea35f', '#e6b422'];
  const CJ_GEO = (() => {
    const rot = ([x, y]) => [11 - y, x];
    const rotN = (pt, n) => { for (let k = 0; k < n; k++) pt = rot(pt); return pt; };
    const first = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0]].map(([x, y]) => [x + .5, y + .5]);
    const track = [];
    for (let c = 0; c < 4; c++) for (const pt of first) track.push(rotN(pt, c));
    const lane0 = [[1, 5], [2, 5], [3, 5], [4, 5]].map(([x, y]) => [x + .5, y + .5]);
    const yard0 = [[1.3, 1.3], [2.5, 1.3], [1.3, 2.5], [2.5, 2.5]];
    const lane = [0, 1, 2, 3].map(c => lane0.map(pt => rotN(pt, c)));
    const yard = [0, 1, 2, 3].map(c => yard0.map(pt => rotN(pt, c)));
    const pad = [0, 1, 2, 3].map(c => rotN([1.9, 1.9], c));
    return { rot, rotN, track, lane, yard, pad };
  })();
  // položaj figure (boja c, figura i, položaj x) na ploči
  function cjXY(c, i, x) {
    if (x < 0) return CJ_GEO.yard[c][i];
    if (x < CJ.TRACK) return CJ_GEO.track[CJ.abs(c, x)];
    return CJ_GEO.lane[c][x - CJ.TRACK];
  }
  // ploča se okrene tako da je moja kućica dolje lijevo (ondje je kućica boje 3)
  const cjTurns = g => g.you >= 0 ? (3 - g.players[g.you].color + 4) % 4 : 0;
  const cjCorner = (g, color) => ['tl', 'tr', 'br', 'bl'][(color + cjTurns(g)) % 4];
  const cjPrev = { pos: {}, key: '' }; // zadnji prikazani položaji (za animaciju)
  function cjSound(g, og) {
    if (g.rolls > og.rolls) { beep(260, .04, 'square'); setTimeout(() => beep(330, .04, 'square'), 60); setTimeout(() => beep(300, .05, 'square'), 120); }
    if (g.last && (!og.last || g.last.n !== og.last.n)) { if (g.last.cap) { beep(180, .18, 'sawtooth'); setTimeout(() => beep(140, .2, 'sawtooth'), 120); } else sfx.play(); }
  }
  const CJ_PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const cjDieFace = d => `<span class="pips">${Array.from({ length: 9 }, (_, k) => `<i class="${(CJ_PIPS[d] || []).includes(k + 1) ? 'on' : ''}"></i>`).join('')}</span>`;
  function cjBoardSvg(g, myMoves) {
    const K = cjTurns(g);
    const R = pt => { const [x, y] = CJ_GEO.rotN(pt, K); return [+x.toFixed(3), +y.toFixed(3)]; };
    const inPlay = new Set(g.players.map(pl => pl.color));
    let s = `<svg viewBox="0 0 11 11" class="cj-svg" aria-label="Ploča">
      <defs>${CJ_HEX.map((h, c) => `<radialGradient id="cjg${c}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".25" stop-color="${h}"/><stop offset="1" stop-color="${h}" stop-opacity="1"/></radialGradient>`).join('')}
        <radialGradient id="cjbg" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#f7ecd2"/><stop offset="1" stop-color="#e6d2a6"/></radialGradient></defs>
      <rect x=".08" y=".08" width="10.84" height="10.84" rx=".7" class="cj-bg"/>`;
    // kućice (podloge u kutovima)
    for (let c = 0; c < 4; c++) {
      const [x, y] = R(CJ_GEO.pad[c]);
      s += `<circle cx="${x}" cy="${y}" r="1.55" class="cj-pad ${inPlay.has(c) ? '' : 'off'}" style="fill:${CJ_HEX[c]}"/>`;
      for (const pt of CJ_GEO.yard[c]) { const [a, b] = R(pt); s += `<circle cx="${a}" cy="${b}" r=".36" class="cj-hole"/>`; }
    }
    // staza: linija kroz sva polja, pa polja (startna polja u boji igrača)
    s += `<polygon class="cj-path" points="${CJ_GEO.track.map(pt => R(pt).join(',')).join(' ')}"/>`;
    CJ_GEO.track.forEach((pt, k) => {
      const [x, y] = R(pt), start = k % 10 === 0 ? k / 10 : -1;
      s += `<circle cx="${x}" cy="${y}" r=".4" class="cj-sq ${start >= 0 ? 'st' : ''}" ${start >= 0 ? `style="fill:${CJ_HEX[start]}"` : ''}/>`;
      if (start >= 0) s += `<circle cx="${x}" cy="${y}" r=".17" class="cj-stdot"/>`;
    });
    for (let c = 0; c < 4; c++) CJ_GEO.lane[c].forEach(pt => { const [x, y] = R(pt); s += `<circle cx="${x}" cy="${y}" r=".38" class="cj-ln" style="fill:${CJ_HEX[c]}"/>`; });
    // sredina: četiri trokuta u bojama
    const mid = [5.5, 5.5], cs = [[4.85, 4.85], [6.15, 4.85], [6.15, 6.15], [4.85, 6.15]];
    for (let c = 0; c < 4; c++) {
      const a = R(cs[c]), b = R(cs[(c + 1) % 4]), m = R(mid);
      s += `<polygon points="${a.join(',')} ${b.join(',')} ${m.join(',')}" style="fill:${CJ_HEX[(c + 3) % 4]}" class="cj-mid"/>`;
    }
    // kamo može koja moja figura (klik na oznaku = isti potez)
    const me = g.you >= 0 ? g.players[g.you] : null;
    for (const m of myMoves) {
      const [x, y] = R(cjXY(me.color, m.i, m.to));
      s += `<circle cx="${x}" cy="${y}" r=".42" class="cj-dest ${m.cap ? 'cap' : ''}" data-mv="${m.i}"/>`;
    }
    // figure
    const movable = new Set(myMoves.map(m => m.i));
    g.players.forEach((pl, p) => pl.pieces.forEach((x, i) => {
      const [a, b] = R(cjXY(pl.color, i, x));
      const mine = p === g.you && movable.has(i);
      const last = g.last && g.last.p === p && g.last.i === i;
      s += `<g class="cj-pc ${mine ? 'mv' : ''} ${last ? 'last' : ''}" data-pc="${pl.color}:${i}" transform="translate(${a} ${b})" ${mine ? `data-mv="${i}"` : ''}><g class="pin">
        <ellipse cx=".04" cy=".1" rx=".32" ry=".27" class="sh"/>
        <circle r=".31" style="fill:url(#cjg${pl.color})" class="body"/>
        <circle r=".13" cy="-.02" class="head" style="fill:${CJ_HEX[pl.color]}"/>
        ${mine ? '<circle r=".42" class="ring"/>' : ''}</g></g>`;
    }));
    return s + '</svg>';
  }
  // animacija figura: pomaknuta figura ide polje po polje, pojedena leti u kućicu
  function cjAnimate(g) {
    const K = cjTurns(g);
    const R = pt => CJ_GEO.rotN(pt, K);
    const now = {};
    g.players.forEach(pl => pl.pieces.forEach((x, i) => { now[pl.color + ':' + i] = x; }));
    const key = g.players.map(pl => pl.name).join('|') + ':' + K;
    if (cjPrev.key === key && document.querySelector) {
      for (const id in now) {
        const was = cjPrev.pos[id];
        if (was == null || was === now[id]) continue;
        const el = $app.querySelector(`[data-pc="${id}"] .pin`);
        if (!el || !el.animate) continue;
        const [c, i] = id.split(':').map(Number);
        const end = R(cjXY(c, i, now[id]));
        let path;
        if (was < 0) path = [cjXY(c, i, -1)]; // izlazak iz kućice
        else if (now[id] > was && now[id] - was <= 6) { path = []; for (let x = was; x < now[id]; x++) path.push(cjXY(c, i, x)); } // polje po polje
        else path = [cjXY(c, i, was)]; // pojedena: ravno u kućicu
        const frames = path.map(pt => { const [x, y] = R(pt); return { transform: `translate(${(x - end[0]).toFixed(3)}px, ${(y - end[1]).toFixed(3)}px)` }; });
        frames.push({ transform: 'translate(0px, 0px)' });
        try { el.animate(frames, { duration: Math.min(900, 140 * frames.length), easing: 'ease-in-out' }); } catch { }
      }
    }
    cjPrev.pos = now; cjPrev.key = key;
  }
  function renderCovjece() {
    const r = room, g = r.game, me = g.you, spec = me < 0;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const L = g.legal || [];
    const canRoll = L.includes('roll');
    const myMoves = g.phase === 'play' && g.turn === me && g.need === 'move' ? g.moves : [];
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p];
      const off = seat && !seat.bot && !seat.connected;
      const turn = (g.phase === 'play' || g.phase === 'collect') && g.turn === p;
      const who = seat || { name: pl.name };
      const corner = cjCorner(g, pl.color);
      const av = avWrap(who, turn ? 'turn' : '', bubble(p) + turnRing(r, g, p));
      return `<div class="cj-pl ${corner}"><div class="pl ${corner === 'tr' || corner === 'br' ? 'pl-right' : 'pl-left'}">${av}<div class="nameplate ${turn ? 'turn' : ''}">
        <span class="cj-dot c${pl.color}"></span><span class="nm">${p === me ? 'Ti' : esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''}<span class="cj-home" title="Figure u cilju">${pl.home}/4</span></div></div></div>`;
    };
    // status
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const lastLog = g.log[g.log.length - 1];
    let status = '';
    if (g.phase === 'play') {
      if (g.turn === me) status = g.need === 'roll' ? 'Na potezu si: baci kocku' + (g.stuck && g.tries ? ` (pokušaj ${g.tries + 1}/${CJ.TRIES})` : '') : `Bacio/la si ${g.die}: odaberi figuru`;
      else status = (g.need === 'roll' ? esc(g.players[g.turn].name) + ' baca kocku…' : esc(g.players[g.turn].name) + ' bira figuru…');
      if (lastLog && lastLog.a === 'move' && lastLog.cap) status = `💥 ${nm(lastLog.p)} ${lastLog.p === me ? 'si vratio/la' : 'vraća'} ${lastLog.cap.p === me ? 'tvoju figuru' : 'figuru igrača ' + esc(g.players[lastLog.cap.p].name)} u kućicu! · ` + status;
      if (r.turnDeadline && g.turn === me) status += ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s`;
    } else if (g.phase === 'collect') {
      const who = g.turn === me ? 'Nemaš poteza' : esc(g.players[g.turn].name) + ' nema poteza';
      status = `${g.die === 6 ? 'Šestica! ' : ''}${who}${g.stuck && g.die !== 6 && g.tries < CJ.TRIES ? ` · još ${CJ.TRIES - g.tries} ${CJ.TRIES - g.tries === 1 ? 'pokušaj' : 'pokušaja'}` : g.die === 6 ? ', baca ponovno' : ''}`;
    }
    if (sysMsg) status = esc(sysMsg.text);
    const dieColor = g.dieBy >= 0 ? g.players[g.dieBy].color : g.players[g.turn].color;
    const rollKey = g.rolls;
    const rolling = cjPrev.roll !== rollKey && rollKey > 0;
    cjPrev.roll = rollKey;
    const die = `<button class="cj-die c${dieColor} ${canRoll ? 'can' : ''} ${rolling ? 'rolling' : ''}" id="cjDie" ${canRoll ? '' : 'tabindex="-1"'} aria-label="${canRoll ? 'Baci kocku' : 'Kocka: ' + (g.die || '-')}">${g.die ? cjDieFace(g.die) : '<span class="q">🎲</span>'}</button>`;
    const plates = g.players.map((_, p) => plate(p)).join('');
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · pobjede ${r.wins[me] || 0}`;
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😂', '😮', '🙈', '😤', '😈'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">Čovječe · ${modeName('covjece', g.mode, true)}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="cj">
        <div class="cj-wrap">
          ${plates}
          <div class="cj-board">${cjBoardSvg(g, myMoves)}${die}</div>
        </div>
        <div class="cj-ctl">
          <div class="cj-status">${status}</div>
          ${canRoll ? '<button id="cjRoll" class="cj-roll">🎲 Baci kocku</button>' : ''}
          ${sigs}
        </div>
      </div>`;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    const roll = () => { if (canRoll && !renderCovjece.busy) { renderCovjece.busy = true; ctrl.play('roll'); } };
    renderCovjece.busy = false;
    const rb = $app.querySelector('#cjRoll'); if (rb) rb.onclick = roll;
    if (canRoll) $app.querySelector('#cjDie').onclick = roll;
    $app.querySelectorAll('.cj-svg [data-mv]').forEach(el => el.addEventListener('click', () => { if (!renderCovjece.busy) { renderCovjece.busy = true; ctrl.play('m:' + el.dataset.mv); } }));
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    cjAnimate(g);
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  // tipkovnica: razmak ili Enter baca kocku, 1–4 pomiče figuru
  document.addEventListener('keydown', e => {
    const g = room && room.game;
    if (!g || g.kind !== 'covjece' || modal || !ctrl || e.repeat) return;
    if (e.target && /^(INPUT|TEXTAREA|BUTTON)$/.test(e.target.tagName) && !(e.target.id === 'cjDie' || e.target.id === 'cjRoll')) return;
    const L = g.legal || [];
    if ((e.key === ' ' || e.key === 'Enter') && L.includes('roll')) { e.preventDefault(); if (!renderCovjece.busy) { renderCovjece.busy = true; ctrl.play('roll'); } }
    else if (/^[1-4]$/.test(e.key) && L.includes('m:' + (+e.key - 1))) { renderCovjece.busy = true; ctrl.play('m:' + (+e.key - 1)); }
  });
  function covjeceResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const myPlace = res.place.indexOf(me) + 1;
    const title = myPlace === 1 ? 'Pobijedio/la si!' : myPlace ? placeText(myPlace) : esc(g.players[res.winners[0]].name) + ' pobjeđuje';
    const rows = res.place.map((p, k) => {
      const pl = g.players[p];
      return `<tr class="${k === 0 ? 'win' : ''}"><td>${k + 1}. <span class="cj-dot c${pl.color}"></span> ${esc(pl.name)}${p === me ? ' (ti)' : ''}
        <div class="muted ak">pojeo/la ${pl.caps} · ${pl.lost} puta vraćen/a</div></td><td>${pl.home}/4</td></tr>`;
    }).join('');
    const tally = 'Pobjede: ' + r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' · ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      <p class="muted" style="text-align:center">${res.winners[0] === me ? 'Doveo/la si' : esc(g.players[res.winners[0]].name) + ' je prvi/a doveo/la'} sve figure u cilj (kocka je bačena ${g.rolls} puta).</p>
      <table class="scores"><tr class="th"><td></td><td>U cilju</td></tr>${rows}</table>
      <p class="muted" style="text-align:center">${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px">${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  function covjeceRulesHtml() {
    return `<div class="rules"><h2>${CJ_NAME}</h2>
      <p>Igraju 2, 3 ili 4 igrača, svatko za sebe. Svatko ima <b>4 figure</b> u svojoj kućici (u kutu ploče). Figure idu po stazi u smjeru kazaljke na satu, od svog startnog polja (u svojoj boji) cijeli krug do svog cilja (4 polja u boji prema sredini).</p>
      <ul>
        <li>Na potezu baciš kocku (gumb ili klik na kocku, na računalu i razmak) pa odabereš figuru koju pomičeš.</li>
        <li>Iz kućice se izlazi samo sa <b>šesticom</b>, na svoje startno polje. Tko baci šesticu, <b>baca još jednom</b>.</li>
        <li>Dok nemaš nijednu figuru koja se može micati (sve su u kućici), imaš <b>3 pokušaja</b> da baciš šesticu.</li>
        <li>Ako staneš na polje gdje je <b>tuđa figura</b>, ona se vraća u svoju kućicu („Čovječe, ne ljuti se!”). Na polje gdje je tvoja figura ne možeš stati.</li>
        <li>U cilj se ulazi <b>točnim brojem</b>, a u cilju se ne preskaču vlastite figure. Ako nijedna figura ne može ići, potez propada.</li>
        <li>Pobjeđuje tko prvi dovede <b>sve 4 figure</b> u cilj. Ostali su poredani po tome koliko su figura doveli i koliko su daleko stigli.</li>
        <li>U online igri, tko ne odigra na vrijeme, potez mu se odigra automatski i igra ide dalje.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- Šah ----------
  // figure su vlastiti jednostavni SVG crteži (viewBox 45×45), boja se zadaje u CSS-u (.sp.w / .sp.b)
  const SAH_PC = {
    p: '<circle cx="22.5" cy="13" r="5.5"/><path d="M15 38h15l-1-4c-1-5-3-9-4.5-12h-4c-1.5 3-3.5 7-4.5 12z"/><path d="M17.5 21.5h10" class="ln"/>',
    r: '<path d="M12.5 38h20v-4h-2l-1.5-14h2.5v-8h-4v3h-3v-3h-4v3h-3v-3h-4v8h2.5l-1.5 14h-2z"/><path d="M15.5 20h14M14 34h17" class="ln"/>',
    n: '<path d="M14 38h18c.5-8-1-15-3.5-20-2-4-5.5-7.5-9.5-8.5l-1.5-3-2 4.5c-3 2-6 6-7.5 9.5-1 2.5.5 4.5 2.5 4.5 2.2 0 3.3-1.2 5.3-2.4 1.2-.4 2.2-.2 2.2 1-2.5 4-5 8-4 14.4z"/><circle cx="17" cy="15.5" r="1.3" class="dot"/><path d="M14 34h18" class="ln"/>',
    b: '<circle cx="22.5" cy="8.5" r="2.6"/><path d="M14 38h17l-1-4h-2c2-3 3.5-8-.5-13-2-2.6-4-4.4-5-5.4-1 1-3 2.8-5 5.4-4 5-2.5 10-.5 13h-2z"/><path d="M22.5 18v7M19 21.5h7M14 34h17" class="ln"/>',
    q: '<circle cx="9" cy="13" r="2.4"/><circle cx="16" cy="9.5" r="2.4"/><circle cx="22.5" cy="8" r="2.4"/><circle cx="29" cy="9.5" r="2.4"/><circle cx="36" cy="13" r="2.4"/><path d="M12 38h21l-1-4 3.5-19-6.5 9-1-13.5-5.5 12-5.5-12-1 13.5-6.5-9 3.5 19z"/><path d="M13 34h19" class="ln"/>',
    k: '<path d="M22.5 4v8M19 7.5h7" class="cr"/><path d="M12 38h21l-1-4c3.5-5 5-12-1.5-15-3.5-1.5-6.5 0-8 3.5-1.5-3.5-4.5-5-8-3.5-6.5 3-5 10-1.5 15z"/><path d="M13 34h19M22.5 22v11" class="ln"/>',
  };
  const sahPiece = pc => pc ? `<svg viewBox="0 0 45 45" class="sp ${SA.isW(pc) ? 'w' : 'b'}" aria-hidden="true">${SAH_PC[pc.toLowerCase()]}</svg>` : '';
  // SAN s figuricama (Nf3 → [skakač]f3), da se ne miješaju engleska i hrvatska slova; sličice su iste na svakom uređaju
  const sahFig = c => `<i class="fig">${sahPiece(c)}</i>`;
  const sahSan = s => esc(s).replace(/^[KQRBN]/, c => sahFig(c)).replace(/=([QRBN])/, (_, c) => '=' + sahFig(c));
  const SAH_NAMES = { p: 'pješak', n: 'skakač', b: 'lovac', r: 'top', q: 'dama', k: 'kralj' };
  const sahUI = { sel: -1, key: '', promo: null, hideRes: null };
  const fmtClock = ms => { if (ms == null) return ''; const t = Math.max(0, ms), s = Math.ceil(t / 1000); return t < 10000 && t > 0 ? (t / 1000).toFixed(1).replace('.', ',') : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function sahSound(g, og) {
    if (g.san.length > og.san.length && g.last) {
      if (g.check >= 0) { beep(660, .08, 'square'); setTimeout(() => beep(520, .1, 'square'), 90); }
      else if (g.last.cap) { beep(300, .06, 'square'); setTimeout(() => beep(220, .08, 'square'), 60); }
      else sfx.play();
    }
    if (g.offer >= 0 && og.offer < 0 && g.offer !== g.you) sfx.chat();
  }
  // preostalo vrijeme igrača p (lokalno odbrojavanje od zadnje poruke servera)
  function sahTime(r, g, p) {
    const t = g.players[p].time;
    if (t == null) return null;
    return g.phase === 'play' && g.turn === p ? Math.max(0, t - (Date.now() - (r.clockAt || Date.now()))) : t;
  }
  function renderSah() {
    const r = room, g = r.game, me = g.you, spec = me < 0;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const flip = !spec && g.players[me].color === 'b';
    const top = spec ? (g.players[0].color === 'w' ? 1 : 0) : 1 - me, bot = 1 - top;
    // nova pozicija: poništi odabir
    const key = g.san.length + ':' + g.phase;
    document.querySelectorAll('.sah-ghost').forEach(x => x.remove()); // ostatak prekinutog povlačenja
    if (sahUI.key !== key) { sahUI.key = key; sahUI.sel = -1; sahUI.promo = null; }
    if (g.phase !== 'over' && sahUI.hideRes) sahUI.hideRes = null;
    const L = g.legal || [];
    const myTurn = !spec && g.phase === 'play' && g.turn === me;
    const from = {};
    for (const m of L) { const f = SA.sqOf(m.slice(0, 2)); (from[f] = from[f] || []).push(m); }
    const targets = new Set(sahUI.sel >= 0 ? (from[sahUI.sel] || []).map(m => SA.sqOf(m.slice(2, 4))) : []);
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p] || { name: pl.name };
      const off = seat && !seat.bot && seat.connected === false;
      const turn = g.phase === 'play' && g.turn === p;
      const t = sahTime(r, g, p);
      const caps = pl.color === 'w' ? g.captured.b : g.captured.w; // što je ovaj igrač pojeo
      const adv = (pl.color === 'w' ? 1 : -1) * g.material;
      const clock = t == null ? '' : `<span class="sah-clk ${turn ? 'run' : ''} ${t < 20000 ? 'low' : ''}" ${turn ? `data-clk="${now + t}"` : ''}>${fmtClock(t)}</span>`;
      return `<div class="sah-pl ${p === bot ? 'sah-dn' : 'sah-up'}">
        ${avWrap(seat, turn ? 'turn' : '', bubble(p))}
        <div class="sah-pi"><div class="nameplate ${turn ? 'turn' : ''}"><span class="sah-c ${pl.color}"></span><span class="nm">${p === me ? 'Ti' : esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''}</div>
          <div class="sah-caps">${caps.map(c => `<i>${sahPiece(c)}</i>`).join('')}${adv > 0 ? `<b>+${adv}</b>` : ''}</div></div>
        ${clock}
      </div>`;
    };
    // ploča
    let sq = '';
    for (let vr = 0; vr < 8; vr++) for (let vf = 0; vf < 8; vf++) {
      const rank = flip ? vr : 7 - vr, file = flip ? 7 - vf : vf, s = rank * 8 + file;
      const pc = g.board[s];
      const cls = ['sq', (rank + file) % 2 ? 'sl' : 'sd'];
      if (g.last && (g.last.from === s || g.last.to === s)) cls.push('lm');
      if (s === g.check) cls.push('chk');
      if (s === sahUI.sel) cls.push('sel');
      if (targets.has(s)) cls.push(pc || (g.board[sahUI.sel] && g.board[sahUI.sel].toLowerCase() === 'p' && (s & 7) !== (sahUI.sel & 7)) ? 'tgc' : 'tg');
      if (myTurn && from[s]) cls.push('mv');
      const coord = (vf === 0 ? `<span class="rk">${rank + 1}</span>` : '') + (vr === 7 ? `<span class="fl">${SA.FILES[file]}</span>` : '');
      sq += `<div class="${cls.join(' ')}" data-sq="${s}">${coord}${sahPiece(pc)}</div>`;
    }
    let promo = '';
    if (sahUI.promo) {
      const c = g.players[me].color;
      promo = `<div class="sah-promo"><div>${['q', 'r', 'b', 'n'].map(x => `<button data-promo="${x}" aria-label="${SAH_NAMES[x]}">${sahPiece(c === 'w' ? x.toUpperCase() : x)}</button>`).join('')}<button class="ghost small" data-promo="">✕</button></div></div>`;
    }
    // status
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    let status = '';
    if (g.phase === 'play') {
      if (spec) status = `Na potezu: ${esc(g.players[g.turn].name)} (${g.players[g.turn].color === 'w' ? 'bijeli' : 'crni'})`;
      else status = myTurn ? (g.check >= 0 ? '⚠ Šah! Zaštiti kralja' : 'Na potezu si') : esc(g.players[g.turn].name) + (g.players[g.turn].bot ? ' razmišlja…' : ' je na potezu…');
      if (g.check >= 0 && !myTurn) status = 'Šah! · ' + status;
    } else if (g.phase === 'over') status = sahReason(g, nm);
    if (sysMsg) status = esc(sysMsg.text);
    const offerIn = !spec && g.phase === 'play' && g.offer >= 0 && g.offer !== me;
    const offerOut = !spec && g.phase === 'play' && g.offer === me;
    const offerBar = offerIn ? `<div class="sah-offer">½ ${esc(g.players[g.offer].name)} nudi remi <button id="sahAcc" class="small">Prihvati</button><button id="sahDec" class="ghost small">Odbij</button></div>`
      : offerOut ? '<div class="sah-offer muted">Ponudio/la si remi, čeka se odgovor…</div>'
      : spec && g.offer >= 0 && g.phase === 'play' ? `<div class="sah-offer muted">${esc(g.players[g.offer].name)} nudi remi</div>` : '';
    // potezi (parovi: 1. e4 e5)
    let mv = '';
    for (let i = 0; i < g.san.length; i += 2) mv += `<span class="mn">${i / 2 + 1}.</span><span class="${i === g.san.length - 1 ? 'cur' : ''}">${sahSan(g.san[i])}</span><span class="${i + 1 === g.san.length - 1 ? 'cur' : ''}">${g.san[i + 1] ? sahSan(g.san[i + 1]) : ''}</span>`;
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · ${r.wins[me] || 0}:${r.wins[1 - me] || 0}`;
    const btns = spec ? '' : g.phase === 'play'
      ? `<button class="ghost small" id="sahDraw" ${g.canOffer && !offerIn ? '' : 'disabled'}>½ Ponudi remi</button><button class="ghost small" id="sahRes">🏳 Predaj</button>`
      : `<button class="small" id="sahShowRes">Rezultat</button>`;
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😮', '🤔', '😂', '😤', '🤝'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">Šah${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${g.clock ? ` · ${g.clock.min}+${g.clock.inc / 1000}` : ''}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="sah">
        <div class="sah-main">
          ${plate(top)}
          <div class="sah-bw"><div class="sah-board ${flip ? 'flip' : ''} ${myTurn ? 'my' : ''}">${sq}</div>${promo}</div>
          ${plate(bot)}
        </div>
        <div class="sah-side">
          <div class="sah-status">${status}</div>
          ${offerBar}
          <div class="sah-moves" id="sahMoves">${mv || '<span class="muted">Još nema poteza. Bijeli igra prvi.</span>'}</div>
          <div class="sah-btns">${btns}</div>
          ${sigs}
        </div>
      </div>`;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    const ml = $app.querySelector('#sahMoves'); if (ml) { ml.scrollTop = ml.scrollHeight; ml.scrollLeft = ml.scrollWidth; }
    const send = m => { if (renderSah.busy) return; renderSah.busy = true; sahUI.sel = -1; sahUI.promo = null; ctrl.play(m); };
    renderSah.busy = false;
    if (myTurn) $app.querySelectorAll('.sah-board .sq').forEach(el => el.addEventListener('click', () => {
      if (Date.now() - (renderSah.dragEnd || 0) < 400) return; // klik odmah nakon povlačenja
      const s = +el.dataset.sq;
      if (sahUI.sel >= 0 && targets.has(s)) {
        const ms = from[sahUI.sel].filter(m => SA.sqOf(m.slice(2, 4)) === s);
        if (ms.length > 1) { sahUI.promo = { from: sahUI.sel, to: s }; return render(); } // promocija: izbor figure
        return send(ms[0]);
      }
      sahUI.sel = from[s] && s !== sahUI.sel ? s : -1; sahUI.promo = null;
      render();
    }));
    // povlačenje figure (miš ili prst); kratki dodir i dalje radi kao klik
    const board = $app.querySelector('.sah-board');
    if (myTurn && board && !sahUI.promo) {
      let dg = null;
      const sqAt = (x, y) => { const el = document.elementFromPoint(x, y), q = el && el.closest ? el.closest('.sah-board .sq') : null; return q ? +q.dataset.sq : -1; };
      const tryMove = (f, t) => {
        const ms = (from[f] || []).filter(m => SA.sqOf(m.slice(2, 4)) === t);
        if (!ms.length) return false;
        if (ms.length > 1) { sahUI.sel = f; sahUI.promo = { from: f, to: t }; render(); } else send(ms[0]);
        return true;
      };
      board.addEventListener('pointerdown', e => {
        if (e.button > 0 || dg) return;
        const q = e.target.closest('.sq'), s = q ? +q.dataset.sq : -1, pc = q && q.querySelector('.sp');
        if (s < 0 || !from[s] || !pc) return;
        dg = { s, q, pc, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null };
      });
      board.addEventListener('pointermove', e => {
        if (!dg || e.pointerId !== dg.id) return;
        if (!dg.ghost) {
          if (Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < 6) return;
          const w = dg.q.getBoundingClientRect().width * 1.15;
          dg.ghost = dg.pc.cloneNode(true); dg.ghost.classList.add('sah-ghost');
          dg.ghost.style.width = dg.ghost.style.height = w + 'px';
          document.body.appendChild(dg.ghost);
          dg.pc.style.opacity = '.3';
          board.querySelectorAll('.sq').forEach(el => el.classList.remove('sel', 'tg', 'tgc'));
          dg.q.classList.add('sel');
          for (const m of from[dg.s]) { const t = SA.sqOf(m.slice(2, 4)), el = board.querySelector(`[data-sq="${t}"]`); if (el) el.classList.add(g.board[t] ? 'tgc' : 'tg'); }
          try { board.setPointerCapture(e.pointerId); } catch (_) { /* stariji preglednici */ }
        }
        dg.ghost.style.left = e.clientX + 'px'; dg.ghost.style.top = e.clientY + 'px';
        e.preventDefault();
      });
      const end = e => {
        if (!dg || e.pointerId !== dg.id) return;
        const d = dg; dg = null;
        if (!d.ghost) return; // samo dodir: klik radi kao i prije
        d.ghost.remove(); renderSah.dragEnd = Date.now();
        const t = e.type === 'pointerup' ? sqAt(e.clientX, e.clientY) : -1;
        if (t >= 0 && t !== d.s && tryMove(d.s, t)) return;
        sahUI.sel = d.s; render(); // pušteno izvan dozvoljenog polja: figura ostaje odabrana
      };
      board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
    }
    $app.querySelectorAll('[data-promo]').forEach(b => b.onclick = () => {
      const x = b.dataset.promo, pr = sahUI.promo;
      if (!x || !pr) { sahUI.promo = null; return render(); }
      send(SA.sqName(pr.from) + SA.sqName(pr.to) + x);
    });
    const dr = $app.querySelector('#sahDraw'); if (dr) dr.onclick = () => { if (window.confirm('Ponuditi protivniku remi?')) ctrl.play('draw'); };
    const rs = $app.querySelector('#sahRes'); if (rs) rs.onclick = () => { if (window.confirm('Predati partiju? Protivnik pobjeđuje.')) ctrl.play('resign'); };
    const ac = $app.querySelector('#sahAcc'); if (ac) ac.onclick = () => ctrl.play('draw');
    const dc = $app.querySelector('#sahDec'); if (dc) dc.onclick = () => ctrl.play('decline');
    const sr = $app.querySelector('#sahShowRes'); if (sr) sr.onclick = () => { sahUI.hideRes = null; render(); };
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  // sat: odbrojavanje za igrača na potezu (zaokruženo na sekunde, ispod 10 s na desetinke)
  setInterval(() => {
    for (const el of document.querySelectorAll('[data-clk]')) {
      const left = +el.dataset.clk - Date.now(), t = fmtClock(left);
      if (el.textContent !== t) el.textContent = t;
      el.classList.toggle('low', left < 20000);
    }
  }, 100);
  function sahReason(g, nm) {
    const res = g.result;
    if (!res) return '';
    const w = res.winners[0], l = 1 - w;
    return {
      mat: `Šah-mat! ${nm(w)} ${w === g.you ? 'pobjeđuješ' : 'pobjeđuje'}.`,
      predaja: `${nm(l)} ${l === g.you ? 'si predao/la' : 'predaje'} partiju.`,
      vrijeme: res.draw ? `${nm(g.turn)}: isteklo je vrijeme, ali protivnik nema čime matirati – remi.` : `${nm(l)}: isteklo je vrijeme.`,
      pat: 'Pat: igrač na potezu nema nijedan potez, a nije u šahu – remi.',
      materijal: 'Na ploči nema dovoljno figura za mat – remi.',
      ponavljanje: 'Ista pozicija se ponovila tri puta – remi.',
      50: '50 poteza bez uzimanja i bez pomaka pješaka – remi.',
      dogovor: 'Remi dogovorom.',
    }[res.reason] || '';
  }
  function sahResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const title = res.draw ? 'Remi' : res.winners[0] === me ? 'Pobijedio/la si!' : me >= 0 ? 'Izgubio/la si' : esc(g.players[res.winners[0]].name) + ' pobjeđuje';
    const tally = r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' : ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${res.draw ? '½–½' : res.reason === 'mat' ? '♔ ' : ''}${title}</div>
      <p style="text-align:center">${sahReason(g, nm)}</p>
      <p class="muted" style="text-align:center">Odigrano poteza: ${Math.ceil(res.moves / 2)} · ${g.players.map((p, i) => `${esc(p.name)} (${p.color === 'w' ? 'bijeli' : 'crni'})`).join(' – ')}</p>
      <p class="muted" style="text-align:center">Pobjede u ovoj sobi: ${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px"><button class="ghost" id="sahBoard">Pogledaj ploču</button>${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  // povijest: potezi iz zapisa partije ponovno se odigraju, da se dobije zapis (e4, ♘f3...) i završna pozicija
  function sahLogHtml(g) {
    const st = SA.newGame(2, { dealer: 0 });
    let txt = '', n = 0, end = '';
    const nm = p => p >= 0 && g.players[p] ? esc(g.players[p].name) : '?';
    for (const x of g.moves || []) {
      if (x.c === 'resign') { end = nm(x.p) + ' predaje.'; continue; }
      if (x.c === 'draw') { end = st.offer >= 0 && st.offer !== x.p ? 'Remi dogovorom.' : end; SA.play(st, x.p, 'draw'); continue; }
      if (x.c === 'decline') { SA.play(st, x.p, 'decline'); continue; }
      const before = st.san.length;
      if (!SA.play(st, st.turn, x.c) || st.san.length === before) continue;
      const s = st.san[st.san.length - 1];
      txt += (n % 2 === 0 ? `<span class="mn">${n / 2 + 1}.</span>` : '') + `<span>${sahSan(s)}</span>`;
      n++;
    }
    let board = '';
    for (let vr = 0; vr < 8; vr++) for (let f = 0; f < 8; f++) { const rk = 7 - vr, s = rk * 8 + f; board += `<div class="sq ${(rk + f) % 2 ? 'sl' : 'sd'}">${sahPiece(st.pos.b[s])}</div>`; }
    return `<div class="sah-moves log">${txt || '<span class="muted">Nema poteza.</span>'}</div>${end ? `<div class="ll muted">${end}</div>` : ''}
      <div class="sah-board mini">${board}</div>`;
  }
  function sahRulesHtml() {
    return `<div class="rules"><h2>Šah</h2>
      <p>Igraju dvoje: bijeli i crni. Bijeli igra prvi, a u online sobi i protiv botova boje se izmjenjuju svake partije. Cilj je <b>matirati</b> protivničkog kralja: napasti ga tako da se nikako ne može obraniti.</p>
      <ul>
        <li>Klikni (dodirni) svoju figuru, pa polje na koje je želiš pomaknuti. Točkice pokazuju sve dopuštene poteze.</li>
        <li><b>Kralj</b> ide jedno polje u bilo kojem smjeru, <b>dama</b> koliko god polja ravno ili dijagonalno, <b>top</b> ravno, <b>lovac</b> dijagonalno, <b>skakač</b> u obliku slova L (i preskače figure).</li>
        <li><b>Pješak</b> ide naprijed jedno polje (iz početnog položaja može i dva), a uzima dijagonalno. Kad stigne do zadnjeg reda, pretvara se u damu, topa, lovca ili skakača (biraš sam/a).</li>
        <li><b>En passant</b>: ako protivnički pješak prijeđe dva polja i stane pokraj tvog pješaka, odmah u sljedećem potezu ga možeš uzeti kao da je otišao samo jedno polje.</li>
        <li><b>Rokada</b>: kralj ide dva polja prema topu, a top preskoči kralja. Može samo ako se ni kralj ni taj top još nisu micali, između njih nema figura, a kralj nije u šahu i ne prolazi kroz napadnuto polje.</li>
        <li>Ne smiješ odigrati potez nakon kojeg je tvoj kralj napadnut (<b>šah</b>). Tko je u šahu i nema potez kojim se obrani, dobio je <b>mat</b> i gubi.</li>
        <li><b>Remi</b> (neriješeno): pat (igrač na potezu nema dopušten potez, a nije u šahu), premalo figura za mat, ista pozicija tri puta, 50 poteza bez uzimanja i bez pomaka pješaka, ili dogovor (gumb „Ponudi remi”).</li>
        <li>Gumb „Predaj” odmah završava partiju porazom. U online sobi izlazak iz partije također znači predaju.</li>
        <li><b>Šahovski sat</b> (online, kad igraju dva igrača): svatko ima zadano vrijeme za cijelu partiju (npr. 10 min) i dobije nekoliko sekundi za svaki odigrani potez. Kome istekne vrijeme, gubi, osim ako protivnik više nema čime matirati (onda je remi).</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- Četiri u nizu ----------
  // ploča: 7 stupaca × 6 redova; stupac je gumb, žeton padne na najniže slobodno mjesto
  const NZ_NAME = 'Četiri u nizu';
  const nzPrev = { n: -1 }; // zadnji prikazani potez (za animaciju pada žetona)
  function nizSound(g, og) {
    if (g.n > og.n) { beep(g.last && g.last.p === g.you ? 380 : 300, .05, 'triangle'); setTimeout(() => beep(200, .07, 'triangle'), 70); }
  }
  const nzDisc = (g, p) => `nz-d c${g.players[p].color}`;
  function nizBoardHtml(g, opts) {
    opts = opts || {};
    const L = opts.legal || [];
    let cols = '';
    for (let c = 0; c < NZ.COLS; c++) {
      const can = L.includes(String(c)), drop = can ? NZ.dropRow(g.board, c) : -1;
      let cells = '';
      for (let r = NZ.ROWS - 1; r >= 0; r--) {
        const s = NZ.idx(r, c), v = g.board[s];
        const cls = ['nz-cell'];
        if (r === drop) cls.push('tg');
        if (g.line && g.line.includes(s)) cls.push('win');
        let disc = '';
        if (v >= 0) {
          const isLast = opts.anim && g.last && g.last.s === s;
          disc = `<i class="${nzDisc(g, v)}${g.last && g.last.s === s ? ' last' : ''}${isLast ? ' drop' : ''}"${isLast ? ` style="--f:${NZ.ROWS - r}"` : ''}></i>`;
        }
        cells += `<span class="${cls.join(' ')}">${disc}</span>`;
      }
      cols += opts.mini ? `<div class="nz-col">${cells}</div>` : `<button class="nz-col${can ? ' can' : ''}" data-col="${c}" ${can ? '' : 'tabindex="-1"'} aria-label="Stupac ${c + 1}">${cells}</button>`;
    }
    return `<div class="nz-board${opts.mini ? ' mini' : ''}${opts.my ? ' my' : ''}${opts.me != null && opts.me >= 0 ? ' me' + g.players[opts.me].color : ''}">${cols}</div>`;
  }
  function nizReason(g, nm) {
    const res = g.result;
    if (!res) return '';
    if (res.forfeit != null) return `${nm(res.forfeit)} ${res.forfeit === g.you ? 'nisi odigrao/la' : 'nije odigrao/la'} na vrijeme.`;
    if (res.draw) return 'Ploča je puna, a nitko nije složio četiri u nizu – neriješeno.';
    const w = res.winners[0], l = 1 - w;
    if (res.reason === 'predaja') return `${nm(l)} ${l === g.you ? 'si predao/la' : 'predaje'} partiju.`;
    return `${nm(w)} ${w === g.you ? 'si složio/la' : 'slaže'} četiri u nizu!`;
  }
  function renderNiz() {
    const r = room, g = r.game, me = g.you, spec = me < 0;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const top = spec ? 1 - g.first : 1 - me, bot = 1 - top;
    const L = g.legal || [];
    const myTurn = !spec && g.phase === 'play' && g.turn === me;
    if (g.phase !== 'over' && sahUI.hideRes) sahUI.hideRes = null;
    const anim = g.last && nzPrev.n !== g.last.n && g.last.n === g.n;
    nzPrev.n = g.last ? g.last.n : -1;
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p] || { name: pl.name };
      const off = seat && !seat.bot && seat.connected === false;
      const turn = g.phase === 'play' && g.turn === p;
      const n = g.board.filter(x => x === p).length;
      return `<div class="sah-pl ${p === bot ? 'sah-dn' : 'sah-up'}">
        ${avWrap(seat, turn ? 'turn' : '', bubble(p) + turnRing(r, g, p))}
        <div class="sah-pi"><div class="nameplate ${turn ? 'turn' : ''}"><i class="${nzDisc(g, p)} dot"></i><span class="nm">${p === me ? 'Ti' : esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''}</div>
          <div class="nz-cnt muted">${NZ.COLOR_NAMES[pl.color]} · ${n} ${n % 10 === 1 && n !== 11 ? 'žeton' : 'žetona'}${p === g.first ? ' · igra prvi' : ''}</div></div>
      </div>`;
    };
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    let status = '';
    if (g.phase === 'play') {
      if (spec) status = `Na potezu: ${esc(g.players[g.turn].name)} (${NZ.COLOR_NAMES[g.players[g.turn].color].toLowerCase()})`;
      else status = myTurn ? (g.n ? 'Na potezu si: odaberi stupac' : 'Ti igraš prvi: odaberi stupac') : esc(g.players[g.turn].name) + (g.players[g.turn].bot ? ' razmišlja…' : ' je na potezu…');
      if (r.turnDeadline && myTurn) status += ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s`;
    } else if (g.phase === 'over') status = nizReason(g, nm);
    if (sysMsg) status = esc(sysMsg.text);
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · ${r.wins[me] || 0}:${r.wins[1 - me] || 0}`;
    const btns = spec ? '' : g.phase === 'play' ? '<button class="ghost small" id="nzRes">🏳 Predaj</button>' : '<button class="small" id="nzShowRes">Rezultat</button>';
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😮', '🤔', '😂', '😤', '🤝'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${NZ_NAME}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="sah nz">
        <div class="sah-main">
          ${plate(top)}
          <div class="nz-bw">${nizBoardHtml(g, { legal: myTurn ? L : [], my: myTurn, me, anim })}</div>
          ${plate(bot)}
        </div>
        <div class="sah-side">
          <div class="sah-status">${status}</div>
          <div class="sah-btns">${btns}</div>
          ${sigs}
        </div>
      </div>`;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    renderNiz.busy = false;
    $app.querySelectorAll('.nz-col.can').forEach(b => b.onclick = () => { if (!renderNiz.busy) { renderNiz.busy = true; ctrl.play(b.dataset.col); } });
    const rs = $app.querySelector('#nzRes'); if (rs) rs.onclick = () => { if (window.confirm('Predati partiju? Protivnik pobjeđuje.')) ctrl.play('resign'); };
    const sr = $app.querySelector('#nzShowRes'); if (sr) sr.onclick = () => { sahUI.hideRes = null; render(); };
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  // tipkovnica: 1–7 ubacuje žeton u stupac
  document.addEventListener('keydown', e => {
    const g = room && room.game;
    if (!g || g.kind !== 'niz' || modal || !ctrl || e.repeat || renderNiz.busy) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (/^[1-7]$/.test(e.key) && (g.legal || []).includes(String(+e.key - 1))) { renderNiz.busy = true; ctrl.play(String(+e.key - 1)); }
  });
  function nizResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const title = res.draw ? 'Neriješeno' : res.winners[0] === me ? 'Pobijedio/la si!' : me >= 0 ? 'Izgubio/la si' : esc(g.players[res.winners[0]].name) + ' pobjeđuje';
    const tally = r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' : ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      <p style="text-align:center">${nizReason(g, nm)}</p>
      <p class="muted" style="text-align:center">Ubačeno žetona: ${g.n} · ${g.players.map(p => `${esc(p.name)} (${NZ.COLOR_NAMES[p.color].toLowerCase()})`).join(' – ')}</p>
      <p class="muted" style="text-align:center">Pobjede u ovoj sobi: ${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px"><button class="ghost" id="sahBoard">Pogledaj ploču</button>${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  // povijest: potezi se ponovno odigraju da se vidi završna ploča
  function nizLogHtml(g) {
    const st = NZ.newGame(2, { dealer: 0 });
    const nm = p => p >= 0 && g.players[p] ? esc(g.players[p].name) : '?';
    let txt = '', end = '';
    for (const x of g.moves || []) {
      if (x.c === 'resign') { end = nm(x.p) + ' predaje.'; continue; }
      st.turn = x.p; // tko je igrao prvi, piše u zapisu
      if (!st.n) { st.first = x.p; st.players.forEach((pl, i) => { pl.color = i === x.p ? 0 : 1; }); }
      if (!NZ.play(st, x.p, x.c)) continue;
      txt += `<span><i class="${nzDisc(st, x.p)} dot"></i>${+x.c + 1}</span>`;
    }
    if (st.result && !end) end = st.result.draw ? 'Ploča je puna – neriješeno.' : nm(st.result.winners[0]) + ' slaže četiri u nizu.';
    return `<div class="sah-moves log nz-log">${txt || '<span class="muted">Nema poteza.</span>'}</div>${end ? `<div class="ll muted">${end}</div>` : ''}
      ${nizBoardHtml(st, { mini: true })}`;
  }
  function nizRulesHtml() {
    return `<div class="rules"><h2>${NZ_NAME}</h2>
      <p>Igraju dvoje, crveni i plavi. Ploča je uspravna, ima <b>7 stupaca i 6 redova</b>. Crveni igra prvi, a u sobi i protiv botova boje (i tko počinje) se izmjenjuju svake partije.</p>
      <ul>
        <li>Na potezu klikneš (dodirneš) stupac, a tvoj žeton padne na <b>najniže slobodno mjesto</b> u tom stupcu. Na računalu možeš i tipkama 1–7.</li>
        <li>Pobjeđuje tko prvi složi <b>četiri svoja žetona u nizu</b>: vodoravno, okomito ili dijagonalno.</li>
        <li>Kad se ploča napuni, a nitko nije složio niz, partija je <b>neriješena</b>.</li>
        <li>Pazi na protivnika: ako ima tri u nizu i slobodno mjesto do njih, moraš ga blokirati.</li>
        <li>Gumb „Predaj” odmah završava partiju porazom. U online sobi izlazak iz partije također znači predaju, a tko ne odigra na vrijeme, gubi.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- Križić-kružić (3 × 3, za dvoje) ----------
  const XO_NAME = 'Križić-kružić';
  const xoPrev = { n: -1 }; // zadnji prikazani potez (za animaciju crtanja znaka)
  // znak: boja 0 = križić, 1 = kružić (SVG, da izgleda isto na svim uređajima)
  const xoMark = (c, cls) => c === 0
    ? `<svg class="xo-m x${cls ? ' ' + cls : ''}" viewBox="0 0 100 100" aria-label="križić"><path pathLength="1" d="M22 22 L78 78"/><path pathLength="1" d="M78 22 L22 78"/></svg>`
    : `<svg class="xo-m o${cls ? ' ' + cls : ''}" viewBox="0 0 100 100" aria-label="kružić"><circle pathLength="1" cx="50" cy="50" r="29"/></svg>`;
  function xoBoardHtml(g, opts) {
    opts = opts || {};
    const L = opts.legal || [];
    let cells = '';
    for (let s = 0; s < XO.CELLS; s++) {
      const v = g.board[s], can = L.includes(String(s));
      const cls = ['xo-cell'];
      if (can) cls.push('can');
      if (g.line && g.line.includes(s)) cls.push('win');
      const mark = v >= 0 ? xoMark(g.players[v].color, (g.last && g.last.s === s ? 'last' : '') + (opts.anim && g.last && g.last.s === s ? ' draw' : '')) : '';
      cells += opts.mini ? `<div class="${cls.join(' ')}">${mark}</div>`
        : `<button class="${cls.join(' ')}" data-cell="${s}" ${can ? '' : 'tabindex="-1"'} aria-label="Polje ${s + 1}">${mark}${can && opts.me != null && opts.me >= 0 ? `<span class="xo-ghost">${xoMark(g.players[opts.me].color)}</span>` : ''}</button>`;
    }
    return `<div class="xo-board${opts.mini ? ' mini' : ''}${opts.my ? ' my' : ''}">${cells}</div>`;
  }
  function xoReason(g, nm) {
    const res = g.result;
    if (!res) return '';
    if (res.forfeit != null) return `${nm(res.forfeit)} ${res.forfeit === g.you ? 'nisi odigrao/la' : 'nije odigrao/la'} na vrijeme.`;
    if (res.draw) return 'Ploča je puna, a nitko nije složio tri u redu – neriješeno.';
    const w = res.winners[0], l = 1 - w;
    if (res.reason === 'predaja') return `${nm(l)} ${l === g.you ? 'si predao/la' : 'predaje'} partiju.`;
    return `${nm(w)} ${w === g.you ? 'si složio/la' : 'slaže'} tri u redu!`;
  }
  function renderXo() {
    const r = room, g = r.game, me = g.you, spec = me < 0;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const top = spec ? 1 - g.first : 1 - me, bot = 1 - top;
    const L = g.legal || [];
    const myTurn = !spec && g.phase === 'play' && g.turn === me;
    if (g.phase !== 'over' && sahUI.hideRes) sahUI.hideRes = null;
    const anim = g.last && xoPrev.n !== g.last.n && g.last.n === g.n;
    xoPrev.n = g.last ? g.last.n : -1;
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p] || { name: pl.name };
      const off = seat && !seat.bot && seat.connected === false;
      const turn = g.phase === 'play' && g.turn === p;
      return `<div class="sah-pl ${p === bot ? 'sah-dn' : 'sah-up'}">
        ${avWrap(seat, turn ? 'turn' : '', bubble(p) + turnRing(r, g, p))}
        <div class="sah-pi"><div class="nameplate ${turn ? 'turn' : ''}"><span class="xo-dot">${xoMark(pl.color)}</span><span class="nm">${p === me ? 'Ti' : esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''}</div>
          <div class="nz-cnt muted">${XO.COLOR_NAMES[pl.color]}${p === g.first ? ' · igra prvi' : ''}</div></div>
      </div>`;
    };
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    let status = '';
    if (g.phase === 'play') {
      if (spec) status = `Na potezu: ${esc(g.players[g.turn].name)} (${XO.COLOR_NAMES[g.players[g.turn].color].toLowerCase()})`;
      else status = myTurn ? (g.n ? 'Na potezu si: odaberi polje' : 'Ti igraš prvi: odaberi polje') : esc(g.players[g.turn].name) + (g.players[g.turn].bot ? ' razmišlja…' : ' je na potezu…');
      if (r.turnDeadline && myTurn) status += ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s`;
    } else if (g.phase === 'over') status = xoReason(g, nm);
    if (sysMsg) status = esc(sysMsg.text);
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · ${r.wins[me] || 0}:${r.wins[1 - me] || 0}`;
    const btns = spec ? '' : g.phase === 'play' ? '<button class="ghost small" id="xoRes">🏳 Predaj</button>' : '<button class="small" id="xoShowRes">Rezultat</button>';
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😮', '🤔', '😂', '😤', '🤝'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${XO_NAME}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="sah nz xo">
        <div class="sah-main">
          ${plate(top)}
          <div class="xo-bw">${xoBoardHtml(g, { legal: myTurn ? L : [], my: myTurn, me, anim })}</div>
          ${plate(bot)}
        </div>
        <div class="sah-side">
          <div class="sah-status">${status}</div>
          <div class="sah-btns">${btns}</div>
          ${sigs}
        </div>
      </div>`;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    renderXo.busy = false;
    $app.querySelectorAll('.xo-cell.can').forEach(b => b.onclick = () => { if (!renderXo.busy) { renderXo.busy = true; ctrl.play(b.dataset.cell); } });
    const rs = $app.querySelector('#xoRes'); if (rs) rs.onclick = () => { if (window.confirm('Predati partiju? Protivnik pobjeđuje.')) ctrl.play('resign'); };
    const sr = $app.querySelector('#xoShowRes'); if (sr) sr.onclick = () => { sahUI.hideRes = null; render(); };
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  // tipkovnica: 1–9 kao na brojčaniku (7 8 9 gore, 1 2 3 dolje)
  const XO_KEYS = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
  document.addEventListener('keydown', e => {
    const g = room && room.game;
    if (!g || g.kind !== 'xo' || modal || !ctrl || e.repeat || renderXo.busy) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const s = XO_KEYS[e.key];
    if (s != null && (g.legal || []).includes(String(s))) { renderXo.busy = true; ctrl.play(String(s)); }
  });
  function xoResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const title = res.draw ? 'Neriješeno' : res.winners[0] === me ? 'Pobijedio/la si!' : me >= 0 ? 'Izgubio/la si' : esc(g.players[res.winners[0]].name) + ' pobjeđuje';
    const tally = r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' : ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      <p style="text-align:center">${xoReason(g, nm)}</p>
      <p class="muted" style="text-align:center">${g.players.map(p => `${esc(p.name)} (${XO.COLOR_NAMES[p.color].toLowerCase()})`).join(' – ')}</p>
      <p class="muted" style="text-align:center">Pobjede u ovoj sobi: ${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px"><button class="ghost" id="sahBoard">Pogledaj ploču</button>${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  // povijest: potezi se ponovno odigraju da se vidi završna ploča
  function xoLogHtml(g) {
    const st = XO.newGame(2, { dealer: 0 });
    const nm = p => p >= 0 && g.players[p] ? esc(g.players[p].name) : '?';
    let txt = '', end = '';
    for (const x of g.moves || []) {
      if (x.c === 'resign') { end = nm(x.p) + ' predaje.'; continue; }
      st.turn = x.p; // tko je igrao prvi, piše u zapisu
      if (!st.n) { st.first = x.p; st.players.forEach((pl, i) => { pl.color = i === x.p ? 0 : 1; }); }
      if (!XO.play(st, x.p, x.c)) continue;
      txt += `<span><span class="xo-dot">${xoMark(st.players[x.p].color)}</span>${+x.c + 1}</span>`;
    }
    if (st.result && !end) end = st.result.draw ? 'Ploča je puna – neriješeno.' : nm(st.result.winners[0]) + ' slaže tri u redu.';
    return `<div class="sah-moves log nz-log">${txt || '<span class="muted">Nema poteza.</span>'}</div>${end ? `<div class="ll muted">${end}</div>` : ''}
      ${xoBoardHtml(st, { mini: true })}`;
  }
  function xoRulesHtml() {
    return `<div class="rules"><h2>${XO_NAME}</h2>
      <p>Igraju dvoje: jedan je <b>križić</b> (✕), drugi <b>kružić</b> (◯). Ploča ima 3 × 3 polja. Križić igra prvi, a u sobi i protiv botova znakovi (i tko počinje) se izmjenjuju svake partije.</p>
      <ul>
        <li>Na potezu klikneš (dodirneš) prazno polje i u njega se upiše tvoj znak. Na računalu možeš i tipkama 1–9 (raspored kao na brojčaniku: 7 8 9 je gornji red).</li>
        <li>Pobjeđuje tko prvi složi <b>tri svoja znaka u red</b>: vodoravno, okomito ili dijagonalno.</li>
        <li>Kad se svih 9 polja popuni, a nitko nije složio tri u redu, partija je <b>neriješena</b>.</li>
        <li>Teški bot igra savršeno, pa ga se ne može pobijediti, samo izvući neriješeno. Probaj!</li>
        <li>Gumb „Predaj” odmah završava partiju porazom. U online sobi izlazak iz partije također znači predaju, a tko ne odigra na vrijeme, gubi.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- Kamen, škare, papir ----------
  // oba igrača biraju istodobno; nakon otkrivanja kratka pauza pa novi krug, partiju dobiva tko prvi skupi 3 kruga
  const KS_NAME = 'Kamen, škare, papir';
  const ksPrev = { n: -1 }; // zadnji prikazani krug (za animaciju otkrivanja)
  const KS_VERB = { k: 'Kamen tupi škare', s: 'Škare režu papir', p: 'Papir zamata kamen' };
  function kspSound(g, og) {
    if (g.trickNo > og.trickNo && g.last) {
      const me = g.you, w = g.last.w;
      setTimeout(() => {
        if (w < 0) beep(330, .12, 'triangle');
        else if (me < 0 || w === me) { beep(523, .08, 'triangle'); setTimeout(() => beep(784, .12, 'triangle'), 90); }
        else { beep(300, .1, 'triangle'); setTimeout(() => beep(220, .14, 'triangle'), 90); }
      }, 750);
    } else if (g.n > og.n) beep(440, .04, 'triangle');
  }
  // jedna ruka (karta) u areni: q = upitnik (još bira), ok = odabrao (skriveno), ili odabir
  function ksHand(kind, mv, cls) {
    const inner = kind === 'q' ? '<span class="ks-q">…</span>' : kind === 'ok' ? '<span class="ks-q">✔</span>' : kind === 'wait' ? '<span class="ks-q">?</span>'
      : `<span class="ks-ic">${KSP.ICONS[mv]}</span><span class="ks-nm">${KSP.NAMES[mv]}</span>`;
    return `<div class="ks-hand ${cls || ''}">${inner}</div>`;
  }
  function kspRoundText(g, last, nm) {
    if (last.w < 0) return `Oboje ${KSP.NAMES[last.a[0]].toLowerCase()} – krug je neriješen.`;
    return `${KS_VERB[last.a[last.w]]}: ${last.w === g.you ? 'dobivaš krug!' : nm(last.w) + ' dobiva krug.'}`;
  }
  function kspReason(g, nm) {
    const res = g.result;
    if (!res) return '';
    const w = res.winners[0], l = 1 - w;
    if (res.reason === 'predaja') return `${nm(l)} ${l === g.you ? 'si predao/la' : 'predaje'} partiju.`;
    return `${nm(w)} ${w === g.you ? 'si prvi/a skupio/la' : 'prvi/a skuplja'} ${g.win} dobivena kruga (${g.score[w]}:${g.score[l]}).`;
  }
  function ksHistHtml(g, me) {
    if (!g.rounds.length) return '';
    const a = me >= 0 ? me : 0, b = 1 - a;
    return `<div class="ks-hist">${g.rounds.map(x => `<span class="${x.w < 0 ? 'd' : x.w === a ? 'w' : 'l'}">${KSP.ICONS[x.a[a]]}<i>:</i>${KSP.ICONS[x.a[b]]}</span>`).join('')}</div>`;
  }
  function renderKsp() {
    const r = room, g = r.game, me = g.you, spec = me < 0;
    const now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const bot = spec ? 0 : me, top = 1 - bot;
    if (g.phase !== 'over' && sahUI.hideRes) sahUI.hideRes = null;
    const open = g.phase !== 'play' && g.last;
    const anim = open && ksPrev.n !== g.last.n;
    ksPrev.n = g.last ? g.last.n : -1;
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const choosing = !spec && g.phase === 'play' && !g.mine;
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p] || { name: pl.name };
      const off = seat && !seat.bot && seat.connected === false;
      const turn = g.phase === 'play' && !g.picked[p];
      const dots = Array.from({ length: g.win }, (_, i) => `<i class="ks-dot${i < g.score[p] ? ' on' : ''}"></i>`).join('');
      return `<div class="sah-pl ${p === bot ? 'sah-dn' : 'sah-up'}">
        ${avWrap(seat, turn ? 'turn' : '', bubble(p))}
        <div class="sah-pi"><div class="nameplate ${turn ? 'turn' : ''}"><span class="nm">${p === me ? 'Ti' : esc(pl.name)}</span>${off ? ' <span class="off">⚠</span>' : ''}</div>
          <div class="ks-dots" title="Dobiveni krugovi">${dots}</div></div>
      </div>`;
    };
    // karta u areni za igrača p
    const hand = p => {
      const side = p === bot ? 'dn' : 'up';
      if (open) {
        const w = g.last.w, cls = side + (anim ? ' anim' : '') + (w < 0 ? ' draw' : w === p ? ' win' : ' lose');
        return ksHand('show', g.last.a[p], cls);
      }
      if (g.phase !== 'play') return ksHand('wait', null, side);
      if (p === me && g.mine) return ksHand('show', g.mine, side + ' mine');
      return ksHand(g.picked[p] ? 'ok' : 'q', null, side + (g.picked[p] ? ' ready' : ''));
    };
    let status = '';
    if (g.phase === 'play') {
      if (spec) status = g.picked.every(x => !x) ? 'Igrači biraju…' : g.picked.map((x, p) => esc(g.players[p].name) + (x ? ' je odabrao/la' : ' bira…')).join(' · ');
      else if (g.mine) status = `Odabrao/la si: <b>${KSP.NAMES[g.mine].toLowerCase()}</b>. ${g.picked[1 - me] ? 'Otkrivanje…' : esc(g.players[1 - me].name) + (g.players[1 - me].bot ? ' razmišlja…' : ' još bira…')}`;
      else status = (g.rounds.length ? `${g.rounds.length + 1}. krug: ` : '') + 'odaberi kamen, škare ili papir' + (g.picked[1 - me] ? ` · ${esc(g.players[1 - me].name)} je već odabrao/la` : '');
      if (r.turnDeadline && choosing) status += ` · ⏱ <b class="ttn" data-dl="${r.turnDeadline}">${Math.max(0, Math.ceil((r.turnDeadline - now) / 1000))}</b> s`;
    } else if (g.phase === 'collect') status = kspRoundText(g, g.last, nm);
    else if (g.phase === 'over') status = g.result.reason === 'predaja' || !g.last ? kspReason(g, nm) : kspRoundText(g, g.last, nm) + ' ' + kspReason(g, nm);
    if (sysMsg) status = esc(sysMsg.text);
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · ${r.wins[me] || 0}:${r.wins[1 - me] || 0}`;
    const picks = choosing ? `<div class="ks-picks">${KSP.MOVES.map((m, i) => `<button class="ks-pick" data-ks="${m}" aria-label="${KSP.NAMES[m]}"><span class="ks-ic">${KSP.ICONS[m]}</span><span>${KSP.NAMES[m]}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>` : '';
    const btns = spec ? '' : g.phase !== 'over' ? '<button class="ghost small" id="ksRes">🏳 Predaj</button>' : '<button class="small" id="ksShowRes">Rezultat</button>';
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😮', '🤔', '😂', '😤', '🤝'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    $app.innerHTML = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${KS_NAME}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="sah ksp">
        <div class="sah-main">
          ${plate(top)}
          <div class="ks-arena">
            ${hand(top)}
            <div class="ks-score"><b>${g.score[bot]}</b><i>:</i><b>${g.score[top]}</b><small>do ${g.win}</small></div>
            ${hand(bot)}
          </div>
          ${plate(bot)}
          ${picks}
          ${ksHistHtml(g, me)}
        </div>
        <div class="sah-side">
          <div class="sah-status">${status}</div>
          <div class="sah-btns">${btns}</div>
          ${sigs}
        </div>
      </div>`;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    renderKsp.busy = false;
    $app.querySelectorAll('[data-ks]').forEach(b => b.onclick = () => kspPick(b.dataset.ks));
    const rs = $app.querySelector('#ksRes'); if (rs) rs.onclick = () => { if (window.confirm('Predati partiju? Protivnik pobjeđuje.')) ctrl.play('resign'); };
    const sr = $app.querySelector('#ksShowRes'); if (sr) sr.onclick = () => { sahUI.hideRes = null; render(); };
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  function kspPick(m) {
    const g = room && room.game;
    if (renderKsp.busy || !g || !(g.legal || []).includes(m)) return;
    renderKsp.busy = true; ctrl.play(m);
  }
  // tipkovnica: 1/2/3 ili K/S/P
  document.addEventListener('keydown', e => {
    const g = room && room.game;
    if (!g || g.kind !== 'ksp' || modal || !ctrl || e.repeat) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    const m = /^[1-3]$/.test(k) ? KSP.MOVES[+k - 1] : KSP.MOVES.includes(k) ? k : null;
    if (m) kspPick(m);
  });
  function kspResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const nm = p => p === me ? 'Ti' : esc(g.players[p].name);
    const w = res.winners[0];
    const title = w === me ? 'Pobijedio/la si!' : me >= 0 ? 'Izgubio/la si' : esc(g.players[w].name) + ' pobjeđuje';
    const tally = r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' : ');
    const a = me >= 0 ? me : 0;
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      <p style="text-align:center">${kspReason(g, nm)}</p>
      ${ksHistHtml(g, me)}
      <p class="muted" style="text-align:center">Odigrano krugova: ${g.rounds.length} · ${esc(g.players[a].name)} ${g.score[a]} : ${g.score[1 - a]} ${esc(g.players[1 - a].name)}</p>
      <p class="muted" style="text-align:center">Pobjede u ovoj sobi: ${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px"><button class="ghost" id="sahBoard">Pogledaj krugove</button>${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  // povijest: odabiri se ponovno odigraju da se vide svi krugovi
  function kspLogHtml(g) {
    const st = KSP.newGame(2, {});
    const nm = p => p >= 0 && g.players[p] ? esc(g.players[p].name) : '?';
    let end = '';
    for (const x of g.moves || []) {
      if (x.c === 'resign') { end = nm(x.p) + ' predaje.'; break; }
      if (st.phase === 'collect') KSP.collect(st);
      KSP.play(st, x.p, x.c);
    }
    const rows = st.rounds.map((x, i) => `<div class="ll">${i + 1}. ${nm(0)} ${KSP.ICONS[x.a[0]]} : ${KSP.ICONS[x.a[1]]} ${nm(1)} – ${x.w < 0 ? 'neriješeno' : '<span class="won">' + nm(x.w) + '</span>'}</div>`).join('');
    if (st.result && !end) end = nm(st.result.winners[0]) + ' pobjeđuje ' + st.score[st.result.winners[0]] + ':' + st.score[1 - st.result.winners[0]] + '.';
    return (rows || '<div class="ll muted">Nema odigranih krugova.</div>') + (end ? `<div class="ll muted">${end}</div>` : '');
  }
  function kspRulesHtml() {
    return `<div class="rules"><h2>${KS_NAME}</h2>
      <p>Igraju dvoje. U svakom krugu oboje <b>istodobno i tajno</b> odaberete kamen ✊, škare ✌️ ili papir ✋, a onda se odabiri otkriju.</p>
      <ul>
        <li><b>Kamen</b> tupi škare, <b>škare</b> režu papir, a <b>papir</b> zamata kamen.</li>
        <li>Ako oboje odaberete isto, krug je neriješen i igra se sljedeći.</li>
        <li>Partiju dobiva tko prvi skupi <b>${KSP.WIN} dobivena kruga</b>.</li>
        <li>Protivnik ne vidi tvoj odabir dok i sam ne odabere, pa nema varanja. Na računalu možeš birati i tipkama 1–3 (ili K, S, P).</li>
        <li>Botovi na težoj razini pamte kako igraš i traže obrasce, zato se isplati biti nepredvidiv.</li>
        <li>Gumb „Predaj” odmah završava partiju porazom. U online sobi izlazak iz partije također znači predaju, a tko ne odabere na vrijeme, dobije slučajan odabir.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- Skakavac (igra skakanja po platformama, za jednog igrača) ----------
  let skokRun = null, skTop = null, skTopAt = 0, skBoard = 'm';
  const MJESECI = ['siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj', 'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'];
  const mjesec = k => MJESECI[(+String(k).slice(5, 7) || 1) - 1] || k;
  const skBest = () => Math.max(store.get('skokBest', 0) || 0, (acc.user && acc.user.skok && acc.user.skok.best) || 0);
  function skokPanelHtml() {
    const k = acc.user && acc.user.skok, best = skBest(), touch = matchMedia('(pointer: coarse)').matches;
    return `<div class="panel sk-panel">
        <h2>🦗 ${SK.NAME}</h2>
        <div class="sk-stats"><div><b>${best || '–'}</b><small>rekord</small></div><div><b>${k && k.floor || store.get('skokFloor', 0) || '–'}</b><small>najviši kat</small></div><div><b>${k ? k.n : store.get('skokN', 0)}</b><small>igara</small></div></div>
        ${touch ? seg('skCtrl', [['prst', '👆 Prstom po ekranu'], ['gumbi', '◀ ▶ Gumbi']], S.skCtrl) : ''}
        ${seg('skAuto', [[1, 'Skače sam'], [0, touch ? (S.skCtrl === 'gumbi' ? 'Skok gumbom' : 'Skok dodirom') : 'Skok tipkom']], S.skAuto ? 1 : 0)}
        <button id="playSkok" style="width:100%">Igraj</button>
        <p class="muted sk-how">${touch ? (S.skCtrl === 'gumbi' ? 'Gumbi ◀ ▶ za trčanje' + (S.skAuto ? '.' : ', SKOK za skok.') : 'Povuci prst lijevo ili desno bilo gdje po ekranu: što dalje povučeš, brže trči.' + (S.skAuto ? '' : ' Kratki dodir ili drugi prst = skok.')) : 'Strelice ← → (ili A/D) za trčanje' + (S.skAuto ? '' : ', razmak ili ↑ za skok') + ', P za pauzu.'} Zaleti se: što brže trčiš, to više skočiš. Odbij se od stabljike sa strane! Skokovi preko 2 i više katova zaredom slažu <b>kombo</b>: na kraju dobiješ katovi² bodova.</p>
        <p class="muted sk-how">⭐ zvjezdica +25 · 🍄 gljiva-opruga baci te visoko · od 40. kata neke grančice se slome, od 60. se neke pomiču.</p>
        ${window.BRK_OFFLINE ? '' : `<div class="kv-top" id="skTop">${skTopHtml()}</div>`}
      </div>`;
  }
  function skTopHtml() {
    const t = skTop;
    const b = skBoard === 'a' ? 'a' : 'm';
    // v2.49 (prijedlog #49): ▶️ = snimka igre kojom je postignut rekord
    const row = x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><span class="muted sk-fl">${x.floor}. kat</span><b>${x.pts}</b>${x.rep && x.rank <= 10 ? `<button class="sk-play" data-skrep="${b}:${x.rank}" title="Pogledaj snimku" aria-label="Pogledaj snimku">▶️</button>` : '<span class="sk-play0"></span>'}</li>`;
    let body = '<p class="muted">Učitavanje…</p>';
    if (t) {
      const top = b === 'm' ? t.mtop || [] : t.top, me = b === 'm' ? t.mme : t.me;
      body = t.champ ? `<p class="sk-champ">👑 Pobjednik mjeseca (${esc(mjesec(t.champ.k))}): <b>${esc(t.champ.name || 'skriveno')}</b>${t.champ.me ? ' (ti!)' : ''} · ${t.champ.pts} bodova</p>` : '';
      body += top.length ? `<ol class="kv-board">${top.map(row).join('')}${me && me.rank > top.length ? `<li class="gap">…</li>${row(me)}` : ''}</ol>` : `<p class="muted">${b === 'm' ? 'Ovaj mjesec još nitko nema rezultat. Budi prvi/a!' : 'Još nitko nema rezultat. Budi prvi/a!'}</p>`;
      body += `<p class="muted kv-tnote">${t.guest ? 'Imena na ljestvici vide samo prijavljeni. Prijavi se da ti se rekord pamti i da uđeš na ljestvicu.' : `${b === 'm' ? 'Mjesečna ljestvica kreće ispočetka 1. u mjesecu. ' : ''}▶️ pokreće snimku rekordne igre. Na ljestvicu ulaze samo rezultati s ispravnom snimkom. Za svakih ${SH.EARN.skokPer} katova dobiješ 1 ${SH.cur(1)} (najviše ${SH.EARN.skokMax} po igri).`}</p>`;
    }
    const tab = (k, n) => `<button class="small ${b === k ? '' : 'ghost'}" data-skb="${k}">${n}</button>`;
    return `<div class="kv-th">🏆 Ljestvica rekorda</div><div class="sk-tabs">${tab('m', '📅 ' + (t && t.month ? mjesec(t.month)[0].toUpperCase() + mjesec(t.month).slice(1) : 'Ovaj mjesec'))}${tab('a', '🏆 Svih vremena')}</div>${body}`;
  }
  function skTopPaint() { const el = document.getElementById('skTop'); if (el) el.innerHTML = skTopHtml(); }
  function skTopAsk() { if (window.BRK_OFFLINE || Date.now() - skTopAt < 15000) return; skTopAt = Date.now(); getNet().send({ type: 'skokTop' }); }
  function bindSkokPanel(needName) {
    $app.querySelector('#playSkok').onclick = () => { needName(); startSkok(); };
    const box = $app.querySelector('#skTop');
    if (box) box.onclick = e => {
      const t = e.target.closest('[data-skb]'); if (t) { skBoard = t.dataset.skb; skTopPaint(); return; }
      const p = e.target.closest('[data-skrep]');
      if (p && net) { const [b, rank] = p.dataset.skrep.split(':'); p.disabled = true; net.send({ type: 'skokRep', b, rank: +rank }); }
    };
    skTopAsk();
  }
  function startSkok() {
    if (skokRun) return;
    document.body.classList.add('sk-on');
    modal = null;
    skokRun = SK.play($app, {
      sound: S.sound, beep, best: skBest(), ctrl: S.skCtrl, auto: !!S.skAuto,
      onStart() { if (loggedIn() && net && !window.BRK_OFFLINE) net.send({ type: 'skokStart' }); },
      onEnd(res, extra) {
        store.set('skokN', (store.get('skokN', 0) || 0) + 1);
        if (res.floor > (store.get('skokFloor', 0) || 0)) store.set('skokFloor', res.floor);
        if (res.score > (store.get('skokBest', 0) || 0)) store.set('skokBest', res.score);
        const n = Math.min(SH.EARN.skokMax, Math.floor(res.floor / SH.EARN.skokPer));
        if (loggedIn() && net && !window.BRK_OFFLINE) {
          // snimka igre ide uz rezultat (server je provjeri i spremi uz rekord); preduga snimka se ne šalje
          net.send({ type: 'skokEnd', score: res.score, floor: res.floor, ms: res.ms, combo: res.combo, rep: res.rep && res.rep.d.length <= 200000 ? res.rep : undefined });
          skTopAt = 0;
          if (extra) extra.innerHTML = n ? `<p class="sk-duk">+${n} ${SH.cur(n)}</p>` : `<p class="muted">Dođi do ${SH.EARN.skokPer}. kata za prvi dukat.</p>`;
        } else if (extra && !window.BRK_OFFLINE) extra.innerHTML = '<p class="muted">Prijavi se da ti se rekord pamti na računu i ljestvici (i za dukate).</p>';
      },
      onExit() { skokRun = null; document.body.classList.remove('sk-on'); render(); },
    });
    renderSideF(); // ladica prijatelja se skriva tek kad igra već teče
  }
  // ▶️ snimka rekordne igre s ljestvice (v2.49)
  function startSkokReplay(m) {
    if (skokRun || room) return;
    if (!m.rep || m.rep.v !== SK.REPV) return toast(m.err || 'Ta snimka je iz starije verzije igre i ne može se pustiti.');
    document.body.classList.add('sk-on');
    modal = null;
    skokRun = SK.play($app, {
      sound: S.sound, beep, replay: Object.assign({ title: `${m.name} · ${m.pts} bodova` }, m.rep),
      onExit() { skokRun = null; document.body.classList.remove('sk-on'); render(); },
    });
    renderSideF();
  }

  // ---------- Zmija (grozdovi u vinogradu, za jednog igrača) ----------
  let zmijaRun = null, zmTop = null, zmTopAt = 0;
  const zmBest = () => Math.max(store.get('zmijaBest', 0) || 0, (acc.user && acc.user.zmija && acc.user.zmija.best) || 0);
  function zmijaPanelHtml() {
    const k = acc.user && acc.user.zmija, touch = matchMedia('(pointer: coarse)').matches;
    return `<div class="panel sk-panel">
        <h2>🐍 ${ZM.NAME}</h2>
        <div class="sk-stats"><div><b>${zmBest() || '–'}</b><small>rekord</small></div><div><b>${k && k.most || store.get('zmijaFood', 0) || '–'}</b><small>najviše grozdova</small></div><div><b>${k ? k.n : store.get('zmijaN', 0)}</b><small>igara</small></div></div>
        <button id="playZmija" style="width:100%">Igraj</button>
        <p class="muted sk-how">${touch ? 'Povuci prstom gore, dolje, lijevo ili desno (ili gumbi ispod livade)' : 'Strelice ili W A S D'} = smjer zmije. Svaki 🍇 grozd je 1 bod i zmija naraste. Svakih ${ZM.FIG_EVERY} grozdova izraste smokva (+${ZM.FIG_PTS}) koja brzo nestane, a svakih ${ZM.STONE_EVERY} nikne kamen. Ne udaraj u suhozid, kamenje ni u svoj rep!${touch ? '' : ' P za pauzu.'}</p>
        ${window.BRK_OFFLINE ? '' : `<div class="kv-top" id="zmTop">${zmTopHtml()}</div>`}
      </div>`;
  }
  function zmTopHtml() {
    const t = zmTop;
    const row = x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><span class="muted sk-fl">🍇 ${x.food}</span><b>${x.pts}</b></li>`;
    let body = '<p class="muted">Učitavanje…</p>';
    if (t) {
      body = t.top.length ? `<ol class="kv-board">${t.top.map(row).join('')}${t.me && t.me.rank > t.top.length ? `<li class="gap">…</li>${row(t.me)}` : ''}</ol>` : '<p class="muted">Još nitko nema rezultat. Budi prvi/a!</p>';
      body += `<p class="muted kv-tnote">${t.guest ? 'Imena na ljestvici vide samo prijavljeni. Prijavi se da ti se rekord pamti i da uđeš na ljestvicu.' : `Za svakih ${SH.EARN.zmijaPer} grozdova dobiješ 1 ${SH.cur(1)} (najviše ${SH.EARN.zmijaMax} po igri).`}</p>`;
    }
    return `<div class="kv-th">🏆 Ljestvica rekorda</div>${body}`;
  }
  function zmTopPaint() { const el = document.getElementById('zmTop'); if (el) el.innerHTML = zmTopHtml(); }
  function zmTopAsk() { if (window.BRK_OFFLINE || Date.now() - zmTopAt < 15000) return; zmTopAt = Date.now(); getNet().send({ type: 'zmijaTop' }); }
  function bindZmijaPanel(needName) {
    $app.querySelector('#playZmija').onclick = () => { needName(); startZmija(); };
    zmTopAsk();
  }
  function startZmija() {
    if (zmijaRun) return;
    document.body.classList.add('sk-on');
    modal = null;
    zmijaRun = ZM.play($app, {
      sound: S.sound, beep, best: zmBest(),
      onStart(seed) { if (loggedIn() && net && !window.BRK_OFFLINE) net.send({ type: 'zmijaStart', seed }); },
      onEnd(res, extra) {
        store.set('zmijaN', (store.get('zmijaN', 0) || 0) + 1);
        if (res.food > (store.get('zmijaFood', 0) || 0)) store.set('zmijaFood', res.food);
        if (res.score > (store.get('zmijaBest', 0) || 0)) store.set('zmijaBest', res.score);
        const n = Math.min(SH.EARN.zmijaMax, Math.floor(res.food / SH.EARN.zmijaPer));
        if (loggedIn() && net && !window.BRK_OFFLINE) {
          if (res.ms >= 1000) net.send({ type: 'zmijaEnd', log: res.log, moves: res.moves });
          zmTopAt = 0;
          if (extra) extra.innerHTML = n ? `<p class="sk-duk">+${n} ${SH.cur(n)}</p>` : `<p class="muted">Pojedi ${SH.EARN.zmijaPer} grozdova za prvi dukat.</p>`;
        } else if (extra && !window.BRK_OFFLINE) extra.innerHTML = '<p class="muted">Prijavi se da ti se rekord pamti na računu i ljestvici (i za dukate).</p>';
      },
      onExit() { zmijaRun = null; document.body.classList.remove('sk-on'); render(); },
    });
    renderSideF(); // ladica prijatelja se skriva tek kad igra već teče
  }

  // ---------- Galeb (letenje između jarbola, za jednog igrača) ----------
  let galebRun = null, gbTop = null, gbTopAt = 0;
  const gbBest = () => Math.max(store.get('galebBest', 0) || 0, (acc.user && acc.user.galeb && acc.user.galeb.best) || 0);
  function galebPanelHtml() {
    const k = acc.user && acc.user.galeb, touch = matchMedia('(pointer: coarse)').matches;
    return `<div class="panel sk-panel">
        <h2>🕊️ ${GB.NAME}</h2>
        <div class="sk-stats"><div><b>${gbBest() || '–'}</b><small>rekord</small></div><div><b>${k && k.masts || store.get('galebMasts', 0) || '–'}</b><small>najviše jarbola</small></div><div><b>${k ? k.n : store.get('galebN', 0)}</b><small>igara</small></div></div>
        <button id="playGaleb" style="width:100%">Igraj</button>
        <p class="muted sk-how">${touch ? 'Dodirni ekran' : 'Razmak, ↑ ili klik mišem'} = zamah krilima, galeb se podigne pa opet pada. Proleti kroz procjep između jarbola i tereta koji visi s dizalice. Svaki jarbol je 1 bod, a ulovljena 🐟 riba +${GB.FISH_PTS}. Ne diraj more!${touch ? '' : ' P za pauzu.'}</p>
        ${window.BRK_OFFLINE ? '' : `<div class="kv-top" id="gbTop">${gbTopHtml()}</div>`}
      </div>`;
  }
  function gbTopHtml() {
    const t = gbTop;
    const row = x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><span class="muted sk-fl">⛵ ${x.masts}</span><b>${x.pts}</b></li>`;
    let body = '<p class="muted">Učitavanje…</p>';
    if (t) {
      body = t.top.length ? `<ol class="kv-board">${t.top.map(row).join('')}${t.me && t.me.rank > t.top.length ? `<li class="gap">…</li>${row(t.me)}` : ''}</ol>` : '<p class="muted">Još nitko nema rezultat. Budi prvi/a!</p>';
      body += `<p class="muted kv-tnote">${t.guest ? 'Imena na ljestvici vide samo prijavljeni. Prijavi se da ti se rekord pamti i da uđeš na ljestvicu.' : `Za svakih ${SH.EARN.galebPer} jarbola dobiješ 1 ${SH.cur(1)} (najviše ${SH.EARN.galebMax} po igri).`}</p>`;
    }
    return `<div class="kv-th">🏆 Ljestvica rekorda</div>${body}`;
  }
  function gbTopPaint() { const el = document.getElementById('gbTop'); if (el) el.innerHTML = gbTopHtml(); }
  function gbTopAsk() { if (window.BRK_OFFLINE || Date.now() - gbTopAt < 15000) return; gbTopAt = Date.now(); getNet().send({ type: 'galebTop' }); }
  function bindGalebPanel(needName) {
    $app.querySelector('#playGaleb').onclick = () => { needName(); startGaleb(); };
    gbTopAsk();
  }
  function startGaleb() {
    if (galebRun) return;
    document.body.classList.add('sk-on');
    modal = null;
    galebRun = GB.play($app, {
      sound: S.sound, beep, best: gbBest(),
      onStart() { if (loggedIn() && net && !window.BRK_OFFLINE) net.send({ type: 'galebStart' }); },
      onEnd(res, extra) {
        store.set('galebN', (store.get('galebN', 0) || 0) + 1);
        if (res.masts > (store.get('galebMasts', 0) || 0)) store.set('galebMasts', res.masts);
        if (res.score > (store.get('galebBest', 0) || 0)) store.set('galebBest', res.score);
        const n = Math.min(SH.EARN.galebMax, Math.floor(res.masts / SH.EARN.galebPer));
        if (loggedIn() && net && !window.BRK_OFFLINE) {
          if (res.ms >= 1000) net.send({ type: 'galebEnd', score: res.score, masts: res.masts, fish: res.fish, ms: res.ms });
          gbTopAt = 0;
          if (extra) extra.innerHTML = n ? `<p class="sk-duk">+${n} ${SH.cur(n)}</p>` : `<p class="muted">Preleti ${SH.EARN.galebPer} jarbola za prvi dukat.</p>`;
        } else if (extra && !window.BRK_OFFLINE) extra.innerHTML = '<p class="muted">Prijavi se da ti se rekord pamti na računu i ljestvici (i za dukate).</p>';
      },
      onExit() { galebRun = null; document.body.classList.remove('sk-on'); render(); },
    });
    renderSideF(); // ladica prijatelja se skriva tek kad igra već teče
  }

  // ---------- Stancija (imanje; sve stanje i vrijeme su na serveru, vidi server/farma.js) ----------
  let farmaRun = null;
  function farmaPanelHtml() {
    const k = acc.user && acc.user.fm;
    return `<div class="panel sk-panel fm-panel">
        <h2>🌾 ${FM.NAME}</h2>
        <div class="sk-stats"><div><b>${k ? k.lv : 1}</b><small>razina</small></div><div><b>${k ? k.c.toLocaleString('hr-HR') : FM.START.c}</b><small>novčića</small></div><div><b>${k ? k.h || 0 : 0}</b><small>berbi</small></div></div>
        ${k && k.ready ? `<p class="kz-status">✨ Na imanju te čeka ${k.ready} ${k.ready === 1 ? 'stvar' : 'stvari'} za ubrati ili skupiti.</p>` : ''}
        ${k && k.box ? `<p class="kz-status">🎁 Susjedi su ti poslali ${k.box === 1 ? 'dar' : k.box + ' dara'}!</p>` : ''}
        <button id="playFarma" style="width:100%">${k ? 'Na imanje' : 'Započni svoju stanciju'}</button>
        <p class="muted sk-how">Usjevi rastu i kad nisi tu, pa svrati kad sazriju. Zreli urod čeka te barem 12 sati, a onda uvene. Novčići na imanju su samo za imanje, a za svaku novu razinu dobiješ ${FM.LEVEL_DUK} ${SH.cur(FM.LEVEL_DUK)}.</p>
      </div>`;
  }
  function bindFarmaPanel() {
    $app.querySelector('#playFarma').onclick = () => {
      if (!loggedIn() || !net) return toast('Prijavi se za Stanciju.');
      startFarma();
    };
  }
  function startFarma() {
    if (farmaRun || room) return;
    modal = null; lobbySub();
    renderSideF();
    farmaRun = window.FarmaUI.open(document.body, {
      send: x => net && net.send(x), toast, beep, sound: S.sound, myName: S.name,
      friends: () => acc.friends.filter(f => f.status === 'ok'),
      avatar: (who, cls) => avatar(who, cls),
      // chat unutar Stancije: grupni chat i poruke prijateljima (isti kao u izborniku)
      chat: window.BRK_OFFLINE ? null : () => setLobby(true),
      dm: window.BRK_OFFLINE ? null : id => openDm(id),
      unread: () => lobbyUnread() + acc.friends.reduce((a, f) => a + (f.status === 'ok' && f.unread || 0), 0),
      lobbyUnread: () => lobbyUnread(),
      duk: () => (acc.user && acc.user.duk) || 0,
      onExit() { farmaRun = null; lobby.open = false; dm.with = null; net && net.send({ type: 'account' }); render(); },
    });
  }

  // ---------- Križaljka (dnevna, ista za sve; rješenje zna samo server) ----------
  let krizRun = null, kzTopAt = 0, kzCat = 'day', kzWait = false;
  const kzTop = { day: null, all: null };
  function krizPanelHtml() {
    const k = (acc.user && acc.user.kriz) || {}, t = k.today;
    const status = !t ? 'Današnja križaljka te čeka. Vrijeme kreće kad je otvoriš.'
      : t.done ? `✅ Današnju si riješio/la za <b>${KZ.fmt(t.ms / 1000)}</b>${t.pen ? ` (+${t.pen} s kazne)` : ''} i dobio/la <b>${t.pts}</b> bodova.`
      : '⏱ Križaljka je započeta, vrijeme teče.';
    return `<div class="panel sk-panel kz-panel">
        <h2>✏️ Križaljka</h2>
        <div class="sk-stats"><div><b>${k.n || 0}</b><small>riješeno</small></div><div><b>${k.streak || 0}</b><small>dana zaredom</small></div><div><b>${k.best ? KZ.fmt(k.best) : '–'}</b><small>najbolje vrijeme</small></div></div>
        <p class="kz-status">${status}</p>
        <button id="playKriz" style="width:100%">${!t ? 'Riješi današnju križaljku' : t.done ? 'Pogledaj današnju križaljku' : 'Nastavi križaljku'}</button>
        <p class="muted sk-how">Svaki dan u ponoć stiže nova križaljka, ista za sve. Upiši pojmove vodoravno i okomito; kad su sva polja točna, križaljka je riješena. ✔ Provjeri označi pogrešna slova (+20 s), 💡 Otkrij slovo upiše jedno točno (+30 s).</p>
        <p class="muted sk-how">Bodovi: 1000 minus 1 bod za svake 3 sekunde (s kaznama), najmanje 100. Za svaku riješenu križaljku dobiješ i ${SH.EARN.kriz} ${SH.cur(SH.EARN.kriz)}.</p>
        ${window.BRK_OFFLINE ? '' : `<div class="kv-top" id="kzTop">${kzTopHtml()}</div>`}
      </div>`;
  }
  function kzTopHtml() {
    const t = kzTop[kzCat];
    const val = x => kzCat === 'day' ? `<span class="muted sk-fl">${x.pts} b.</span><b>${KZ.fmt(x.tot)}</b>` : `<span class="muted sk-fl">${x.n} riješ.</span><b>${x.pts}</b>`;
    const row = x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span>${val(x)}</li>`;
    let body = '<p class="muted">Učitavanje…</p>';
    if (t) body = t.top.length ? `<ol class="kv-board">${t.top.map(row).join('')}${t.me && t.me.rank > t.top.length ? `<li class="gap">…</li>${row(t.me)}` : ''}</ol>`
      : `<p class="muted">${kzCat === 'day' ? 'Danas još nitko nije riješio križaljku. Budi prvi/a!' : 'Još nitko nema bodova. Budi prvi/a!'}</p>`;
    return `<div class="kv-th">🏆 Ljestvica</div>
      <div class="seg kz-seg"><button data-kz="day" class="${kzCat === 'day' ? 'on' : ''}">Danas (vrijeme)</button><button data-kz="all" class="${kzCat === 'all' ? 'on' : ''}">Ukupno (bodovi)</button></div>${body}`;
  }
  function kzTopPaint() {
    const el = document.getElementById('kzTop'); if (!el) return;
    el.innerHTML = kzTopHtml();
    el.querySelectorAll('[data-kz]').forEach(b => b.onclick = () => { kzCat = b.dataset.kz; kzTopPaint(); kzTopAsk(true); });
  }
  function kzTopAsk(force) {
    if (window.BRK_OFFLINE || (!force && Date.now() - kzTopAt < 15000)) return;
    kzTopAt = Date.now(); getNet().send({ type: 'krizTop', cat: kzCat });
  }
  function bindKrizPanel() {
    $app.querySelector('#playKriz').onclick = () => {
      if (!loggedIn() || !net) return toast('Prijavi se za križaljku.');
      kzWait = true; net.send({ type: 'krizOpen' });
    };
    kzTopPaint(); kzTopAsk();
  }
  function krizOpen(m) {
    if (!kzWait || krizRun || room) return;
    kzWait = false; modal = null;
    renderSideF();
    krizRun = KZ.open(document.body, m, {
      send: x => net && net.send(x), toast, beep, sound: S.sound,
      onExit() { krizRun = null; kzTopAt = 0; render(); },
    });
  }

  // ---------- kviz Znalac ----------
  const KV_LET = ['A', 'B', 'C', 'D'];
  const kvLabel = o => (KVS ? KVS.label(o) : String(o)); // slika kao odgovor -> njezin naziv
  const kvSec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  const kvCat = id => id === 'mix' ? { name: 'Finale', icon: '🏆' } : KV.catOf(id);
  const kvPts = n => Math.round(+n || 0).toLocaleString('hr-HR');
  function kvSound(g, og) {
    if (g.stage === 'reveal' && og.stage !== 'reveal') {
      const a = g.players[g.you] && g.players[g.you].ans;
      if (a && a.ok) { beep(660, .09, 'sine'); setTimeout(() => beep(990, .14, 'sine'), 90); }
      else beep(220, .22, 'sawtooth');
    } else if (g.phase === 'play' && og.phase !== 'play') sfx.turn();
    else if (g.phase === 'play' && g.players.filter(p => p.done).length > og.players.filter(p => p.done).length) beep(500, .04, 'sine');
  }
  // tko je odabrao koji odgovor (nakon zatvaranja pitanja)
  function kvPickers(r, g, i) {
    return g.players.map((pl, p) => pl.ans && pl.ans.c === i ? avatar(r.seats[p] || { name: pl.name }, 'xs') : '').join('');
  }
  // zamijeni sadržaj elementa novim HTML-om, ali element koji odgovara `keep` (i njegove roditelje)
  // ostavi na mjestu: mijenja se samo ono što se stvarno promijenilo
  function patchHtml(root, html, keep) {
    const tmp = document.createElement(root.tagName);
    tmp.innerHTML = html;
    const sync = (o, n) => {
      const oc = [...o.childNodes], nc = [...n.childNodes];
      if (oc.length !== nc.length) {
        const k = o.querySelector(keep), nk = n.querySelector(keep);
        if (k && nk) nk.replaceWith(k); // druga struktura: čuvani element se samo premjesti
        o.replaceChildren(...nc);
        return;
      }
      oc.forEach((c, i) => {
        const d = nc[i];
        if (c.nodeType === 1 && d.nodeType === 1 && c.tagName === d.tagName && (c.matches(keep) || c.querySelector(keep)) && (d.matches(keep) || d.querySelector(keep))) {
          if (c.matches(keep)) return; // ostaje isti (tekst i fokus ostaju)
          for (const a of [...c.attributes]) if (!d.hasAttribute(a.name)) c.removeAttribute(a.name);
          for (const a of [...d.attributes]) if (c.getAttribute(a.name) !== a.value) c.setAttribute(a.name, a.value);
          sync(c, d);
        } else if (!c.isEqualNode(d)) c.replaceWith(d);
      });
    };
    sync(root, tmp);
  }
  function renderKviz() {
    const r = room, g = r.game, me = g.you, spec = !!r.spec, now = Date.now();
    const { bubbles, sysMsg } = gameBubbles(r, now);
    const bubble = p => bubbles[p] ? `<div class="bubble ${bubbles[p].chat ? 'chatb' : ''}">${esc(bubbles[p].text)}</div>` : '';
    const open = g.phase === 'play', rev = g.phase === 'collect' && g.stage === 'reveal', intro = g.phase === 'collect' && g.stage === 'intro';
    const mine = g.players[me] && g.players[me].ans;
    const canAns = open && g.legal && g.legal.length > 0;
    const lead = g.players.reduce((m, pl) => Math.max(m, pl.score), 0);
    const order = g.players.map((_, p) => p);
    const endless = !!g.endless, board = g.phase === 'collect' && g.stage === 'board';
    const isW = g.q && g.q.type === 'w';
    // upisani tekst i fokus ostaju kad se ekran iscrta ponovno (npr. netko drugi odgovori)
    const inEl = document.getElementById('kvIn');
    const keepIn = inEl && inEl.dataset.q === String(g.trickNo) && !inEl.disabled ? { el: inEl, v: inEl.value, f: document.activeElement === inEl, s: inEl.selectionStart } : null;
    const plate = p => {
      const pl = g.players[p], seat = r.seats[p] || { name: pl.name };
      const off = seat && !seat.bot && seat.connected === false;
      let chip = '';
      if (open) chip = pl.done ? '<span class="kv-chip done">✓</span>' : '<span class="kv-chip wait">…</span>';
      else if (rev) chip = pl.ans ? (pl.ans.ok ? `<span class="kv-chip ok">+${kvPts(pl.ans.pts)}</span>` : '<span class="kv-chip bad">✗</span>') : '<span class="kv-chip none">–</span>';
      const av = avWrap(seat, open && !pl.done ? 'turn' : '', bubble(p));
      // puno igrača: redak u poretku, poruka se vidi u retku (oblačić bi se odrezao)
      if (g.mode > 4) return `<div class="kv-row ${p === me ? 'mine' : ''} ${pl.score === lead && lead > 0 ? 'lead' : ''}">${avatar(seat, 'xs')}
        <span class="kv-nm">${p === me ? 'Ti' : esc(pl.name)}${off ? ' <span class="off">⚠</span>' : ''}${kvWins(pl)}</span>${bubbles[p] ? `<span class="kv-say">${esc(bubbles[p].text)}</span>` : ''}${chip}<span class="kv-sc">${kvPts(pl.score)}</span></div>`;
      return `<div class="kv-pl ${p === me ? 'mine' : ''} ${pl.score === lead && lead > 0 ? 'lead' : ''}">${av}
        <div class="kv-nm">${p === me ? 'Ti' : esc(pl.name)}${off ? ' <span class="off">⚠</span>' : ''}${kvWins(pl)}</div>
        <div class="kv-sc">${kvPts(pl.score)}${pl.streak >= 3 ? ` <span class="kv-fire" title="Niz točnih odgovora">🔥${pl.streak}</span>` : ''}</div>${chip}</div>`;
    };
    const cat = endless && g.cat === 'mix' ? { name: r.roomName || 'Miješano', icon: r.roomIcon || '🎲' } : kvCat(g.cat), qc = g.qcat ? KV.catOf(g.qcat) : null;
    const showQc = qc && (g.mult > 1 || (endless && g.cat === 'mix'));
    const head = `<div class="kv-head"><span class="kv-cat">${showQc ? `${qc.icon} ${esc(qc.name)}` : `${cat.icon} ${esc(cat.name)}`}</span>${g.mult > 1 ? '<span class="kv-x2">×2</span>' : ''}${isW ? '<span class="kv-w">✍️<span class="kv-wt"> na pisanje</span></span>' : ''}<span class="kv-no">${endless ? `Krug ${g.krugNo} · ` : ''}Pitanje ${Math.min(g.qi + 1, g.total)}/${g.total}</span></div>`;
    let card = '';
    const miniList = (ps, sc) => `<ol class="kv-mini">${ps.map(p => `<li class="${p === me ? 'mine' : ''}"><span>${p === me ? 'Ti' : esc(g.players[p].name)}${endless && g.players[p] ? kvWins(g.players[p]) : ''}</span><b>${kvPts(sc(p))}</b></li>`).join('')}</ol>`;
    if (endless && intro) {
      card = `<div class="kv-card kv-intro">
        <div class="kv-rn">${esc(r.roomName || cat.name)} · krug ${g.krugNo}</div>
        <div class="kv-big">${cat.icon}</div>
        <div class="kv-rt">Novi krug</div>
        <p class="muted">${g.total} pitanja${g.cat === 'mix' ? ' iz svih kategorija' : ''}, od toga tri na pisanje${KV.hasImgs && KV.hasImgs(g.cat) ? ' i tri sa slikama' : ''}. Bodovi kreću od nule, a brži točan odgovor nosi više. 🏆 uz ime je broj osvojenih krugova dok si u sobi.</p>
      </div>`;
    } else if (board) {
      const res = g.result || { place: [], scores: [], winners: [] };
      const top = res.place.slice(0, 10);
      const w = res.winners;
      card = `<div class="kv-card kv-intro">
        <div class="kv-rn">Kraj ${res.krug || g.krugNo}. kruga</div>
        <div class="kv-big">🏆</div>
        <div class="kv-rt">${!w.length ? 'Nitko nije bodovao' : w.length > 1 ? 'Neriješeno!' : w[0] === me ? 'Pobijedio/la si!' : esc(g.players[w[0]] ? g.players[w[0]].name : '') + ' pobjeđuje'}</div>
        ${miniList(top, p => res.scores[p] ? res.scores[p].points : 0)}
        <p class="muted">${r.seats[me] && r.seats[me].kvPts != null ? `Na računu imaš ukupno <b>${kvPts(r.seats[me].kvPts)}</b> bodova. ` : 'Prijavi se i bodovi će ti se skupljati na računu. '}Novi krug počinje za nekoliko sekundi…</p>
      </div>`;
    } else if (intro) {
      const fin = g.round === g.rounds.length - 1;
      const st = order.slice().sort((a, b) => g.players[b].score - g.players[a].score);
      card = `<div class="kv-card kv-intro">
        <div class="kv-rn">Runda ${g.round + 1} od ${g.rounds.length}</div>
        <div class="kv-big">${cat.icon}</div>
        <div class="kv-rt">${fin ? 'Finale' : esc(cat.name)}</div>
        <p class="muted">${fin ? 'Pitanja iz svih ostalih kategorija, <b>dvostruki bodovi</b>!' : `${g.perRound} pitanja iz kategorije ${esc(cat.name)}.`}</p>
        ${g.round > 0 ? miniList(st, p => g.players[p].score) : '<p class="muted">Brži točan odgovor nosi više bodova (500–1000).</p>'}
      </div>`;
    } else if (g.q) {
      const total = g.qTime, left = open && r.qDeadline ? Math.max(0, r.qDeadline - now) : 0;
      const timer = open ? `<div class="kv-timer"><div class="kv-bar"><i style="--d:${total}ms;--e:-${total - left}ms"></i></div><b class="kv-sec" data-dl="${r.qDeadline}" data-low="5">${Math.ceil(left / 1000)}</b></div>`
        : '<div class="kv-timer"><div class="kv-bar done"><i></i></div><b class="kv-sec">0</b></div>';
      const opts = isW ? '' : g.q.opts.map((o, i) => {
        let cls = '';
        if (rev) cls = i === g.q.ans ? 'right' : mine && mine.c === i ? 'wrong' : 'dim';
        else if (mine && mine.c === i) cls = 'picked';
        return `<button class="kv-opt ${cls}" data-ans="${i}" ${canAns ? '' : 'tabindex="-1"'}><span class="kv-let">${KV_LET[i]}</span>${KVS && KVS.isImg(o) ? `<span class="kv-pic" role="img" aria-label="${rev ? esc(KVS.label(o)) : 'Slika ' + KV_LET[i]}">${KVS.svg(o.slice(1))}</span>${rev ? `<span class="kv-ot kv-pn">${esc(KVS.label(o))}</span>` : ''}` : `<span class="kv-ot">${esc(o)}</span>`}${rev ? `<span class="kv-who">${kvPickers(r, g, i)}</span>` : ''}</button>`;
      }).join('');
      // pitanje na pisanje: polje za upis, a nakon pitanja točan odgovor i što je tko napisao
      let wHtml = '';
      if (isW && open) wHtml = mine ? `<div class="kv-typed">Tvoj odgovor: <b>${esc(mine.c)}</b></div>`
        : `<form class="kv-form" id="kvForm" autocomplete="off"><input id="kvIn" data-q="${g.trickNo}" maxlength="${KV.MAX_ANS}" placeholder="Upiši odgovor…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send"><button type="submit">Pošalji</button></form>`;
      else if (isW && rev) wHtml = `<div class="kv-answer">Točan odgovor: <b>${esc(g.q.answer)}</b></div>
        <ul class="kv-typedlist">${order.filter(p => g.players[p].ans).map(p => { const a = g.players[p].ans; return `<li class="${a.ok ? 'ok' : 'bad'}">${a.ok ? '✓' : '✗'} <b>${p === me ? 'Ti' : esc(g.players[p].name)}:</b> ${esc(a.c)}</li>`; }).join('') || '<li class="muted">Nitko nije odgovorio.</li>'}</ul>`;
      let status = '';
      if (open) status = spec ? 'Igrači odgovaraju…' : mine ? 'Odgovor je zaključan, čeka se ostale…' : isW ? 'Upiši odgovor (malo slovo ili tipfeler ne smeta)' : 'Odaberi odgovor!';
      else if (rev) {
        status = me < 0 ? '' : !mine ? '⏱ Nisi stigao/la odgovoriti.' : mine.ok ? `✅ Točno! +${kvPts(mine.pts)} (${kvSec(mine.t)})` : '❌ Netočno.';
        const f = g.last && g.last.fast;
        if (f != null && f >= 0 && g.players[f].ans) status += ` · ⚡ Najbrži: ${f === me ? 'ti' : esc(g.players[f].name)} (${kvSec(g.players[f].ans.t)})`;
      }
      card = `<div class="kv-card ${rev ? 'rev' : ''}">${head}${timer}
        ${g.q.song ? `<div class="kv-song">🎵 ${esc(g.q.song.a)} – „${esc(g.q.song.s)}”${g.q.song.y ? ` (${esc(g.q.song.y)}.)` : ''}</div>` : ''}
        <div class="kv-q">${esc(g.q.text)}</div>
        ${isW ? wHtml : `<div class="kv-opts ${canAns ? 'can' : ''} ${KVS && g.q.opts.some(KVS.isImg) ? 'pics' : ''}">${opts}</div>`}
        <div class="kv-status">${sysMsg ? esc(sysMsg.text) : status}</div>
      </div>`;
    }
    let tally = '';
    if (!spec && r.wins && r.wins.some(x => x)) tally = ` · pobjede ${r.wins[me] || 0}`;
    // skupljeni bodovi na računu (stalne sobe; gost nema)
    const myTot = r.kvRoom && r.seats[me] && r.seats[me].kvPts != null ? r.seats[me].kvPts : null;
    const sigs = spec || g.phase === 'over' ? '' : `<div class="signals">${['👍', '😂', '😮', '🤓', '😤', '🙈'].map(t => `<button class="ghost" data-sig="${t}">${t}</button>`).join('')}</div>`;
    const html = `
      <div class="topbar">
        <button class="ghost small" id="leave">←</button>
        <div class="mid">${r.kvRoom ? `${esc(r.roomIcon || '')} ${esc(r.roomName || 'Kviz')} · 👥 ${g.mode}${myTot != null ? ` · <span class="kv-tot" title="Tvoji skupljeni bodovi na računu">⭐ ${kvPts(myTot)}</span>` : ''}` : `Kviz · ${modeName('kviz', g.mode, true)}${r.code ? ' · ' + esc(r.code) : ' · ' + LEVEL_NAMES[r.level]}${tally}`}${watchTag(r)}</div>
        ${chatBtn()}
        <button class="ghost small" id="menuBtn">⚙</button>
      </div>
      ${specBar(r)}
      <div class="kv">
        ${card}
        <div class="kv-pls n${Math.min(g.mode, 5)}">${(g.mode > 4 ? order.slice().sort((a, b) => g.players[b].score - g.players[a].score) : order).map(plate).join('')}</div>
        ${sigs}
      </div>`;
    // polje za upis ostaje isti element dok traje pitanje: kad bi se zamijenio (npr. netko drugi
    // odgovori ili pošalje emoji), mobitel bi zatvorio tipkovnicu i ne bi se moglo pisati
    if (keepIn) patchHtml($app, html, '#kvForm'); else $app.innerHTML = html;
    $app.querySelector('#leave').onclick = () => { if (spec || g.phase === 'over' || r.kvRoom || confirmLeave()) leave(); };
    bindSpecBar();
    $app.querySelector('#menuBtn').onclick = () => { modal = 'settings'; render(); };
    bindChatBtn();
    if (canAns) $app.querySelectorAll('[data-ans]').forEach(b => b.onclick = () => kvAnswer(+b.dataset.ans));
    const kf = $app.querySelector('#kvForm');
    if (kf) {
      const ki = kf.querySelector('#kvIn');
      kf.onsubmit = e => { e.preventDefault(); kvAnswerText(ki.value); };
      if (keepIn && ki !== keepIn.el) { ki.value = keepIn.v; if (keepIn.f) { ki.focus(); try { ki.setSelectionRange(keepIn.s, keepIn.s); } catch { } } }
      else if (canAns && !modal && !chat.open && window.matchMedia('(hover: hover)').matches) ki.focus(); // na računalu odmah piši
    }
    $app.querySelectorAll('[data-sig]').forEach(b => b.onclick = () => {
      const k = Date.now(); if (k - (renderGame.lastSig || 0) < 1500) return; renderGame.lastSig = k;
      ctrl.signal(b.dataset.sig, false);
    });
    clearTimeout(renderGame.bt);
    if (Object.keys(bubbles).length || sysMsg) renderGame.bt = setTimeout(() => render(), 4100);
  }
  // jedan odgovor po pitanju (i kad se klikne dvaput prije nego stigne odgovor servera)
  let kvSent = '';
  function kvAnswer(i) {
    const g = room && room.game;
    if (!g || g.kind !== 'kviz' || !g.legal || !g.legal.includes('a:' + i) || !ctrl) return;
    const key = (room.code || 'local') + ':' + g.trickNo;
    if (kvSent === key) return;
    kvSent = key;
    // odmah označi odabrani odgovor (online potvrda stiže za tren)
    const b = $app.querySelector(`[data-ans="${i}"]`); if (b) b.classList.add('picked');
    $app.querySelectorAll('.kv-opts').forEach(el => el.classList.remove('can'));
    sfx.play();
    ctrl.play('a:' + i);
  }
  function kvAnswerText(t) {
    const g = room && room.game;
    t = String(t || '').trim();
    if (!g || g.kind !== 'kviz' || !g.legal || !g.legal.includes('t') || !ctrl || !t) return;
    const key = (room.code || 'local') + ':' + g.trickNo;
    if (kvSent === key) return;
    kvSent = key;
    const f = $app.querySelector('#kvForm'); if (f) f.querySelectorAll('input,button').forEach(x => { x.disabled = true; });
    sfx.play();
    ctrl.play('t:' + t.slice(0, KV.MAX_ANS));
  }
  // popis stalnih kviz soba (početni ekran)
  let kvRooms = null, kvSubbed = false;
  function kvListSub() { if (!kvSubbed) { kvSubbed = true; getNet().send({ type: 'kvList' }); } }
  function kvListHtml() {
    if (!kvRooms) return '<p class="muted">Učitavanje soba…</p>';
    return kvRooms.map(k => `<button class="kv-room ${k.id === 'mix' ? 'mix' : ''}" data-kvroom="${esc(k.code)}"><span class="kv-ri">${esc(k.icon)}</span><span class="kv-rn2">${esc(k.name)}</span>${k.n ? `<span class="kv-rc on" title="Igrača u sobi">👥 ${k.n}</span>` : ''}</button>`).join('');
  }
  function kvListPaint() {
    const el = document.getElementById('kvList');
    if (!el) return;
    el.innerHTML = kvListHtml();
    el.querySelectorAll('[data-kvroom]').forEach(b => b.onclick = () => {
      if (!S.name) { S.name = 'Igrač' + Math.floor(Math.random() * 900 + 100); save(); }
      ctrl = getNet(); ctrl.send(profileMsg()); ctrl.send({ type: 'join', code: b.dataset.kvroom });
    });
  }
  // ljestvica skupljenih kviz bodova (svi kvizovi online, ukupno ili po kategoriji)
  let kvTop = null, kvTopCat = '', kvTopAt = 0;
  function kvTopAsk(force) {
    if (!force && kvTop && (kvTop.cat || '') === kvTopCat && Date.now() - kvTopAt < 20000) return;
    kvTopAt = Date.now();
    getNet().send({ type: 'kvTop', cat: kvTopCat || null });
  }
  function kvTopHtml() {
    const cats = [['', 'Ukupno'], ['day', 'Danas']].concat(KV.CATS.map(c => [c.id, c.icon]));
    const tip = id => id === 'day' ? 'Današnji bodovi (prvi u ponoć dobiva dukate)' : id ? KV.catOf(id).name : 'Svi kvizovi';
    const tabs = `<div class="kv-tabs">${cats.map(([id, t]) => `<button class="${id === kvTopCat ? 'on' : ''}${!id || id === 'day' ? ' txt' : ''}" data-kvtop="${id}" title="${esc(tip(id))}">${t}</button>`).join('')}</div>`;
    const day = kvTopCat === 'day';
    const t = kvTop && (kvTop.cat || '') === kvTopCat ? kvTop : null;
    const row = x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><b>${kvPts(x.pts)}</b></li>`;
    let body = '<p class="muted">Učitavanje…</p>';
    if (t) {
      body = t.top.length ? `<ol class="kv-board">${t.top.map(row).join('')}${t.me && t.me.rank > t.top.length ? `<li class="gap">…</li>${row(t.me)}` : ''}</ol>` : `<p class="muted">${day ? 'Danas još nitko nema bodova. Budi prvi/a!' : 'Još nitko nema bodova. Budi prvi/a!'}</p>`;
      if (day) {
        const pr = t.prize || SH.EARN.kvizDay, l = t.last;
        body = `<p class="kv-prize">🎁 Tko je u ponoć prvi na današnjoj ljestvici, dobiva <b>${pr} ${SH.cur(pr)}</b>.</p>` + body;
        if (l) body += `<p class="muted kv-tnote">Zadnji dobitnik (${esc(l.d.split('-').reverse().join('.'))}.): <b>${l.me ? 'ti' : l.name ? esc(l.name) : 'prijavi se da vidiš tko'}</b> · ${kvPts(l.pts)} bodova</p>`;
      }
      const mine = !acc.user || !acc.user.kviz ? 0 : day ? (t.me ? t.me.pts : 0) : kvTopCat ? ((acc.user.kviz.cats || {})[kvTopCat] || {}).pts : acc.user.kviz.pts;
      body += `<p class="muted kv-tnote">${t.guest ? 'Imena na ljestvici vide samo prijavljeni. Prijavi se da vidiš tko je gdje i da ti se bodovi iz kvizova skupljaju na računu.' : acc.user && acc.user.kviz ? `Tvoji bodovi${day ? ' danas' : ''}: <b>${kvPts(mine)}</b> · ulazi i izlazi iz soba, bodovi ostaju.` : ''}</p>`;
    }
    return `<div class="kv-th">🏆 Ljestvica bodova${day ? ' · Danas' : kvTopCat ? ' · ' + esc(KV.catOf(kvTopCat).name) : ''}</div>${tabs}${body}`;
  }
  function kvTopPaint() {
    const el = document.getElementById('kvTop');
    if (!el) return;
    el.innerHTML = kvTopHtml();
    el.querySelectorAll('[data-kvtop]').forEach(b => b.onclick = () => { kvTopCat = b.dataset.kvtop; kvTopPaint(); kvTopAsk(true); });
  }
  // tipkovnica: 1–4 ili A–D
  document.addEventListener('keydown', e => {
    const g = room && room.game;
    if (!g || g.kind !== 'kviz' || modal || !ctrl || e.repeat) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    const i = /^[1-4]$/.test(k) ? +k - 1 : 'abcd'.indexOf(k);
    if (i >= 0 && k.length === 1) { e.preventDefault(); kvAnswer(i); }
  });
  // broj osvojenih krugova u stalnoj sobi (vrijedi dok igrač ne izađe iz sobe)
  const kvWins = pl => pl && pl.wins ? ` <span class="kv-wins" title="Osvojeni krugovi u ovoj sobi">🏆${pl.wins}</span>` : '';
  function kvizResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const myPlace = res.place.indexOf(me) + 1;
    const title = me < 0 ? (res.draw ? 'Neriješeno!' : esc(g.players[res.winners[0]].name) + ' pobjeđuje') : res.draw && res.winners.includes(me) ? 'Neriješeno!' : myPlace === 1 ? 'Pobijedio/la si!' : placeText(myPlace);
    const rows = res.place.map((p, k) => {
      const s = res.scores[p], seat = r.seats[p] || { name: g.players[p].name };
      return `<tr class="${res.winners.includes(p) ? 'win' : ''}"><td><span class="kv-rk">${k + 1}.</span> ${avatar(seat, 'xs')} ${esc(g.players[p].name)}${p === me ? ' (ti)' : ''}
        <div class="muted ak">točno ${s.correct}/${res.total}${s.correct ? ` · prosjek ${kvSec(s.time / s.correct)}` : ''}${s.best >= 3 ? ` · niz ${s.best}` : ''}</div></td><td>${kvPts(s.points)}</td></tr>`;
    }).join('');
    const tally = 'Pobjede: ' + r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' · ');
    const canRestart = r.local || r.host;
    const w = res.winners[0];
    return `<div class="result-big">${title}</div>
      <p class="muted" style="text-align:center">${res.draw ? 'Isti broj bodova, točnih odgovora i vremena!' : (w === me ? 'Imaš' : esc(g.players[w].name) + ' ima') + ` najviše bodova nakon ${res.total} pitanja.`}</p>
      <table class="scores kv-res"><tr class="th"><td></td><td>Bodovi</td></tr>${rows}</table>
      <p class="muted" style="text-align:center">${tally}</p>
      ${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px">${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  function kvizRulesHtml() {
    return `<div class="rules"><h2>${KV_NAME}</h2>
      <p>Kviz općeg znanja, svatko za sebe. Svi dobiju isto pitanje u isto vrijeme i biraju jedan od četiri odgovora (ili ga upišu).</p>
      <ul>
        <li>Partija ima <b>${KV.ROUNDS} runde po ${KV.PER_ROUND} pitanja</b>. Prve dvije runde imaju svaka svoju kategoriju (${KV.CATS.map(c => c.name.toLowerCase()).join(', ')}).</li>
        <li>Zadnja runda je <b>finale</b>: pitanja iz ostalih kategorija i <b>dvostruki bodovi</b>.</li>
        <li>Na svako pitanje imaš <b>${KV.QTIME / 1000} sekundi</b>. Odgovor se ne može promijeniti.</li>
        <li>U svakoj rundi jedno je pitanje <b>na pisanje</b> (${KV.WTIME / 1000} s): odgovor upišeš sam/a. Velika i mala slova, kvačice (č, ć, š, ž, đ) i sitni tipfeleri ne smetaju, ali brojevi i godine moraju biti točni.</li>
        <li>U partiji su i <b>tri pitanja sa slikama</b> (zastave, lopte, note, instrumenti, građevine, simboli…): odabereš točnu sliku.</li>
        <li>Točan odgovor nosi <b>500 do 1000 bodova</b>: što brže odgovoriš, to više. Krivi odgovor ili bez odgovora: 0.</li>
        <li>Tko je što odgovorio i tko je pogodio vidi se tek kad svi odgovore ili istekne vrijeme.</li>
        <li>Pobjeđuje tko ima najviše bodova. Ako je izjednačeno, odlučuje broj točnih odgovora, pa brzina.</li>
        <li>Na računalu možeš odgovarati i tipkama 1–4 ili A–D.</li>
        <li><b>Kviz sobe</b> (Online na početnom ekranu): stalne sobe <b>Miješano</b> i po jedna za svaku kategoriju. Uđeš kad hoćeš i izađeš kad hoćeš, pitanja se stalno vrte u krugovima po ${KV.KRUG} (devet s ponuđenim odgovorima, tri na pisanje i tri sa slikama gdje ih ima), a nakon svakog kruga je poredak i novi krug od nule.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  function pokerHandHtml() {
    const r = room, g = r.game, me = g.you, hr = g.handResult;
    if (!hr) return '';
    const order = g.players.map((_, i) => (Math.max(0, me) + i) % g.mode).filter(p => hr.delta[p] !== 0 || hr.hands[p] || !g.players[p].out || hr.busted.includes(p));
    const rows = order.map(p => {
      const pl = g.players[p], h = hr.hands[p], cards = g.shown && g.shown[p];
      const d = hr.delta[p];
      return `<tr class="${hr.won[p] ? 'win' : ''}"><td>${esc(pl.name)}${p === me ? ' (ti)' : ''}
          <div class="muted ak">${h ? esc(h.name) : pl.folded && !pl.out ? 'odustao/la' : hr.busted.includes(p) ? 'ispao/la' : ''}</div></td>
        <td class="hc2">${cards ? cards.map(c => `<div class="card xs ${h && h.best.includes(c) ? 'best' : ''}">${Art.face(c)}</div>`).join('') : ''}</td>
        <td class="${d > 0 ? 'plus' : d < 0 ? 'minus' : ''}">${d > 0 ? '+' + d : d < 0 ? '−' + -d : '0'}</td><td class="tot">${pl.chips}</td></tr>`;
    }).join('');
    const potsTxt = hr.pots.map((x, i) => `${hr.pots.length > 1 ? (i ? 'Sporedni lonac' : 'Glavni lonac') : 'Lonac'} ${x.amount}: <b>${x.winners.map(w => esc(g.players[w].name)).join(' i ')}</b>${x.hand ? ' – ' + esc(x.hand) : ''}`).join('<br>');
    if (me < 0) return pokerHandSpec(hr, rows, potsTxt);
    const out = g.players[me].out;
    const myReady = !r.local && (r.ready || []).includes(me);
    const humans = r.local ? 1 : r.seats.filter((s, i) => s && !s.bot && s.connected && !g.players[i].out).length;
    const bustNote = hr.busted.length ? `<p class="forfeit">${hr.busted.map(p => p === me ? 'Ostao/la si bez žetona' : esc(g.players[p].name) + ' ispada').join(' · ')}.</p>` : '';
    const btn = out
      ? (r.local ? '<button id="nextHand" style="width:100%">Odigraj do kraja (botovi)</button>' : '<p class="muted" style="text-align:center">Gledaš do kraja, sljedeća ruka počinje za nekoliko sekundi.</p>')
      : !myReady ? '<button id="nextHand" style="width:100%">Sljedeća ruka</button>' : `<p class="muted" style="text-align:center">Čeka se ostale (${(r.ready || []).length}/${humans})… Sljedeća ruka počinje za nekoliko sekundi.</p>`;
    return `<h2>Kraj ${hr.handNo}. ruke</h2>
      <div class="pboard-sm">${hr.board.map(c => `<div class="card xs">${Art.face(c)}</div>`).join('')}</div>
      <p style="text-align:center;margin:8px 0">${potsTxt}</p>
      ${bustNote}
      <table class="scores hand-table ptable"><tr class="th"><td></td><td>Karte</td><td>+/−</td><td>Žetoni</td></tr>${rows}</table>
      ${btn}`;
  }
  function pokerHandSpec(hr, rows, potsTxt) {
    return `<h2>Kraj ${hr.handNo}. ruke</h2>
      <div class="pboard-sm">${hr.board.map(c => `<div class="card xs">${Art.face(c)}</div>`).join('')}</div>
      <p style="text-align:center;margin:8px 0">${potsTxt}</p>
      <table class="scores hand-table ptable"><tr class="th"><td></td><td>Karte</td><td>+/−</td><td>Žetoni</td></tr>${rows}</table>
      <p class="muted" style="text-align:center">👁 Gledaš · sljedeća ruka počinje za nekoliko sekundi.</p>`;
  }
  function pokerResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const myPlace = res.place.indexOf(me) + 1;
    const title = me < 0 ? esc(g.players[res.winners[0]].name) + ' pobjeđuje' : myPlace === 1 ? 'Pobijedio/la si!' : placeText(myPlace);
    const rows = res.place.map((p, k) => `<tr class="${k === 0 ? 'win' : ''}"><td>${k + 1}. ${esc(g.players[p].name)}${p === me ? ' (ti)' : ''}</td><td>${g.players[p].chips}</td></tr>`).join('');
    const tally = 'Pobjede: ' + r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + (r.wins[i] || 0)).join(' · ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      ${res.forfeit != null ? forfeitNote(g, res) : `<p class="muted" style="text-align:center">${esc(g.players[res.winners[0]].name)} je pokupio/la sve žetone (${res.hands.length} ruku).</p>`}
      <table class="scores">${rows}</table>
      ${me < 0 ? '' : pokerWalletNote(g)}
      ${r.tour ? '' : `<p class="muted" style="text-align:center">${tally}</p>`}
      ${tourTable(r)}${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px">${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }
  // poker: stanje žetona na računu nakon partije (prijavljeni) ili poziv na prijavu (gost)
  function pokerWalletNote(g) {
    if (window.BRK_OFFLINE) return '';
    if (!loggedIn()) return '<p class="muted" style="text-align:center">Igraš kao gost, pa se žetoni ne pamte. Prijavi se i tvoji žetoni ostaju na računu.</p>';
    const u = acc.user, cl = u.chipsLast;
    const fresh = cl && Date.now() - cl.t < 120000;
    const d = fresh ? cl.d : null;
    return `<div class="wallet-box"><div>Žetoni na računu</div><b>${walletHtml(u.chips)}</b>${d != null ? `<span class="${d > 0 ? 'plus' : d < 0 ? 'minus' : ''}">${d > 0 ? '+' + fmtChips(d) : d < 0 ? '−' + fmtChips(-d) : '±0'}</span>` : ''}</div>
      ${fresh && cl.refill ? `<p class="muted" style="text-align:center">Ostao/la si skoro bez žetona, pa ti je račun dopunjen na ${fmtChips(u.chips)}.</p>` : ''}`;
  }
  function pokerRulesHtml() {
    return `<div class="rules"><h2>Pravila pokera</h2>
      <p>Igra se <b>Texas Hold'em</b> s običnim špilom od <b>52 karte</b>: pik ♠, herc ♥, karo ♦ i tref ♣. Redoslijed od najslabije: <b>2, 3, 4, 5, 6, 7, 8, 9, 10, J (dečko), Q (dama), K (kralj), A (as)</b>. As može biti i najniži (skala A-2-3-4-5).</p>
      <ul>
        <li>Svatko dobije <b>2 karte</b>. Na stol se otvaraju 3 karte (flop), pa jedna (turn) i još jedna (river). Najbolja ruka od 5 karata (od svojih 2 i 5 na stolu) nosi lonac.</li>
        <li>Svi počinju s <b>${P.START_CHIPS} žetona</b>. Dvojica lijevo od djelitelja (D) ulažu mali i veliki blind, koji <b>rastu svakih ${P.BLIND_EVERY} ruku</b>.</li>
        <li>Na potezu možeš <b>odustati</b>, <b>provjeriti</b> (kad nema uloga), <b>pratiti</b> ili <b>povisiti</b> (bez limita, do all-ina). Tko ostane bez žetona, ispada. Pobjeđuje zadnji sa žetonima.</li>
        <li><b>Jačina ruku</b> (od najslabije): visoka karta, par, dva para, tris, skala (5 zaredom), boja (5 iste boje), ful (tris + par), poker (četiri iste), skala u boji. Najjača je kraljevska skala u boji (10-J-Q-K-A iste boje).</li>
        <li><b>Žetoni na računu:</b> prijavljenim igračima partija košta ulog od ${P.START_CHIPS} žetona, a na kraju im se na račun vrati ono s čim završe. Gosti igraju bez računa.</li>
        <li>U online igri, tko ne odigra na vrijeme provjeri (ako može) ili odustane od te ruke.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- turnir ----------
  const ordinal = k => k + '.';
  function tourTable(r, lobby) {
    const t = r.tour;
    if (!t) return '';
    const me = r.you;
    const head = t.stages.map((k, i) => `<td title="${TR.NAMES[k]}">${i < t.results.length ? TOUR_ABBR[k] : `<span class="muted">${TOUR_ABBR[k]}</span>`}</td>`).join('');
    const rows = TR.standings(t).map(x => {
      const s = r.seats[x.p];
      const cells = t.stages.map((_, i) => { const res = t.results[i]; return `<td>${res ? TR.fmt(res.pts[x.p]) : '–'}</td>`; }).join('');
      return `<tr class="${t.done && x.place === 1 ? 'win' : ''}"><td>${ordinal(x.place)} ${esc(s ? s.name : '')}${x.p === me ? ' (ti)' : ''}</td>${cells}<td class="tot">${TR.fmt(x.points)}</td></tr>`;
    }).join('');
    const title = t.done ? 'Konačni poredak turnira' : `Turnir nakon ${t.results.length}. igre`;
    return `<div class="tour ${lobby ? 'lobby' : ''}"><div class="tour-h">${title}</div>
      <table class="scores small ttable"><tr class="th"><td></td>${head}<td>Ukupno</td></tr>${rows}</table></div>`;
  }
  // ime igrača na mjestu i; ako je igrač izašao nakon partije (mjesto prazno), uzme se ime iz partije
  function seatNm(r, i) {
    const s = r.seats[i], gp = r.game && r.game.players && r.game.players[i];
    return s ? s.name : gp ? gp.name : '–';
  }
  function againHtml(r, canRestart) {
    const t = r.tour;
    let label = 'Nova partija', wait = 'Čeka se domaćin za novu partiju…', banner = '';
    if (t) {
      if (t.done) {
        const st = TR.standings(t), mine = st.find(x => x.p === r.you);
        const winners = st.filter(x => x.place === 1).map(x => esc(seatNm(r, x.p)));
        banner = `<div class="tour-win">🏆 ${mine && mine.place === 1 ? (winners.length > 1 ? 'Dijeliš pobjedu u turniru!' : 'Pobijedio/la si turnir!') : 'Turnir je osvojio/la ' + winners.join(' i ') + (mine ? ` · ti si ${mine.place}. mjesto` : '')}</div>`;
        label = 'Novi turnir'; wait = 'Čeka se domaćin za novi turnir…';
      } else {
        label = 'Sljedeća igra: ' + TR.NAMES[TR.stage(t)];
        wait = 'Čeka se domaćin za sljedeću igru (' + TR.NAMES[TR.stage(t)] + ')…';
      }
    }
    const gone = !r.local && r.seats.some(x => !x) ? '<p class="muted" style="text-align:center">Netko je izašao iz sobe, pa će prazno mjesto u novoj partiji preuzeti bot.</p>' : '';
    return banner + (canRestart ? `${gone}<button id="again" style="width:100%">${label}</button>` : `<p class="muted" style="text-align:center">${wait}</p>`);
  }

  function confirmLeave() {
    if (window.BRK_OFFLINE) return true;
    if (room.game && duo(room.game.kind) && !room.local) return window.confirm('Napustiti partiju? Time je predaješ i protivnik pobjeđuje.');
    return window.confirm(room.local ? 'Prekinuti partiju?' : 'Napustiti igru? Bot će igrati umjesto tebe.');
  }

  // ---------- račun: red u izborniku i prozori ----------
  // izbornik: kratka statistika ispod imena (umjesto nekadašnje "dužine pišulinca")
  function profStatsHtml() {
    if (!loggedIn()) return `<button class="prof-stats guest" id="profStats"><span>📊 Prijavi se i skupljaj statistiku: pobjede, partije i sate igranja</span></button>`;
    const x = statSum(acc.user.stats);
    return `<button class="prof-stats" id="profStats" title="Otvori statistiku">
      <span><b>🏆 ${x.w}</b><small>pobjeda</small></span>
      <span><b>🃏 ${x.p}</b><small>partija</small></span>
      <span><b>⏱ ${fmtHours(x.t)}</b><small>odigrano</small></span>
    </button>`;
  }
  function accountRow() {
    if (!loggedIn()) return `<div class="acc-row guest"><span class="muted">Igraš kao gost</span><span class="row-btns"><button class="ghost small" id="shopBtn" title="Trgovina">🛒</button><button class="small" id="accBtn">Prijava / registracija</button></span></div>`;
    return `<div class="acc-row">
      <button class="ghost small" id="accBtn" title="Račun">👤 ${esc(acc.user.uname)}</button>
      <button class="ghost small" id="statsBtn">📊 Statistika</button>
      <button class="ghost small" id="walletBtn" title="Žetoni na računu (poker)">${walletHtml(acc.user.chips)}</button>
      <button class="ghost small" id="shopBtn" title="Trgovina (dukati)">🛒 ${dukHtml(acc.user.duk)}</button>
    </div>`;
  }
  // početni zaslon: gore lijevo gumb s igračem (otvara podatke o igraču), gore desno prijatelji
  function homeTopHtml() {
    const fc = loggedIn() ? friendCounts() : null;
    const x = loggedIn() ? statSum(acc.user.stats) : null;
    const sub = x ? `🏆 ${x.w} · ${dukHtml(acc.user.duk)}` : 'Igraš kao gost';
    return `<div class="home-top">
      <button class="prof-chip" id="profChip" aria-expanded="${profOpen}" aria-controls="profPop" title="Moj profil">${avatar({ av: myAv(), name: S.name, cos: myCos() }, 'md')}<span class="pc-n"><b>${esc(S.name || 'Igrač')}</b><small>${sub}</small></span><span class="pc-arr" aria-hidden="true">▾</span></button>
      ${fc ? `<button class="ghost friends-top" id="homeFriends" aria-label="Prijatelji">👥<span class="ft-l"> Prijatelji</span>${fc.on ? `<span class="on-n" title="Online">${fc.on}</span>` : ''}${fc.req + fc.msg ? `<span class="badge">${fc.req + fc.msg > 9 ? '9+' : fc.req + fc.msg}</span>` : ''}</button>` : ''}
      <div class="panel profile prof-pop" id="profPop"${profOpen ? '' : ' hidden'}>
        <div class="prof-row">
          <button class="av-pick" id="avBtn" aria-label="Odaberi avatar">${avatar({ av: myAv(), name: S.name, cos: myCos() }, 'lg')}<span class="pen">✎</span></button>
          <input id="name" maxlength="20" placeholder="Tvoje ime" value="${esc(S.name)}">
        </div>
        ${window.BRK_OFFLINE ? '' : profStatsHtml()}
        ${window.BRK_OFFLINE ? '' : accountRow()}
      </div>
    </div>`;
  }
  function setProfOpen(v) {
    profOpen = v;
    const pop = $app.querySelector('#profPop'), chip = $app.querySelector('#profChip');
    if (pop) pop.hidden = !v;
    if (chip) chip.setAttribute('aria-expanded', String(v));
  }
  function bindHomeTop() {
    const chip = $app.querySelector('#profChip'); if (chip) chip.onclick = () => setProfOpen(!profOpen);
    // mobitel: traka gore dobije pozadinu tek kad se izbornik pomakne
    const menu = $app.querySelector('.menu.home'), top = $app.querySelector('.home-top');
    if (menu && top) { const f = () => top.classList.toggle('stuck', menu.scrollTop > 4); menu.addEventListener('scroll', f, { passive: true }); f(); }
    // gumb otvara/zatvara popis online prijatelja (PC: ploča ispod gumba, mobitel: ladica s desne strane)
    const fb = $app.querySelector('#homeFriends');
    if (fb) fb.onclick = () => { setProfOpen(false); side.open = !side.open; renderSideF(); };
    // promijenjeno ime se odmah vidi i na gumbu
    const nameEl = $app.querySelector('#name'), nm = chip && chip.querySelector('.pc-n b');
    if (nameEl && nm) nameEl.addEventListener('input', () => { nm.textContent = nameEl.value.trim() || 'Igrač'; });
  }
  // klik izvan ili Esc zatvara podatke o igraču
  document.addEventListener('pointerdown', e => { if (profOpen && !e.target.closest('#profPop, #profChip')) setProfOpen(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && profOpen) setProfOpen(false); if (e.key === 'Escape' && side.open && !modal) { side.open = false; renderSideF(); } });
  function bindAccountRow() {
    const a = $app.querySelector('#accBtn'); if (a) a.onclick = () => { profOpen = false; acc.err = ''; modal = 'account'; render(); };
    const st = $app.querySelector('#statsBtn'); if (st) st.onclick = () => { profOpen = false; modal = 'stats'; net && net.send({ type: 'account' }); render(); };
    const wb = $app.querySelector('#walletBtn'); if (wb) wb.onclick = () => { profOpen = false; modal = 'stats'; net && net.send({ type: 'account' }); render(); };
    const sb = $app.querySelector('#shopBtn'); if (sb) sb.onclick = () => { profOpen = false; modal = 'shop'; net && net.send({ type: 'account' }); render(); };
  }
  const storageNote = () => acc.storage && acc.storage !== 'postgres' ? '<p class="warn">Server još nema spojenu bazu, pa se računi mogu izgubiti kod restarta servera.</p>' : '';
  function accountHtml() {
    if (loggedIn()) {
      const u = acc.user;
      return `<h2>Moj račun</h2>
        <div class="acc-head">${avatar({ av: myAv(), name: S.name, cos: myCos() }, 'lg')}<div><b>${esc(S.name || u.name)}</b> ${tiHtml(myCos())}<div class="muted">korisničko ime: ${esc(u.uname)}</div></div></div>
        <p class="muted">Ime, avatar i statistika spremaju se u račun, pa ih imaš na svakom uređaju gdje se prijaviš. Prijatelji te dodaju po korisničkom imenu.</p>
        ${storageNote()}
        ${u.tempPass ? '<p class="warn">Prijavljen/a si s <b>privremenom lozinkom</b> koju ti je dao admin. Promijeni je ispod (stara lozinka = privremena).</p>' : ''}
        <button class="ghost" id="histBtn" style="width:100%">🕘 Povijest partija</button>
        ${tgHtml()}
        <details class="pw" ${u.tempPass ? 'open' : ''}><summary>Promijeni lozinku</summary>
          <form id="pwForm" class="stack" autocomplete="on">
            <input type="password" id="pwOld" placeholder="Stara lozinka" autocomplete="current-password">
            <input type="password" id="pwNew" placeholder="Nova lozinka (barem 6 znakova)" autocomplete="new-password">
            ${acc.err ? `<p class="err">${esc(acc.err)}</p>` : ''}
            <button type="submit" class="ghost">Spremi lozinku</button>
          </form>
        </details>
        ${u.admin ? `<details class="pw admin" ${acc.reset ? 'open' : ''}><summary>Admin</summary>
          <form id="admReset" class="row" autocomplete="off"><input id="admUser" maxlength="20" placeholder="Korisničko ime" autocapitalize="off" spellcheck="false"><button type="submit" class="ghost" style="flex:0 0 auto">Reset lozinke</button></form>
          ${acc.reset ? `<p class="okbox">Nova privremena lozinka za <b>${esc(acc.reset.uname)}</b>: <code>${esc(acc.reset.pass)}</code> <button class="ghost small" id="admCopy">Kopiraj</button><br><span class="muted">Pošalji mu je; nakon prijave neka je promijeni. Sve njegove prijave su odjavljene.</span></p>` : ''}
          <form id="admHist" class="row" autocomplete="off" style="margin-top:8px"><input id="admHUser" maxlength="20" placeholder="Korisničko ime" autocapitalize="off" spellcheck="false"><button type="submit" class="ghost" style="flex:0 0 auto">Povijest partija</button></form>
        </details>` : ''}
        <div class="row" style="margin-top:12px"><button class="ghost" id="logout">Odjava</button><button id="close">Zatvori</button></div>`;
    }
    return authFormHtml() + storageNote() + '<button class="ghost" id="close" style="width:100%">Zatvori</button>';
  }
  // Telegram: poruke prijatelja i pozivi stižu u Telegram (samo ako je bot uključen na serveru)
  function tgHtml() {
    const t = acc.tg;
    if (!t || !t.avail) return '';
    if (t.on) return `<div class="tg-box on">
        <div class="tg-head"><span class="tg-ico">✈️</span><b>Telegram</b><span class="tg-ok">povezan${t.name ? ' · ' + esc(t.name) : ''}</span></div>
        <p class="muted">Kad nisi na stranici, ovo ti stiže u Telegram. Na poruku prijatelja odgovoriš s <b>Reply</b> ravno iz Telegrama.</p>
        <label class="chk"><input type="checkbox" id="tgDm" ${t.dm ? 'checked' : ''}> 💬 Poruke prijatelja</label>
        <label class="chk"><input type="checkbox" id="tgInv" ${t.inv ? 'checked' : ''}> 🎮 Pozivi na partiju</label>
        <label class="chk"><input type="checkbox" id="tgFm" ${t.fm !== false ? 'checked' : ''}> 🌾 Stancija: kad je nešto gotovo za skupljanje</label>
        <button class="ghost small" id="tgOff">Odspoji Telegram</button>
      </div>`;
    // jednokratna poveznica (vrijedi 15 min) se zatraži čim se otvori "Moj račun", da gumb odmah otvori Telegram
    if (net && !acc.tgReq && (!acc.tgUrl || Date.now() - acc.tgUrl.t > 12 * 60e3)) { acc.tgReq = true; acc.tgUrl = null; net.send({ type: 'tgLink' }); }
    return `<div class="tg-box">
        <div class="tg-head"><span class="tg-ico">✈️</span><b>Telegram</b></div>
        <p class="muted">Primaj <b>poruke prijatelja</b> i <b>pozive na partiju</b> u Telegramu kad nisi na stranici, i odgovaraj na poruke ravno iz Telegrama.</p>
        ${acc.tgUrl ? `<a class="tg-btn" id="tgGo" href="${esc(acc.tgUrl.url)}" target="_blank" rel="noopener">Poveži Telegram</a>` : '<span class="tg-btn off">Poveži Telegram</span>'}
        <p class="muted tg-hint">Otvori se Telegram: pritisni <b>Start</b> i gotovo.</p>
      </div>`;
  }
  function authFormHtml() {
    const reg = acc.tab === 'register';
    return `<h2>${reg ? 'Registracija' : 'Prijava'}</h2>
      ${seg('accTab', [['login', 'Prijava'], ['register', 'Novi račun']], acc.tab)}
      <form id="accForm" class="stack" autocomplete="on">
        <input id="accUser" maxlength="20" placeholder="Korisničko ime" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(acc.lastUser || (reg ? (S.name || '').replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_.-]/gu, '') : ''))}">
        <input id="accPass" type="password" maxlength="100" placeholder="Lozinka${reg ? ' (barem 6 znakova)' : ''}" autocomplete="${reg ? 'new-password' : 'current-password'}">
        ${reg ? '<input id="accPass2" type="password" maxlength="100" placeholder="Ponovi lozinku" autocomplete="new-password">' : ''}
        ${reg ? `<label class="chk agree"><input type="checkbox" id="accAgree" ${acc.agree ? 'checked' : ''}><span>Imam 16 ili više godina i prihvaćam ${LEGAL_A('/uvjeti.html', 'Uvjete korištenja')} i ${LEGAL_A('/privatnost.html', 'Pravila privatnosti')}.</span></label>` : ''}
        ${acc.err ? `<p class="err">${esc(acc.err)}</p>` : ''}
        <button type="submit" ${acc.busy ? 'disabled' : ''}>${reg ? 'Napravi račun' : 'Prijavi se'}</button>
      </form>
      `;
  }
  function kvizStatsHtml(k) {
    k = k || { pts: 0, ok: 0, n: 0, cats: {} };
    // partija = završen krug (15 pitanja) u stalnoj sobi na kojem je igrač bio barem pola pitanja;
    // soba Miješano i kvizovi s prijateljima (pitanja iz svih kategorija) broje se pod Miješano
    const rows = KV.CATS.concat([{ id: 'mix', name: 'Miješano', icon: '🎲' }]).map(c => { const x = (k.cats || {})[c.id] || {}; return `<tr class="${x.pts || x.g ? '' : 'zero'}"><td>${c.icon} ${esc(c.name)}</td><td>${x.g || 0}</td><td>${kvPts(x.pts || 0)}</td></tr>`; }).join('');
    return `<div class="wallet-box"><div>Kviz bodovi (skupljeno)</div><b>⭐ ${kvPts(k.pts)}</b></div>
      <p class="muted">Bodovi iz svih online kvizova (stalne sobe i sobe s prijateljima) zbrajaju se na računu. Točnih odgovora: ${k.ok} od ${k.n}${k.n ? ` (${Math.round(100 * k.ok / k.n)}%)` : ''}.</p>
      <table class="scores stats"><tr><th>Kategorija</th><th>Partija</th><th>Bodovi</th></tr>${rows}</table>
      <p class="muted">Partija = jedan krug od 15 pitanja u sobi te kategorije (ako si bio/la barem na pola pitanja). Soba Miješano i kvizovi s prijateljima broje se pod Miješano.</p>`;
  }
  // ---------- trgovina ----------
  const shop = { tab: 'fr' };
  // osobne teme (stol, poleđina karata) – iz računa; zapamte se i u pregledniku da se odmah vide kod otvaranja
  function applyTheme() {
    const eq = loggedIn() ? acc.user.eq || {} : {};
    const tb = eq.tb || '', kb = eq.kb || '';
    store.set('theme', { tb, kb });
    paintTheme(tb, kb);
  }
  function paintTheme(tb, kb) {
    document.body.className = document.body.className.replace(/\btb-\S+/g, '').trim();
    if (tb) document.body.classList.add(tb.replace('_', '-'));
    if (Art.setBack) Art.setBack(kb ? kb.slice(3) : '');
  }
  { const t = store.get('theme', null); if (t) paintTheme(t.tb, t.kb); }
  function shopPreview(it) {
    const me = { av: myAv(), name: S.name };
    if (it.slot === 'fr') return avatar(Object.assign(me, { cos: { fr: it.id } }), 'md');
    if (it.slot === 'bd') return `<span class="sh-big">${it.v}</span>`;
    if (it.slot === 'ti') return `<span class="ti big">${esc(it.name)}</span>`;
    if (it.slot === 'tb') return `<span class="sh-tb ${it.id.replace('_', '-')}"></span>`;
    if (it.slot === 'kb') return `<span class="sh-kb">${Art.backOf(it.id.slice(3))}</span>`;
    return '';
  }
  function shopHtml() {
    const u = acc.user, E$ = SH.EARN;
    const inv = new Set(u ? u.inv || [] : []), eq = u ? u.eq || {} : {};
    const slot = SH.SLOTS.find(x => x.id === shop.tab) || SH.SLOTS[0];
    const items = SH.ITEMS.filter(it => it.slot === slot.id);
    const cards = items.map(it => {
      const own = inv.has(it.id), on = eq[it.slot] === it.id;
      const btn = !u ? '' : on ? `<button class="ghost small" data-unequip="${it.slot}">Skini</button>`
        : own ? `<button class="small" data-equip="${it.id}">Stavi</button>`
        : `<button class="small" data-buy="${it.id}" ${u.duk < it.price ? 'disabled' : ''}>${dukHtml(it.price)}</button>`;
      return `<li class="sh-it ${on ? 'on' : ''} ${own ? 'own' : ''}"><div class="sh-pv">${shopPreview(it)}</div><div class="sh-nm">${esc(it.name)}</div>
        <div class="sh-st">${on ? '✓ Na tebi' : own ? 'Kupljeno' : ''}</div>${btn}</li>`;
    }).join('');
    const prev = u ? `<div class="sh-me">${avatar({ av: myAv(), name: S.name, cos: myCos() }, 'lg')}<div><b>${esc(S.name || u.name)}</b> ${tiHtml(myCos())}<div class="muted">Ovako te vide drugi igrači</div></div></div>` : '';
    return `<h2>🛒 Trgovina</h2>
      ${u ? `<div class="wallet-box"><div>Tvoji dukati</div><b>${dukHtml(u.duk)}</b></div>` : '<p class="warn">Trgovina je za prijavljene igrače: dukati se skupljaju na računu. Prijavi se ili napravi račun (besplatno).</p>'}
      ${prev}
      <div class="seg sh-tabs" data-seg="shopTab">${SH.SLOTS.map(x => `<button class="${x.id === slot.id ? 'on' : ''}" data-v="${x.id}">${x.icon} ${x.name}</button>`).join('')}</div>
      <p class="muted" style="margin:0 0 8px">${esc(slot.desc)}</p>
      <ul class="sh-grid">${cards}</ul>
      <details class="pw"><summary>Kako se zarađuju dukati?</summary>
        <ul class="sh-earn">
          <li>Online pobjeda: <b>${E$.onlineWin}</b>, neriješeno ${E$.onlineDraw}, poraz ${E$.onlineLoss} (ako odigraš do kraja)</li>
          <li>Pobjeda u online turniru: još <b>+${E$.tourWin}</b></li>
          <li>Online kviz (krug u sobi): pobjeda ${E$.kvizWin}, sudjelovanje ${E$.kvizPlay}; sam/a u sobi: ${E$.botWin.normal} za barem pola točnih, inače ${E$.botLoss} (ulazi u dnevnu granicu za botove)</li>
          <li>Protiv botova: pobjeda ${E$.botWin.easy} / ${E$.botWin.normal} / ${E$.botWin.hard} (lako / srednje / teško), poraz ${E$.botLoss}, najviše ${E$.botDay} na dan</li>
          <li>Dnevni bonus: <b>${E$.daily}</b> za prvu prijavu u danu</li>
        </ul>
        <p class="muted">Dukati su odvojeni od žetona za poker i ne mogu se kupiti pravim novcem.</p>
      </details>
      <div class="row" style="margin-top:12px">${u ? '' : '<button class="ghost" id="shopLogin">Prijava</button>'}<button id="close">Zatvori</button></div>`;
  }
  function bindShop(el) {
    el.querySelectorAll('[data-seg="shopTab"] button').forEach(b => b.onclick = () => { shop.tab = b.dataset.v; render(); });
    el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      const it = SH.BY_ID[b.dataset.buy];
      if (it && window.confirm(`Kupiti „${it.name}” za ${it.price} ${SH.cur(it.price)}?`)) net.send({ type: 'shopBuy', id: it.id });
    });
    el.querySelectorAll('[data-equip]').forEach(b => b.onclick = () => { const it = SH.BY_ID[b.dataset.equip]; net.send({ type: 'shopEquip', slot: it.slot, id: it.id }); });
    el.querySelectorAll('[data-unequip]').forEach(b => b.onclick = () => net.send({ type: 'shopEquip', slot: b.dataset.unequip, id: null }));
    const sl = el.querySelector('#shopLogin'); if (sl) sl.onclick = () => { acc.err = ''; modal = 'account'; render(); };
  }
  // pregled na vrhu statistike: vrijeme igranja, partije, pobjede, uspješnost, najdraža igra
  // ---------- profil igrača (njegova statistika) ----------
  function openProfile(uname) {
    if (!loggedIn() || !net) { toast('Prijavi se da vidiš profile igrača.'); return; }
    if (lobby.open) setLobby(false);
    if (side.open) side.open = false; // ladica s online prijateljima (mobitel)
    acc.prof = null; modal = 'profile';
    net.send({ type: 'userInfo', uname });
    render();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-prof]');
    if (b) { e.preventDefault(); e.stopPropagation(); openProfile(b.dataset.prof); }
  }, true);
  function profileHtml() {
    const p = acc.prof;
    if (!p) return `<h2>Profil</h2><p class="muted" style="text-align:center">Učitavam…</p><button id="close" style="width:100%">Zatvori</button>`;
    const st = p.stats || {};
    const rows = STAT_ROWS.map(([k, n]) => {
      const a = (st.online || {})[k] || {}, b = (st.bots || {})[k] || {};
      const pp = (a.p || 0) + (b.p || 0), w = (a.w || 0) + (b.w || 0);
      return pp ? `<tr><td>${n}</td><td>${pp}</td><td>${w}</td><td>${Math.round(100 * w / pp)}%</td></tr>` : '';
    }).join('');
    const since = p.created ? new Date(p.created).toLocaleDateString('hr-HR', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
    const fr = p.friend === 'ok' ? (p.at ? '🟢 ' + friendWhere({ at: p.at }) : 'prijatelj/ica') : '';
    return `<div class="acc-head prof-head">${avatar({ av: p.av, name: p.name, cos: p.cos }, 'lg')}<div><b>${esc(p.name)}</b> ${tiHtml(p.cos)}
        <div class="prof-uname">korisničko ime: <b>${esc(p.uname)}</b></div>${since ? `<div class="muted">igra od ${since}</div>` : ''}${fr ? `<div class="muted">${esc(fr)}</div>` : ''}</div></div>
      ${statSummaryHtml(st, true)}
      ${p.kviz ? `<div class="wallet-box"><div>Kviz bodovi</div><b>⭐ ${kvPts(p.kviz)}</b></div>` : ''}
      ${rows ? `<table class="scores stats"><tr><th>Igra</th><th>Partija</th><th>Pobjede</th><th>%</th></tr>${rows}</table>` : '<p class="muted" style="text-align:center">Još nema odigranih partija.</p>'}
      <div class="row" style="margin-top:12px">${p.me ? '<button class="ghost" id="profMine">📊 Moja statistika</button>' : p.friend === 'ok' ? `<button class="ghost" id="profDm" data-id="${p.id}">💬 Poruka</button>` : ''}<button id="close">Zatvori</button></div>`;
  }
  function statSummaryHtml(st, other) {
    const x = statSum(st);
    const sec = k => Object.values(st[k] || {}).reduce((t, y) => t + (y.t || 0), 0);
    let fav = null, favP = 0;
    STAT_ROWS.forEach(([k, n]) => { if (k === 'turnir') return; const p = (((st.online || {})[k] || {}).p || 0) + (((st.bots || {})[k] || {}).p || 0); if (p > favP) { favP = p; fav = n; } });
    const tile = (icon, val, lab) => `<div class="st-tile"><b>${icon} ${val}</b><small>${lab}</small></div>`;
    return `<div class="st-sum">
        ${tile('⏱', fmtHours(x.t), 'odigrano')}
        ${tile('🃏', x.p, 'partija')}
        ${tile('🏆', x.w, 'pobjeda')}
        ${tile('📈', x.p ? Math.round(100 * x.w / x.p) + '%' : '–', 'uspješnost')}
      </div>
      <p class="muted st-note">${fav ? `Najdraža igra: <b>${esc(fav)}</b> (${favP} partija). ` : ''}Online: ${fmtTime(sec('online'))}, protiv botova: ${fmtTime(sec('bots'))}${sec('solo') ? `, igre za jednog i Stancija: ${fmtTime(sec('solo'))}` : ''}.${other ? '' : ' Vrijeme u Stanciji broji se od verzije 2.25.3.'}</p>`;
  }
  function statsHtml() {
    const st = (acc.user && acc.user.stats) || {};
    const table = (sec, title) => {
      const d = st[sec] || {};
      let tp = 0, tw = 0;
      const rows = STAT_ROWS.map(([k, n]) => {
        const x = d[k] || { p: 0, w: 0, d: 0 };
        tp += x.p; tw += x.w;
        return `<tr class="${x.p ? '' : 'zero'}"><td>${n}</td><td>${x.p}</td><td>${x.w}</td><td>${x.p ? Math.round(100 * x.w / x.p) + '%' : '–'}</td></tr>`;
      }).join('');
      return `<h3>${title}</h3><table class="scores stats"><tr><th>Igra</th><th>Odigrano</th><th>Pobjede</th><th>%</th></tr>${rows}
        <tr class="tot"><td>Ukupno</td><td>${tp}</td><td>${tw}</td><td>${tp ? Math.round(100 * tw / tp) + '%' : '–'}</td></tr></table>`;
    };
    return `<h2>Statistika</h2>
      <p class="muted" style="text-align:center;margin-top:-4px">${esc(acc.user ? acc.user.uname : '')}</p>
      ${acc.user ? statSummaryHtml(st) : ''}
      ${acc.user ? '<button class="ghost" id="histBtn" style="width:100%;margin-bottom:10px">🕘 Povijest partija (tko je što odigrao)</button>' : ''}
      ${acc.user ? `<div class="wallet-box"><div>Žetoni za poker</div><b>${walletHtml(acc.user.chips)}</b></div>
      <p class="muted">Svaka partija pokera košta ulog od ${fmtChips(P.START_CHIPS)} žetona, a na kraju ti se na račun vrati ono s čim završiš (pobjednik dobije žetone svih igrača za stolom). Ako napustiš partiju prije kraja, gubiš ulog. Tko padne ispod ${fmtChips(1000)} žetona, dobije besplatnu dopunu do ${fmtChips(1000)}${acc.user.refills ? ` (dosad dopunjeno ${acc.user.refills}×)` : ''}.</p>` : ''}
      ${acc.user ? `<div class="wallet-box"><div>Dukati (za trgovinu)</div><b>${dukHtml(acc.user.duk)}</b></div>` : ''}
      ${acc.user ? kvizStatsHtml(acc.user.kviz) : ''}
      ${acc.user && acc.user.skok && acc.user.skok.n ? `<div class="wallet-box"><div>🦗 ${SK.NAME}: rekord</div><b>${acc.user.skok.best}</b></div><p class="muted">Najviši kat ${acc.user.skok.floor}, najveći kombo ${acc.user.skok.combo || 0} katova, odigrano ${acc.user.skok.n} igara (${fmtTime(acc.user.skok.t)}).</p>` : ''}
      ${acc.user && acc.user.galeb && acc.user.galeb.n ? `<div class="wallet-box"><div>🕊️ ${GB.NAME}: rekord</div><b>${acc.user.galeb.best}</b></div><p class="muted">Najviše ${acc.user.galeb.masts} jarbola u jednom letu, ukupno ${acc.user.galeb.fish} ulovljenih riba, odigrano ${acc.user.galeb.n} igara (${fmtTime(acc.user.galeb.t)}).</p>` : ''}
      ${acc.user && acc.user.zmija && acc.user.zmija.n ? `<div class="wallet-box"><div>🐍 ${ZM.NAME}: rekord</div><b>${acc.user.zmija.best}</b></div><p class="muted">Najviše ${acc.user.zmija.most || 0} grozdova u jednoj igri, najduža zmija ${acc.user.zmija.len}, ukupno ${acc.user.zmija.food} grozdova i ${acc.user.zmija.figs} smokava, odigrano ${acc.user.zmija.n} igara (${fmtTime(acc.user.zmija.t)}).</p>` : ''}
      ${acc.user && acc.user.kriz && acc.user.kriz.n ? `<div class="wallet-box"><div>✏️ Križaljka: riješeno</div><b>${acc.user.kriz.n}</b></div><p class="muted">Ukupno ${acc.user.kriz.pts} bodova, najbolje vrijeme ${KZ.fmt(acc.user.kriz.best)}, najduži niz ${acc.user.kriz.bs} ${acc.user.kriz.bs === 1 ? 'dan' : 'dana'} zaredom.</p>` : ''}
      ${table('online', 'Online (s drugim igračima)')}
      ${table('bots', 'Protiv botova')}
      <p class="muted">Turnir se broji kao jedna partija (pobjeda = prvo mjesto), a njegove igre se broje i pod briškulom, trešetom i chi fa meno. Tko napusti online partiju prije kraja, upiše mu se poraz.</p>
      <button id="close" style="width:100%">Zatvori</button>`;
  }

  // ---------- bočna ploča: online prijatelji na početnom ekranu ----------
  // PC: stupac s desne strane; mobitel: jezičak uz desni rub koji otvara ladicu
  let pendingInv = [];            // prijatelji koje treba pozvati čim se napravi soba
  const side = { el: null, open: false, key: '' };
  function inviteFromMenu(id) {
    if (window.BRK_OFFLINE || !loggedIn()) return;
    const f = friendById(id);
    if (!f || !(f.at || f.tg)) return toast('Prijatelj više nije online.');
    if (!S.name) { S.name = 'Igrač' + Math.floor(Math.random() * 900 + 100); save(); }
    pendingInv = [id];
    side.open = false;
    ctrl = getNet(); ctrl.send(profileMsg());
    ctrl.send({ type: 'create', mode: modeOf(S.kind, S.onMode), level: 'normal', kind: S.kind, low: !!S.naManje, target: S.target, akuze: !!S.akuze, turnTime: S.turnTime, sahClock: S.sahClock });
  }
  function sideWhat() {
    const k = S.kind;
    const what = whatName(k, S.naManje);
    return what + ' · ' + modeName(k, modeOf(k, S.onMode), true);
  }
  function renderSideF() {
    const show = !room && !skokRun && !galebRun && !zmijaRun && !krizRun && !farmaRun && loggedIn() && !window.BRK_OFFLINE && !modal && !(dm.with && friendById(dm.with)) && !lobbyShown();
    document.body.classList.toggle('side-f', !!show);
    if (!show) { if (side.el) side.el.hidden = true; return; }
    if (!side.el) {
      const el = side.el = document.createElement('aside');
      el.id = 'sideF'; el.className = 'side-f';
      document.body.appendChild(el);
      el.onclick = e => {
        const b = e.target.closest('button'); if (!b) { if (e.target === el.querySelector('.sf-back')) { side.open = false; renderSideF(); } return; }
        if (b.id === 'sfTab') { side.open = !side.open; renderSideF(); }
        else if (b.id === 'sfClose') { side.open = false; renderSideF(); }
        else if (b.id === 'sfAll') { side.open = false; modal = 'friends'; render(); }
        else if (b.dataset.sinv) { b.disabled = true; inviteFromMenu(+b.dataset.sinv); }
        else if (b.dataset.sjoin) { side.open = false; joinRoomCode(b.dataset.sjoin); }
        else if (b.dataset.swatch) { side.open = false; watchGame(b.dataset.swatch); }
        else if (b.dataset.spoke) poke(+b.dataset.spoke);
        else if (b.dataset.smsg) { side.open = false; modal = null; openDm(+b.dataset.smsg); }
      };
    }
    const ok = acc.friends.filter(f => f.status === 'ok');
    const on = ok.filter(f => f.at).sort((a, b) => (a.at.where === 'game') - (b.at.where === 'game') || a.name.localeCompare(b.name, 'hr'));
    const req = acc.friends.filter(f => f.status === 'in').length;
    const unread = ok.reduce((a, f) => a + (f.unread || 0), 0);
    const key = JSON.stringify([side.open, sideWhat(), req, unread, ok.length, on.map(f => [f.id, f.name, f.av, f.at, f.unread, f.st])]);
    side.el.hidden = false;
    side.el.classList.toggle('open', side.open);
    if (key === side.key) return;
    side.key = key;
    const item = f => {
      const busy = f.at.where === 'game';
      let btn = '';
      if (f.at.open && f.at.code) btn = `<button class="ghost small" data-sjoin="${esc(f.at.code)}" title="Uđi u njegovu/njezinu sobu">Pridruži se</button>`;
      else if (busy && f.at.code && f.at.kind !== 'kviz' && !(room && room.code === f.at.code)) btn = `<button class="ghost small" data-swatch="${esc(f.at.code)}" title="Gledaj partiju (bez igranja)">👁 Gledaj</button>`;
      if (!busy) btn += `<button class="small" data-sinv="${f.id}">Pozovi</button>`;
      return `<li class="${busy ? 'busy' : ''}">${avatar({ av: f.av, name: f.name, cos: f.cos }, 'md', '<span class="pres on"></span>')}
        <span class="n prof-link" data-prof="${esc(f.uname)}"><b>${esc(f.name)}</b>${f.st ? `<span class="fst" title="${stTitle(f.st)}">🏆 ${f.st.w} · ⏱ ${fmtHours(f.st.t)}</span>` : ''}<span class="sub">${esc(friendWhere(f))}</span></span>
        <span class="sf-btns"><button class="ghost small" data-spoke="${f.id}" aria-label="Bocni" title="Bocni (zatrese mu/joj ekran)">👉</button><button class="ghost small msg-btn" data-smsg="${f.id}" aria-label="Poruka">💬${f.unread ? `<span class="badge">${f.unread > 9 ? '9+' : f.unread}</span>` : ''}</button>${btn}</span></li>`;
    };
    const tabBadge = req + unread ? `<span class="badge">${req + unread > 9 ? '9+' : req + unread}</span>` : '';
    side.el.innerHTML = `<button class="sf-tab" id="sfTab" aria-label="Online prijatelji">👥<span class="on-n">${on.length}</span>${tabBadge}</button>
      <div class="sf-back"></div>
      <div class="sf-panel">
        <div class="sf-head"><b>Online prijatelji</b><span class="on-n">${on.length}</span><button class="ghost small" id="sfClose" aria-label="Zatvori">✕</button></div>
        ${on.length ? `<ul class="sf-list">${on.map(item).join('')}</ul>`
          : `<p class="muted sf-empty">${ok.length ? 'Nitko od prijatelja trenutno nije online.' : 'Još nemaš prijatelja. Dodaj ih po korisničkom imenu.'}</p>`}
        ${on.length ? `<p class="muted sf-note">„Pozovi” napravi sobu (<b>${esc(sideWhat())}</b>) i odmah pošalje poziv.</p>` : ''}
        <button class="ghost small sf-all" id="sfAll">Svi prijatelji${ok.length - on.length > 0 ? ` (${ok.length - on.length} offline)` : ''}${req ? ` · ${req} ${req === 1 ? 'zahtjev' : 'zahtjeva'}` : ''}</button>
      </div>`;
  }
  function friendsHtml() {
    if (!loggedIn()) return `<h2>Prijatelji</h2><p>Za prijatelje treba račun.</p><div class="row"><button class="ghost" id="close">Zatvori</button><button id="toAcc">Prijava / registracija</button></div>`;
    const inRoom = room && !room.local && room.code;
    const order = { in: 0, ok: 1, out: 2 };
    const list = acc.friends.slice().sort((a, b) => order[a.status] - order[b.status] || (!!b.at - !!a.at) || a.name.localeCompare(b.name, 'hr'));
    const item = f => {
      let btns = '', sub = '';
      if (f.status === 'in') { sub = 'želi biti tvoj prijatelj'; btns = `<button class="small" data-facc="${f.id}">Prihvati</button><button class="ghost small" data-frem="${f.id}" aria-label="Odbij">✕</button>`; }
      else if (f.status === 'out') { sub = 'čeka potvrdu'; btns = `<button class="ghost small" data-frem="${f.id}">Povuci</button>`; }
      else {
        sub = friendWhere(f);
        const here = f.at && inRoom && f.at.code === room.code;
        if (here) sub = 'U tvojoj sobi';
        else if (inRoom && f.at) btns += `<button class="small" data-finv="${f.id}">Pozovi</button>`;
        else if (f.at && f.at.open && f.at.code) btns += `<button class="small" data-fjoin="${esc(f.at.code)}">Pridruži se</button>`;
        else if (!f.at && f.tg) btns += `<button class="small" ${inRoom ? 'data-finv' : 'data-ftinv'}="${f.id}" title="Poziv stiže u Telegram">✈️ Pozovi</button>`;
        btns = (f.at ? `<button class="ghost small" data-fpoke="${f.id}" aria-label="Bocni" title="Bocni (zatrese mu/joj ekran)">👉</button>` : '') + `<button class="ghost small msg-btn${f.unread ? ' new' : ''}" data-fmsg="${f.id}" aria-label="Poruke">💬${f.unread ? `<span class="badge">${f.unread > 9 ? '9+' : f.unread}</span>` : ''}</button>` + btns;
        if (f.unread) sub = f.unread === 1 ? 'Nova poruka' : f.unread + (f.unread < 5 ? ' nove poruke' : ' novih poruka');
        btns += `<button class="ghost small" data-frem="${f.id}" data-fname="${esc(f.name)}" aria-label="Ukloni">✕</button>`;
      }
      const stl = f.st ? `<span class="fst" title="${stTitle(f.st)}">🏆 ${f.st.w} · 🃏 ${f.st.p} · ⏱ ${fmtHours(f.st.t)}</span>` : '';
      return `<li class="${f.at ? 'online' : ''}${f.unread ? ' unread' : ''}"><button class="prof-link" data-prof="${esc(f.uname)}" title="Profil">${avatar({ av: f.av, name: f.name, cos: f.cos }, 'md', f.status === 'ok' ? `<span class="pres ${f.at ? 'on' : ''}"></span>` : '')}</button>
        <span class="n prof-link" data-prof="${esc(f.uname)}"><b>${esc(f.name)}</b> ${tiHtml(f.cos)} <span class="muted">${esc(f.uname)}</span>${stl}<span class="sub">${esc(sub)}</span></span>${btns}</li>`;
    };
    return `<h2>Prijatelji</h2>
      <form id="fAdd" class="row" autocomplete="off"><input id="fName" maxlength="20" placeholder="Korisničko ime prijatelja" autocapitalize="off" spellcheck="false"><button type="submit" style="flex:0 0 auto">Dodaj</button></form>
      <p class="muted" style="margin:6px 0 10px">Tvoje korisničko ime je <b>${esc(acc.user.uname)}</b>, pošalji ga prijateljima.</p>
      ${list.length ? `<ul class="seats friends">${list.map(item).join('')}</ul>` : '<p class="muted" style="text-align:center">Još nemaš prijatelja na popisu.</p>'}
      ${list.some(f => f.status === 'ok') ? '<p class="muted">💬 šalje poruku prijatelju, i kad nije online (vidjet će je kad uđe). 👉 bocne prijatelja koji je online i zatrese mu ekran.</p>' : ''}
      ${inRoom ? '<p class="muted">Prijatelji koji su online dobit će poziv u tvoju sobu.</p>' : ''}
      <button id="close" style="width:100%">Zatvori</button>`;
  }
  // ---------- povijest partija ----------
  function openHistory(uname) {
    acc.hist = null; acc.game = null; modal = 'history';
    net && net.send(Object.assign({ type: 'history' }, uname ? { uname } : {}));
    render();
  }
  const RES_TXT = { w: ['Pobjeda', 'win'], l: ['Poraz', 'loss'], d: ['Neriješeno', 'draw'] };
  const kindTxt = (k, low) => (KIND_NAMES[k] || k) + (low && (k === 'briskula' || k === 'treseta') ? ' · ' + LOW_NAME : '');
  const dateTxt = t => new Date(t).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  function historyHtml() {
    const h = acc.hist;
    if (!h) return `<h2>Povijest partija</h2><p class="muted" style="text-align:center">Učitavam…</p><button id="close" style="width:100%">Zatvori</button>`;
    const rows = h.list.map(x => {
      const [rt, rc] = x.me >= 0 ? RES_TXT[x.res] : ['', ''];
      return `<li><button class="hist-item" data-game="${esc(x.id)}">
        <span class="hk"><b>${esc(kindTxt(x.kind, x.low))}</b>${x.tour ? ' <span class="muted">(turnir)</span>' : ''}<span class="muted">${esc(dateTxt(x.t))} · ${esc(x.players.join(', '))}</span></span>
        ${rt ? `<span class="hres ${rc}">${rt}${x.forfeit != null ? ' ⏱' : ''}</span>` : ''}</button></li>`;
    }).join('');
    return `<h2>Povijest partija</h2>
      ${h.mine ? '' : `<p class="muted" style="text-align:center;margin-top:-4px">igrač: <b>${esc(h.uname)}</b></p>`}
      ${h.list.length ? `<ul class="hist">${rows}</ul>` : '<p class="muted" style="text-align:center">Još nema spremljenih partija.</p>'}
      <p class="muted">Spremaju se online partije (s barem dva igrača) – zadnjih 20. Klikni partiju da vidiš tko je što odigrao.</p>
      <button id="close" style="width:100%">Zatvori</button>`;
  }
  // ime karte: talijanske (briškula, trešeta) i francuske (poker)
  const IT_SUIT = { kupe: 'kupe', dinari: 'dinari', spade: 'špade', bate: 'bate' };
  const IT_RANK = { 1: 'as', 2: 'dvica', 3: 'trica', 4: 'četvorka', 5: 'petica', 6: 'šestica', 7: 'sedmica', 11: 'fanat', 12: 'konj', 13: 'kralj' };
  const FR_SUIT = { tref: '♣', karo: '♦', herc: '♥', pik: '♠' };
  const FR_RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  function cardTxt(c) {
    const [su, r] = String(c).split('-');
    if (FR_SUIT[su]) return `<span class="fc ${su === 'karo' || su === 'herc' ? 'red' : ''}">${FR_RANK[r] || r}${FR_SUIT[su]}</span>`;
    return `<span class="ic">${IT_RANK[r] || r} ${IT_SUIT[su] || su}</span>`;
  }
  const cardsTxt = cs => (cs || []).map(cardTxt).join(' ');
  // koje je jake karte tko dobio u partiji (sve se karte odigraju, pa je to zbroj odigranih):
  // briškula – briškule (adut) te asevi i trice; trešeta – asevi, dvice i trice
  function cardSumHtml(g, nm) {
    const n = g.players.length, got = g.players.map(() => []);
    let trump = null; const trumps = g.players.map(() => []);
    for (const x of g.moves) {
      if (x.h != null) trump = x.trump ? String(x.trump).split('-')[0] : null;
      else if (x.c && x.p >= 0 && x.p < n) { got[x.p].push(x.c); if (trump && String(x.c).split('-')[0] === trump) trumps[x.p].push(x.c); }
    }
    if (!got.some(c => c.length)) return '';
    const rk = c => +String(c).split('-')[1], cnt = (cs, r) => cs.filter(c => rk(c) === r).length;
    const ord = { 1: 0, 3: 1, 13: 2, 12: 3, 11: 4, 7: 5, 6: 6, 5: 7, 4: 8, 2: 9 };
    const rows = got.map((cs, p) => {
      if (g.kind === 'briskula') {
        const t = trumps[p].slice().sort((a, b) => ord[rk(a)] - ord[rk(b)]);
        return `<div class="ll"><b>${nm(p)}</b>: briškula ${t.length}${t.length ? ` (${cardsTxt(t)})` : ''} · asevi ${cnt(cs, 1)} · trice ${cnt(cs, 3)}</div>`;
      }
      return `<div class="ll"><b>${nm(p)}</b>: asevi ${cnt(cs, 1)} · dvice ${cnt(cs, 2)} · trice ${cnt(cs, 3)}</div>`;
    }).join('');
    return `<div class="lh">Karte po igraču (cijela partija)</div>${rows}`;
  }
  function gameLogHtml(g) {
    const nm = p => p >= 0 && g.players[p] ? esc(g.players[p].name) : '?';
    const res = g.result;
    const win = res.draw ? 'Neriješeno' : 'Pobjeda: ' + res.winners.map(nm).join(' i ');
    const pts = v => g.kind === 'treseta' ? T.fmt(v) : v;
    let body = '';
    if (g.kind === 'briskula' || g.kind === 'treseta') {
      let cur = [], n = 0;
      for (const x of g.moves) {
        if (x.h != null) {
          if (g.kind === 'treseta') body += `<div class="lh">Ruka ${x.h || 1}</div>`;
          if (x.trump) body += `<div class="ll muted">Briškula (okrenuta karta): ${cardTxt(x.trump)}</div>`;
          for (const a of x.akuze || []) body += `<div class="ll muted">Akuža: ${nm(a.p)} – ${esc(a.text)} (+${a.pts})</div>`;
          n = 0;
        } else if (x.c) cur.push(`${nm(x.p)} ${cardTxt(x.c)}`);
        else if (x.w != null) {
          body += `<div class="ll"><span class="n">${++n}.</span> ${cur.join(' · ')} <span class="won">→ ${nm(x.w)}${x.pts ? ' +' + pts(x.pts) : ''}</span></div>`;
          cur = [];
        }
      }
      if (cur.length) body += `<div class="ll"><span class="n">${n + 1}.</span> ${cur.join(' · ')}</div>`;
      body = cardSumHtml(g, nm) + body;
    } else if (g.kind === 'poker') {
      const A = { sb: 'mali blind', bb: 'veliki blind', call: 'prati', check: 'provjerava', fold: 'odustaje', raise: 'povisuje na', bet: 'ulaže' };
      const ST = ['', 'Flop', 'Turn', 'River'];
      for (const x of g.moves) {
        if (x.h != null) body += `<div class="lh">Ruka ${x.h}</div>`;
        else if (x.a === 'street') body += `<div class="ll muted">${ST[x.street] || 'Stol'}: ${cardsTxt(x.board)}</div>`;
        else if (x.a === 'end') continue;
        else if (x.a) body += `<div class="ll">${nm(x.p)} ${A[x.a] || x.a}${x.amt != null && x.a !== 'check' && x.a !== 'fold' ? ' ' + x.amt : ''}${x.allIn ? ' (all-in)' : ''}</div>`;
        else if (x.hr) {
          const h = x.hr;
          const sh = Object.entries(h.hands || {}).map(([p, v]) => `${nm(+p)}: ${cardsTxt(v.hole)} – ${esc(v.name)}`).join('<br>');
          body += `<div class="ll won">${(h.delta || []).map((d, p) => d > 0 ? `${nm(p)} +${d}` : '').filter(Boolean).join(', ') || 'nitko ne dobiva'}${sh ? `<div class="muted">${sh}</div>` : ''}</div>`;
        }
      }
    } else if (g.kind === 'covjece') {
      for (const x of g.moves) {
        if (x.a === 'roll') body += `<div class="ll">${nm(x.p)} baca 🎲 <b>${x.d}</b></div>`;
        else if (x.a === 'move') body += `<div class="ll">${nm(x.p)} pomiče figuru ${x.i + 1}${x.from < 0 ? ' na ploču' : ` (${x.from} → ${x.to})`}${x.cap ? ` <span class="won">i izbacuje figuru igrača ${nm(x.cap.p)}</span>` : ''}</div>`;
      }
    } else if (g.kind === 'sah') body = sahLogHtml(g);
    else if (g.kind === 'niz') body = nizLogHtml(g);
    else if (g.kind === 'xo') body = xoLogHtml(g);
    else if (g.kind === 'ksp') body = kspLogHtml(g);
    else if (g.kind === 'kviz') {
      (g.qs || []).forEach((q, qi) => {
        const ans = g.moves.filter(x => x.q === qi);
        const right = q.opts ? kvLabel(q.opts[q.ans]) : q.answer;
        body += `<div class="lh">${qi + 1}. ${esc(q.text)}</div><div class="ll muted">Točno: ${esc(right == null ? '?' : right)}</div>`;
        for (const a of ans) {
          const m = String(a.m), txt = m.startsWith('t:') ? m.slice(2) : q.opts ? kvLabel(q.opts[+m.split(':')[1]]) : '?';
          const ok = 'ok' in a ? a.ok : +m.split(':')[1] === q.ans;
          body += `<div class="ll">${nm(a.p)}: ${esc(txt == null ? '?' : txt)} ${ok ? '✅' : '❌'}</div>`;
        }
      });
    }
    const scores = (res.scores || []).map(s => `${s.players.map(nm).join(' i ')}: <b>${pts(s.points)}</b>`).join(' · ');
    return `<h2>${esc(kindTxt(g.kind, g.low))}</h2>
      <p class="muted" style="text-align:center;margin-top:-4px">${esc(dateTxt(g.t))}${g.tour ? ' · turnir' : ''}${g.target ? ' · do ' + g.target : ''}</p>
      <p class="glog-res"><b>${win}</b>${res.forfeit != null ? ` <span class="muted">(${nm(res.forfeit)} nije odigrao/la na vrijeme)</span>` : ''}${res.kapot ? ' <span class="muted">(kapot)</span>' : ''}<br><span class="muted">${scores}</span></p>
      <p class="muted">Igrači: ${g.players.map(p => esc(p.name) + (p.uname ? ` (${esc(p.uname)})` : p.bot ? ' (bot)' : '')).join(', ')}</p>
      <div class="glog">${body || '<p class="muted">Nema zapisanih poteza.</p>'}</div>
      <div class="row" style="margin-top:12px"><button class="ghost" id="histBack">← Natrag</button><button id="close">Zatvori</button></div>`;
  }

  function bindAccountModal(el, refocus) {
    const hb = el.querySelector('#histBtn'); if (hb) hb.onclick = () => openHistory();
    const tgd = el.querySelector('#tgDm'); if (tgd) tgd.onchange = () => { acc.tg.dm = tgd.checked; net.send({ type: 'tgSet', dm: tgd.checked }); };
    const tgi = el.querySelector('#tgInv'); if (tgi) tgi.onchange = () => { acc.tg.inv = tgi.checked; net.send({ type: 'tgSet', inv: tgi.checked }); };
    const tgf = el.querySelector('#tgFm'); if (tgf) tgf.onchange = () => { acc.tg.fm = tgf.checked; net.send({ type: 'tgSet', fm: tgf.checked }); };
    const tgo = el.querySelector('#tgOff'); if (tgo) tgo.onclick = () => { if (window.confirm('Odspojiti Telegram? Više ti neće stizati obavijesti u Telegram.')) net.send({ type: 'tgOff' }); };
    el.querySelectorAll('[data-game]').forEach(b => b.onclick = () => net.send({ type: 'game', id: b.dataset.game }));
    const bk = el.querySelector('#histBack'); if (bk) bk.onclick = () => { acc.game = null; render(); };
    const ar = el.querySelector('#admReset');
    if (ar) ar.onsubmit = e => {
      e.preventDefault();
      const v = el.querySelector('#admUser').value.trim();
      if (v && window.confirm('Postaviti novu privremenu lozinku za ' + v + '? Stara više neće raditi.')) net.send({ type: 'adminReset', uname: v });
    };
    const ac = el.querySelector('#admCopy');
    if (ac) ac.onclick = async () => { try { await navigator.clipboard.writeText(acc.reset.pass); toast('Kopirano'); } catch { toast(acc.reset.pass); } };
    const ah = el.querySelector('#admHist');
    if (ah) ah.onsubmit = e => { e.preventDefault(); const v = el.querySelector('#admHUser').value.trim(); if (v) openHistory(v); };
    el.querySelectorAll('[data-seg="accTab"] button').forEach(b => b.onclick = () => { acc.tab = b.dataset.v; acc.err = ''; render(); });
    const f = el.querySelector('#accForm');
    const agc = el.querySelector('#accAgree'); if (agc) agc.onchange = () => { acc.agree = agc.checked; };
    if (f) {
      if (!refocus && window.matchMedia('(min-width: 900px)').matches) (el.querySelector('#accUser').value ? el.querySelector('#accPass') : el.querySelector('#accUser')).focus();
      f.onsubmit = e => {
        e.preventDefault();
        const uname = el.querySelector('#accUser').value.trim(), pass = el.querySelector('#accPass').value;
        const p2 = el.querySelector('#accPass2');
        acc.lastUser = uname;
        if (!uname || !pass) { acc.err = 'Upiši korisničko ime i lozinku.'; return render(); }
        if (p2 && p2.value !== pass) { acc.err = 'Lozinke se ne podudaraju.'; return render(); }
        const ag = el.querySelector('#accAgree');
        if (ag) acc.agree = ag.checked;
        if (ag && !ag.checked) { acc.err = 'Za novi račun potvrdi da imaš 16+ godina i prihvaćaš uvjete.'; return render(); }
        acc.err = ''; acc.busy = true;
        if ((!S.name || /^Igrač\d+$/.test(S.name)) && acc.tab === 'register') { S.name = uname; save(); }
        const n = getNet();
        if (acc.tab === 'register') n.send(profileMsg());
        n.send(acc.tab === 'register' ? { type: 'register', uname, pass, agree: true } : { type: 'login', uname, pass });
        render();
      };
    }
    const lo = el.querySelector('#logout');
    if (lo) lo.onclick = () => { net && net.send({ type: 'logout' }); store.set('auth', null); acc.user = null; acc.friends = []; dm.with = null; dm.conv = {}; lobbyReset(); modal = null; if (ctrl === net) ctrl = null; room = null; chat.open = false; render(); toast('Odjavljen/a si.'); };
    const pw = el.querySelector('#pwForm');
    if (pw) pw.onsubmit = e => { e.preventDefault(); acc.err = ''; net.send({ type: 'password', old: el.querySelector('#pwOld').value, pass: el.querySelector('#pwNew').value }); pw.reset(); };
    const ta = el.querySelector('#toAcc'); if (ta) ta.onclick = () => { modal = 'account'; render(); };
    const fa = el.querySelector('#fAdd');
    if (fa) fa.onsubmit = e => { e.preventDefault(); const v = el.querySelector('#fName').value.trim(); if (v) { net.send({ type: 'friendAdd', uname: v }); el.querySelector('#fName').value = ''; } };
    el.querySelectorAll('[data-facc]').forEach(b => b.onclick = () => net.send({ type: 'friendAccept', id: +b.dataset.facc }));
    el.querySelectorAll('[data-frem]').forEach(b => b.onclick = () => {
      if (b.dataset.fname && !window.confirm('Ukloniti ' + b.dataset.fname + ' s popisa prijatelja?')) return;
      net.send({ type: 'friendRemove', id: +b.dataset.frem });
    });
    el.querySelectorAll('[data-finv]').forEach(b => b.onclick = () => net.send({ type: 'invite', id: +b.dataset.finv }));
    el.querySelectorAll('[data-ftinv]').forEach(b => b.onclick = () => { b.disabled = true; modal = null; inviteFromMenu(+b.dataset.ftinv); });
    el.querySelectorAll('[data-fjoin]').forEach(b => b.onclick = () => joinRoomCode(b.dataset.fjoin));
    el.querySelectorAll('[data-fmsg]').forEach(b => b.onclick = () => openDm(+b.dataset.fmsg));
    el.querySelectorAll('[data-fpoke]').forEach(b => b.onclick = () => poke(+b.dataset.fpoke));
    const pm = el.querySelector('#profMine'); if (pm) pm.onclick = () => { modal = 'stats'; net && net.send({ type: 'account' }); render(); };
    const pd = el.querySelector('#profDm'); if (pd) pd.onclick = () => { modal = null; render(); openDm(+pd.dataset.id); };
  }

  // ---------- kutija za prijedloge: pišu prijavljeni, popis vidi samo admin ----------
  const sug = { list: null, mine: null, sent: false, busy: false, draft: '', kind: 'bolje' };
  const SUG_KINDS = [['bug', '🐞 Greška'], ['igra', '🎮 Nova igra'], ['bolje', '✨ Poboljšanje'], ['ostalo', '💬 Ostalo']];
  const sugKind = k => (SUG_KINDS.find(x => x[0] === k) || SUG_KINDS[3])[1];
  function sugLine() {
    const u = acc.user, n = u && u.admin ? u.sugN || 0 : 0, r = u ? u.sugRes || 0 : 0;
    if (r) return `<p class="ver sugline"><button class="linkish sug-res" id="sugBtn">✅ ${r > 1 ? `Riješena su tvoja ${r} prijedloga!` : 'Tvoj prijedlog je riješen!'} Pogledaj</button></p>`;
    return `<p class="ver sugline"><button class="linkish" id="sugBtn">💡 ${u && u.admin ? 'Prijedlozi' + (n ? ` (${n})` : '') : 'Imaš prijedlog? Napiši nam'}</button></p>`;
  }
  function bindSugLine(root) {
    const b = root.querySelector('#sugBtn');
    if (b) b.onclick = () => {
      sug.sent = false; modal = 'sug';
      if (acc.user && net) { net.send({ type: 'sugMine' }); if (acc.user.admin) net.send({ type: 'sugList' }); }
      render();
    };
  }
  function sugHtml() {
    const u = acc.user;
    if (!u) return `<h2>💡 Kutija za prijedloge</h2>
      <p>Imaš ideju što bi se još moglo napraviti (nova igra, mogućnost, popravak)? Prijedloge mogu slati prijavljeni igrači.</p>
      <div class="row"><button id="sugLogin">Prijava / novi račun</button><button class="ghost" id="close">Zatvori</button></div>`;
    const form = sug.sent
      ? `<p class="okbox">Hvala! Prijedlog je poslan. Pročitat ćemo ga.</p><div class="row"><button class="ghost" id="sugMore">Pošalji još jedan</button><button id="close">Zatvori</button></div>`
      : `<form id="sugForm" class="stack">
          <div class="seg sug-kinds">${SUG_KINDS.map(([k, t]) => `<button type="button" data-skind="${k}" class="${sug.kind === k ? 'on' : ''}">${t}</button>`).join('')}</div>
          <input id="sugTitle" maxlength="80" placeholder="${sug.kind === 'bug' ? 'Kratko: što ne radi?' : 'Naslov, npr. Emoji reakcije u chatu'}" autocomplete="off">
          <textarea id="sugText" maxlength="1000" rows="5" placeholder="${sug.kind === 'bug' ? 'Gdje se to dogodi i što si očekivao/la? (igra, mobitel ili računalo…)' : 'Opiši ideju: što, gdje i zašto bi bilo bolje…'}">${esc(sug.draft)}</textarea>
          <p class="muted" style="margin:0">Prijedlog vidi samo admin. Do 1000 znakova.</p>
          <div class="row"><button type="submit" ${sug.busy ? 'disabled' : ''}>Pošalji</button><button type="button" class="ghost" id="close">Zatvori</button></div>
        </form>`;
    const dt = t => new Date(t).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    const dd = t => new Date(t).toLocaleDateString('hr-HR', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const status = x => x.done
      ? `<div class="sug-st ok">✅ Riješeno${x.ver ? ` u verziji ${esc(x.ver)}` : ''}${x.doneAt ? ` · ${dd(x.doneAt)}` : ''}${x.note ? `<div class="sug-note">${esc(x.note)}</div>` : ''}</div>`
      : '<div class="sug-st wait">⏳ Na čekanju</div>';
    const M = sug.mine;
    const mine = M && M.length ? `<h3 style="margin:18px 0 6px">Moji prijedlozi</h3>
      <ul class="sug-list mine">${M.map(x => `<li class="${x.fresh ? 'fresh' : ''}">
        <div class="muted"><span class="tag">${sugKind(x.kind)}</span> ${dt(x.at)} · #${x.id}</div>
        ${x.title ? `<div class="sug-h">${esc(x.title)}</div>` : ''}
        <div class="sug-t">${esc(x.text)}</div>
        ${status(x)}
      </li>`).join('')}</ul>` : '';
    let adm = '';
    if (u.admin) {
      const L = sug.list;
      adm = `<h3 style="margin:18px 0 6px">Primljeni prijedlozi</h3>
        ${!L ? '<p class="muted">Učitavam…</p>' : !L.length ? '<p class="muted">Još nema prijedloga.</p>' : `<ul class="sug-list">${L.map(x => `<li class="${x.done ? 'done' : ''}">
          <div class="muted"><span class="tag">${sugKind(x.kind)}</span> <b>${esc(x.uname)}</b> · ${dt(x.at)} · #${x.id}</div>
          ${x.title ? `<div class="sug-h">${esc(x.title)}</div>` : ''}
          <div class="sug-t">${esc(x.text)}</div>
          ${x.done ? status(x) : ''}
          <div class="row"><button class="ghost small" data-sdone="${x.id}" data-v="${x.done ? 0 : 1}">${x.done ? '↩ Vrati' : '✓ Riješeno'}</button><button class="ghost small" data-sdel="${x.id}">🗑 Obriši</button></div>
        </li>`).join('')}</ul>`}`;
    }
    return `<h2>💡 Kutija za prijedloge</h2>
      <p class="muted" style="margin-top:0">Što bi se još moglo napraviti ili popraviti? Napiši ideju.</p>
      ${form}${mine}${adm}`;
  }
  function bindSug(el) {
    const f = el.querySelector('#sugForm'), ta = el.querySelector('#sugText');
    if (ta) ta.oninput = () => { sug.draft = ta.value; };
    el.querySelectorAll('[data-skind]').forEach(b => b.onclick = () => { sug.kind = b.dataset.skind; render(); });
    if (f) f.onsubmit = e => {
      e.preventDefault();
      const t = ta.value.trim(), h = el.querySelector('#sugTitle').value.trim();
      if (h.length < 3) return toast('Napiši kratak naslov.');
      if (t.length < 5) return toast('Napiši malo više.');
      if (!net) return toast('Nema veze sa serverom.');
      sug.busy = true; net.send({ type: 'sugSend', kind: sug.kind, title: h, text: t }); render();
    };
    const more = el.querySelector('#sugMore'); if (more) more.onclick = () => { sug.sent = false; render(); };
    const lg = el.querySelector('#sugLogin'); if (lg) lg.onclick = () => { acc.err = ''; modal = 'account'; render(); };
    el.querySelectorAll('[data-sdone]').forEach(b => b.onclick = () => {
      if (b.dataset.v !== '1') return net.send({ type: 'sugDone', id: +b.dataset.sdone, done: false });
      // kratka bilješka koju vidi autor prijedloga (nije obavezna)
      const note = window.prompt('Bilješka za autora (nije obavezna), npr. „Dodano u kviz“:', '');
      if (note === null) return;
      net.send({ type: 'sugDone', id: +b.dataset.sdone, done: true, note, ver: VER.VERSION });
    });
    el.querySelectorAll('[data-sdel]').forEach(b => b.onclick = () => { if (window.confirm('Obrisati prijedlog #' + b.dataset.sdel + '?')) net.send({ type: 'sugDel', id: +b.dataset.sdel }); });
  }

  // broj verzije + "Što je novo" (public/version.js)
  const VER = window.BRK_VER || { VERSION: '', NOTES: [] };
  function verLine() {
    return VER.VERSION ? `<p class="ver"><button class="linkish" id="notesBtn">v${VER.VERSION} · Što je novo</button></p>` : '';
  }
  // pravila privatnosti i uvjeti korištenja (zasebne stranice, otvaraju se u novoj kartici da se ne izgubi upisano)
  function LEGAL_A(href, t) { return `<a href="${href}" target="_blank" rel="noopener">${t}</a>`; }
  function legalLine() {
    return `<p class="legal-links">${LEGAL_A('/privatnost.html', 'Pravila privatnosti')} · ${LEGAL_A('/uvjeti.html', 'Uvjeti korištenja')}</p>`;
  }
  function bindNotes(root) {
    const b = root.querySelector('#notesBtn'); if (b) b.onclick = () => { modal = 'notes'; render(); };
  }
  function notesHtml() {
    const dt = d => { const [y, m, dd] = d.split('-'); return `${+dd}. ${+m}. ${y}.`; };
    return `<h2>Što je novo</h2>
      <ul class="notes">${VER.NOTES.map(n => `<li><b>v${n.v}</b> <span class="muted">${dt(n.d)}</span><div>${esc(n.t)}</div></li>`).join('')}</ul>
      <button id="close" style="width:100%">Zatvori</button>`;
  }

  // skočni prozor nakon updatea: tko se vrati u aplikaciju nakon nove verzije, vidi što je novo
  const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  let seenVer = store.get('seenVer', null);
  if (seenVer == null && VER.VERSION) {
    // prvi put s ovom značajkom: tko je već igrao (ima spremljene postavke), vidi barem zadnju promjenu;
    // potpuno novi igrač ne dobiva popis promjena odmah na ulazu
    seenVer = HAD_DATA ? (VER.NOTES[1] ? VER.NOTES[1].v : '0.0.0') : VER.VERSION;
    store.set('seenVer', seenVer);
  }
  function newNotes() { return VER.VERSION && seenVer && verCmp(VER.VERSION, seenVer) > 0 ? VER.NOTES.filter(n => verCmp(n.v, seenVer) > 0) : []; }
  // skočni prozor samo za veće verzije (x.Y.0 ili X.0.0): popravci (x.y.Z) se vide u "Što je novo", ali ne iskaču.
  // seenVer se tada ne mijenja, pa kad stigne veća verzija, prozor pokaže i sitne promjene od zadnjeg posjeta.
  const minorOf = v => String(v).split('.').slice(0, 2).join('.');
  function popupDue() { return !!(VER.VERSION && seenVer && verCmp(minorOf(VER.VERSION), minorOf(seenVer)) > 0 && newNotes().length); }
  // ulaz preko linka sobe ili povratak u partiju: pričekaj da se vidi hoće li igrač ući u sobu
  let wnHold = false;
  function markSeen() { seenVer = VER.VERSION; store.set('seenVer', seenVer); }
  // prozor se pokaže tek u izborniku (ne usred partije ni preko drugog prozora)
  function maybeWhatsNew() {
    if (room) { wnHold = false; return; }
    if (wnHold || modal || skokRun || galebRun || zmijaRun || krizRun || farmaRun || !popupDue()) return;
    modal = 'whatsnew';
  }
  function whatsNewHtml() {
    const dt = d => { const [y, m, dd] = d.split('-'); return `${+dd}. ${+m}. ${y}.`; };
    const list = newNotes(), MAX = 8, shown = list.slice(0, MAX);
    return `<div class="whatsnew"><div class="wn-badge">🎉 Nova verzija</div>
      <h2>v${VER.VERSION}</h2>
      <p class="muted" style="text-align:center;margin:-4px 0 12px">${list.length > 1 ? `Od tvog zadnjeg posjeta ${(n => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `stigle su ${n} promjene` : `stiglo je ${n} promjena`)(list.length)}:` : 'Što je novo u ovoj verziji:'}</p>
      <ul class="notes">${shown.map(n => `<li><b>v${n.v}</b> <span class="muted">${dt(n.d)}</span><div>${esc(n.t)}</div></li>`).join('')}</ul>
      ${list.length > MAX ? `<p class="muted" style="text-align:center;margin:-6px 0 12px">…i još ${list.length - MAX} starijih promjena.</p>` : ''}
      <div class="row"><button class="ghost" id="wnAll">Sve promjene</button><button id="close">Super!</button></div></div>`;
  }

  function renderModal() {
    if (modal === 'whatsnew' && !popupDue()) modal = null;
    let el = document.getElementById('overlay');
    let html = '';
    const g = room && room.game;
    if (modal === 'rules') html = rulesHtml();
    else if (modal === 'settings') html = `<h2>Postavke</h2>
      ${room && !room.local && room.game ? '<p class="muted">U online igri bodovi se tijekom ruke ne prikazuju, po pravilima ih brojiš sam/a. Vidi se samo ukupni rezultat.</p>' : ''}
      <label class="chk"><input type="checkbox" id="sp" ${S.showPoints ? 'checked' : ''}> Prikaži bodove tijekom igre (protiv botova)</label>
      <label class="chk"><input type="checkbox" id="scm" ${S.showSt ? 'checked' : ''}> Prikaži broj pobjeda ispod avatara</label>
      <label class="chk"><input type="checkbox" id="snd" ${S.sound ? 'checked' : ''}> Zvukovi</label>
      <div class="row" style="margin-top:12px"><button class="ghost" id="rulesB">Pravila</button><button id="close">Zatvori</button></div>
      ${verLine()}`;
    else if (modal === 'notes') html = notesHtml();
    else if (modal === 'whatsnew') html = whatsNewHtml();
    else if (modal === 'sug') html = sugHtml();
    else if (modal === 'account') html = accountHtml();
    else if (modal === 'stats') html = statsHtml();
    else if (modal === 'profile') html = profileHtml();
    else if (modal === 'shop') html = shopHtml();
    else if (modal === 'history') html = acc.game ? gameLogHtml(acc.game) : historyHtml();
    else if (modal === 'friends') html = friendsHtml();
    else if (modal === 'live') html = liveHtml();
    else if (modal === 'avatar') {
      const tiles = Array.from({ length: AV.N }, (_, i) => `<button class="av-opt ${S.avatar === 'e' + i ? 'on' : ''}" data-av="e${i}" aria-label="Avatar ${i + 1}">${AV.face(i)}</button>`);
      if (S.avatarImg) tiles.unshift(`<button class="av-opt ${S.avatar === 'img' ? 'on' : ''}" data-av="img" aria-label="Moja slika"><img src="${esc(S.avatarImg)}" alt=""></button>`);
      html = `<h2>Odaberi avatar</h2>
        <div class="av-grid">${tiles.join('')}</div>
        <label class="upload ghost"><input type="file" id="avFile" accept="image/*" hidden>📷 ${S.avatarImg ? 'Učitaj drugu sliku' : 'Učitaj svoju sliku'}</label>
        <p class="muted" style="text-align:center;margin:8px 0 12px">Slika se izreže na kvadrat i smanji, pa je vide i ostali igrači u online igri.</p>
        <div class="row">${S.avatarImg ? '<button class="ghost" id="avDel">Ukloni sliku</button>' : ''}<button id="close">Gotovo</button></div>`;
    }
    else if (modal === 'last' && g && g.lastTrick) html = `<h2>Zadnji štih</h2>
      <div class="lasttrick">${g.lastTrick.cards.map(t => `<div style="text-align:center"><div class="card">${Art.face(t.card)}</div><div class="muted">${esc(g.players[t.p].name)}</div></div>`).join('')}</div>
      <p style="text-align:center">Nosi: <b>${esc(g.players[g.lastTrick.winner].name)}</b>${room.local ? ` (+${ptsText(g, g.lastTrick.points)})` : ''}${g.lastTrick.last ? ' · zadnji štih' : ''}</p>
      <button id="close" style="width:100%">Zatvori</button>`;
    else if (g && g.phase === 'over') html = g.kind === 'poker' ? pokerResultHtml() : g.kind === 'covjece' ? covjeceResultHtml() : g.kind === 'sah' ? (sahUI.hideRes === g ? '' : sahResultHtml()) : g.kind === 'niz' ? (sahUI.hideRes === g ? '' : nizResultHtml()) : g.kind === 'xo' ? (sahUI.hideRes === g ? '' : xoResultHtml()) : g.kind === 'ksp' ? (sahUI.hideRes === g ? '' : kspResultHtml()) : g.kind === 'kviz' ? kvizResultHtml() : g.kind === 'treseta' ? tresetaResultHtml() : resultHtml();
    else if (g && g.phase === 'hand') html = g.kind === 'poker' ? pokerHandHtml() : handEndHtml();
    if (!html) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'overlay'; el.className = 'overlay'; document.body.appendChild(el); }
    // ako se prozor iscrta ponovno dok se tipka (npr. stigne promjena popisa prijatelja), upisano ostaje
    const same = el.dataset.modal === String(modal);
    const keep = same ? [...el.querySelectorAll('input[id]:not([type=checkbox]):not([type=range]):not([type=file])')].map(i => [i.id, i.value]) : [];
    const focus = same && el.contains(document.activeElement) && document.activeElement.id;
    const scroll = same && el.querySelector('.modal') ? el.querySelector('.modal').scrollTop : 0;
    const pwOpen = same && el.querySelector('details.pw:not(.admin)[open]');
    const admOpen = same && el.querySelector('details.admin[open]');
    el.dataset.modal = String(modal);
    el.innerHTML = `<div class="modal">${html}</div>`;
    for (const [id, v] of keep) { const i = el.querySelector('#' + id); if (i && v) i.value = v; }
    if (pwOpen) { const d = el.querySelector('details.pw:not(.admin)'); if (d) d.open = true; }
    if (admOpen) { const d = el.querySelector('details.admin'); if (d) d.open = true; }
    if (scroll) el.querySelector('.modal').scrollTop = scroll;
    bindAccountModal(el, !!focus);
    if (modal === 'shop') bindShop(el);
    if (modal === 'sug') bindSug(el);
    if (modal === 'live') bindLive(el);
    if (focus) { const f = el.querySelector('#' + focus); if (f) f.focus(); }
    if (modal === 'whatsnew') {
      const wa = el.querySelector('#wnAll'); if (wa) wa.onclick = () => { markSeen(); modal = 'notes'; render(); };
    }
    const c = el.querySelector('#close'); if (c) c.onclick = () => { if (modal === 'whatsnew') markSeen(); modal = null; render(); };
    const sp = el.querySelector('#sp'); if (sp) sp.onchange = () => { S.showPoints = sp.checked; save(); render(); };
    const scm = el.querySelector('#scm'); if (scm) scm.onchange = () => { S.showSt = scm.checked; save(); render(); };
    const snd = el.querySelector('#snd'); if (snd) snd.onchange = () => { S.sound = snd.checked; save(); };
    const rb = el.querySelector('#rulesB'); if (rb) rb.onclick = () => { modal = 'rules'; render(); };
    bindNotes(el);
    el.querySelectorAll('[data-av]').forEach(b => b.onclick = () => { S.avatar = b.dataset.av; save(); render(); });
    const avFile = el.querySelector('#avFile');
    if (avFile) avFile.onchange = async () => {
      const f = avFile.files && avFile.files[0];
      if (!f) return;
      try { S.avatarImg = await AV.fromFile(f); S.avatar = 'img'; save(); toast('Slika postavljena'); }
      catch (e) { toast(e && e.message || 'Slika se ne može učitati.'); }
      render();
    };
    const avDel = el.querySelector('#avDel');
    if (avDel) avDel.onclick = () => { S.avatarImg = ''; if (S.avatar === 'img') S.avatar = 'e0'; save(); render(); };
    const nx = el.querySelector('#nextHand'); if (nx) nx.onclick = () => ctrl.next();
    const again = el.querySelector('#again'); if (again) again.onclick = () => { ctrl.rematch(); };
    const lobby = el.querySelector('#lobby'); if (lobby) lobby.onclick = () => ctrl.send({ type: 'toLobby' });
    const out = el.querySelector('#out'); if (out) out.onclick = leave;
    const sb = el.querySelector('#sahBoard'); if (sb) sb.onclick = () => { sahUI.hideRes = room && room.game; render(); };
    el.onclick = e => { if (e.target === el && modal) { if (modal === 'whatsnew') markSeen(); modal = null; render(); } };
  }

  const isWinRow = (res, s) => !res.draw && s.players.every(p => res.winners.includes(p));
  const forfeitNote = (g, res) => `<p class="forfeit">⏱ ${res.forfeit === g.you ? 'Nisi odigrao/la na vrijeme' : esc(g.players[res.forfeit].name) + ' nije odigrao/la na vrijeme'}, pa je partija gotova.</p>`;
  // naslov rezultata za gledatelja: tko je pobijedio
  const specWinTitle = (g, res) => esc(res.winners.map(p => g.players[p].name).join(' & ')) + (res.winners.length > 1 ? ' pobjeđuju' : ' pobjeđuje');
  function resultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const myTeam = E.teamOf(g.mode, me);
    const won = !res.draw && res.winners.includes(me);
    const title = res.draw ? 'Neriješeno!' : me < 0 ? specWinTitle(g, res) : won ? (g.mode === 4 ? 'Pobijedili ste!' : 'Pobijedio/la si!') : (g.mode === 4 ? 'Izgubili ste' : 'Izgubio/la si');
    const rows = res.scores.slice().sort((a, b) => g.low ? a.points - b.points : b.points - a.points).map(s => {
      const names = s.players.map(p => esc(g.players[p].name)).join(' & ');
      const mine = s.players.includes(me);
      return `<tr class="${isWinRow(res, s) ? 'win' : ''}"><td>${names}${mine ? ' (ti)' : ''}</td><td>${s.points}</td></tr>`;
    }).join('');
    const tally = g.mode === 4 ? (me < 0 ? `Ukupno partija (par A : par B): <b>${r.wins[0]} : ${r.wins[1]}</b>` : `Ukupno partija: <b>${r.wins[myTeam]} : ${r.wins[1 - myTeam]}</b>`) : 'Pobjede: ' + r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + r.wins[i]).join(' · ');
    const canRestart = r.local || r.host;
    const lowNote = res.forfeit != null ? forfeitNote(g, res) : !g.low ? '' : res.kapot
      ? `<p style="text-align:center"><b>Kapot!</b> ${esc(res.winners.map(p => g.players[p].name).join(' & '))} ${res.winners.length > 1 ? 'su pokupili' : 'je pokupio/la'} svih 120 bodova i pobjeđuje.</p>`
      : `<p class="muted" style="text-align:center">${LOW_NAME}: pobjeđuje tko ima manje bodova.</p>`;
    return `<div class="result-big">${title}</div>
      ${lowNote}
      <table class="scores">${rows}</table>
      ${r.tour ? '' : `<p class="muted" style="text-align:center">${tally}</p>`}
      ${tourTable(r)}${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px">${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }

  // ---------- trešeta: kraj ruke i kraj partije ----------
  function teamName(g, t, me) {
    const ps = E.teamOf(g.mode, me) === t;
    const names = (g.mode === 4 ? [t, t + 2] : [t]).map(p => esc(g.players[p].name)).join(' & ');
    return names + (ps ? (g.mode === 4 ? ' (vi)' : ' (ti)') : '');
  }
  function handEndHtml() {
    const r = room, g = r.game, me = g.you, hr = g.handResult;
    if (!hr) return '';
    const max = Math.max(...g.score), min = Math.min(...g.score);
    const tie = max >= g.target && g.score.filter(x => x === (g.low ? min : max)).length > 1;
    const ak = !g.low;
    const rows = hr.teams.map(t => `<tr>
        <td>${teamName(g, t.team, me)}${t.akuze.length ? `<div class="muted ak">${t.akuze.map(a => esc(a.text) + ' +' + a.pts).join(', ')}</div>` : ''}</td>
        <td>${T.fmt(t.cardBele)}</td><td>${t.last ? '+1' : ''}</td>${ak ? `<td>${t.akPts ? '+' + t.akPts : ''}</td>` : ''}<td><b>${t.points}</b>${t.kapot ? ' <span class="muted">kapot</span>' : ''}</td><td class="tot">${t.total}</td></tr>`).join('');
    const myReady = !r.local && (r.ready || []).includes(me);
    const humans = r.local ? 1 : r.seats.filter(s => s && !s.bot && s.connected).length;
    return `<h2>Kraj ${hr.handNo}. ruke</h2>
      <table class="scores hand-table"><tr class="th"><td></td><td>Karte</td><td>Zadnji</td>${ak ? '<td>Akuže</td>' : ''}<td>Ruka</td><td>Ukupno</td></tr>${rows}</table>
      <p class="muted" style="text-align:center">${hr.teams.some(t => t.kapot) ? '<b>Kapot!</b> Tko pokupi sve bodove dobije 0, a ostali po 11. ' : ''}${tie ? 'Izjednačeno – igra se još jedna ruka.' : g.low ? `${LOW_NAME}: kad netko dođe do ${g.target}, pobjeđuje tko ima najmanje.` : `Igra se do ${g.target} bodova.`} Bele (trećine) koje ne čine cijeli bod se ne broje.</p>
      ${me < 0 ? '<p class="muted" style="text-align:center">👁 Gledaš · sljedeća ruka počinje za nekoliko sekundi.</p>' : !myReady ? '<button id="nextHand" style="width:100%">Sljedeća ruka</button>' : `<p class="muted" style="text-align:center">Čeka se ostale (${(r.ready || []).length}/${humans})… Sljedeća ruka počinje za nekoliko sekundi.</p>`}`;
  }
  function tresetaResultHtml() {
    const r = room, g = r.game, res = g.result, me = g.you;
    const myTeam = E.teamOf(g.mode, me);
    const won = res.winners.includes(me);
    const title = me < 0 ? specWinTitle(g, res) : won ? (g.mode === 4 ? 'Pobijedili ste!' : 'Pobijedio/la si!') : (g.mode === 4 ? 'Izgubili ste' : 'Izgubio/la si');
    const rows = res.scores.slice().sort((a, b) => g.low ? a.points - b.points : b.points - a.points).map(s =>
      `<tr class="${isWinRow(res, s) ? 'win' : ''}"><td>${teamName(g, s.team, me)}</td><td>${s.points}</td></tr>`).join('');
    const n = res.scores.length;
    const head = res.scores.map(s => `<td>${g.mode === 4 ? (me < 0 ? (s.team ? 'Par B' : 'Par A') : s.team === myTeam ? 'Mi' : 'Vi') : esc(g.players[s.team].name.replace(/^Bot /, ''))}</td>`).join('');
    const hist = res.hands.map(h => `<tr><td>${h.handNo}.</td>${h.points.map((p, t) => `<td>${p} <span class="muted">(${h.score[t]})</span></td>`).join('')}</tr>`).join('');
    const tally = g.mode === 4 ? (me < 0 ? `Ukupno partija (par A : par B): <b>${r.wins[0]} : ${r.wins[1]}</b>` : `Ukupno partija: <b>${r.wins[myTeam]} : ${r.wins[1 - myTeam]}</b>`) : 'Pobjede: ' + r.seats.map((s, i) => esc(seatNm(r, i)) + ' ' + r.wins[i]).join(' · ');
    const canRestart = r.local || r.host;
    return `<div class="result-big">${title}</div>
      ${res.forfeit != null ? forfeitNote(g, res) : g.low ? `<p class="muted" style="text-align:center">${LOW_NAME}: pobjeđuje tko ima manje bodova.</p>` : ''}
      <table class="scores">${rows}</table>
      <details class="hist"><summary class="muted">Bodovi po rukama</summary>
        <table class="scores small"><tr class="th"><td>Ruka</td>${head}</tr>${hist}</table></details>
      ${r.tour ? '' : `<p class="muted" style="text-align:center">${tally}</p>`}
      ${tourTable(r)}${againHtml(r, canRestart)}
      <div class="row" style="margin-top:8px">${!r.local && r.host ? '<button class="ghost" id="lobby">Natrag u sobu</button>' : ''}<button class="ghost" id="out">Izlaz</button></div>`;
  }

  function tresetaRulesHtml() {
    return `<div class="rules"><h2>Pravila trešete</h2>
      <p>Igra se s 40 karata (kupe, dinari, špade, bate). <b>Nema briškule</b> (aduta). Jačina karata od najjače: <b>trica, dvica, as, kralj, konj, fanat</b>, pa 7, 6, 5, 4.</p>
      <ul>
        <li><b>Mora se odgovoriti na boju.</b> Tko nema boju, baca bilo koju kartu. Štih nosi najjača karta boje koja je prva bačena.</li>
        <li><b>Bodovi:</b> as vrijedi 1 bod, a trica, dvica, kralj, konj i fanat po ⅓ boda (jedna „bela”). Zadnji štih nosi još 1 bod. Na kraju ruke bele koje ne čine cijeli bod se ne broje, pa ruka vrijedi 11 bodova.</li>
        <li><b>Akuže</b> se prijavljuju same na početku ruke: <b>napolitana</b> (trica, dvica i as iste boje) 3 boda, <b>tri trice / dvice / asa</b> 3 boda, <b>sve četiri</b> 4 boda. Te karte svi vide.</li>
        <li>Igra se u više ruku <b>do 41 boda</b> (može i do 21 ili 31). Pobjeđuje tko prvi dođe do cilja na kraju ruke; ako su dvije strane izjednačene, igra se još jedna ruka.</li>
        <li><b>U parovima</b> (2 na 2) suigrači sjede nasuprot, svatko dobije 10 karata. Smiju se reći znakovi „Kucam” (uzmi najjačom), „Strišo” (imam još te boje) i „Volo” (to mi je zadnja te boje).</li>
        <li><b>U dvoje</b> svatko dobije 10 karata, a ostalih 20 su špil: nakon svakog štiha svatko vuče jednu kartu (prvi tko je nosio štih) i <b>pokaže je</b>, pa se te karte vide licem prema gore.</li>
        <li><b>U troje</b> se izbacuje četvorka dinara (39 karata), svatko dobije 13 i igra za sebe.</li>
        <li><b>Bez akužanja</b>: u trešeti se može isključiti akužanje, pa se broje samo bodovi iz karata.</li>
        <li><b>${LOW_NAME}</b> (trešeta „na manje”): iste karte i pravila, ali bez akuža, a cilj je skupiti što <b>manje</b> bodova. Tko u jednoj ruci pokupi sve bodove (<b>kapot</b>), dobije 0, a ostali po 11. Kad netko dođe do cilja (npr. 41), pobjeđuje tko ima najmanje bodova.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  function rulesHtml() {
    const rk = room ? room.kind : S.kind;
    if (rk === 'treseta') return tresetaRulesHtml();
    if (rk === 'poker') return pokerRulesHtml();
    if (rk === 'covjece') return covjeceRulesHtml();
    if (rk === 'sah') return sahRulesHtml();
    if (rk === 'niz') return nizRulesHtml();
    if (rk === 'xo') return xoRulesHtml();
    if (rk === 'ksp') return kspRulesHtml();
    if (rk === 'kviz') return kvizRulesHtml();
    if (rk === 'turnir') return `<div class="rules"><h2>Turnir</h2><p>${KIND_DESC.turnir}</p>
      <p>Na kraju pobjeđuje tko ima najviše bodova; ako je izjednačeno, odlučuje bolji plasman u zadnjoj igri (chi fa meno).</p>
      <p class="muted">Pravila pojedine igre vidiš tijekom te igre (⚙ → Pravila) ili kad u izborniku odabereš tu igru.</p>
      <button id="close" style="width:100%">Zatvori</button></div>`;
    return `<div class="rules"><h2>Pravila briškule</h2>
      <p>Igra se s 40 karata u četiri boje: <b>kupe, dinari, špade i bate</b>. Jačina karata od najjače: <b>as, trica, kralj, konj, fanat</b>, pa 7, 6, 5, 4, 2.</p>
      <p>Bodovi: as 11, trica 10, kralj 4, konj 3, fanat 2, ostale 0. Ukupno ima 120 bodova, a pobjeđuje tko skupi više od 60 (60:60 je neriješeno).</p>
      <ul>
        <li>Svaki igrač dobije 3 karte, a sljedeća karta se okrene i njezina boja je <b>briškula</b> (adut). Ta karta se vuče zadnja.</li>
        <li>Ne mora se odgovarati na boju. Štih nosi najjača briškula, a ako je nema, najjača karta boje koja je prva bačena.</li>
        <li>Tko nosi štih, prvi vuče novu kartu iz špila i prvi igra sljedeći štih.</li>
        <li><b>U troje</b> se izbacuje dvica dinara, pa je u igri 39 karata.</li>
        <li><b>${LOW_NAME}</b> („tko napravi manje”): igra se po istim pravilima, ali pobjeđuje tko skupi <b>manje</b> bodova (u troje onaj s najmanje). Tko pokupi <b>svih 120 bodova</b> (kapot), odmah pobjeđuje. Kad netko drugi nosi štih, baci mu asa ili tricu!</li>
        <li><b>U parovima</b> suigrači sjede nasuprot i bodovi im se zbrajaju. Smiju si davati znakove (gumbi „Imam briškulu”, „Karikaj!”… vidi ih samo suigrač), a kad se špil potroši, vidiš karte svog suigrača.</li>
      </ul>
      <button id="close" style="width:100%">Zatvori</button></div>`;
  }

  // ---------- pokretanje ----------
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!room) render(); });
  if (!window.BRK_OFFLINE && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  window.addEventListener('resize', () => { if (room && room.game) render(); });
  // aplikacija na mobitelu zna ostati otvorena danima: kad se vratiš u nju, provjeri ima li nova verzija.
  // Ako ima i nisi usred igre, osvježi stranicu (pa se kod veće verzije pokaže skočni prozor "Što je novo").
  let verCheckAt = Date.now();
  async function checkNewVersion() {
    if (window.BRK_OFFLINE || location.protocol === 'file:' || Date.now() - verCheckAt < 60000) return;
    verCheckAt = Date.now();
    try {
      const txt = await (await fetch('version.js', { cache: 'no-store' })).text();
      const m = txt.match(/v:\s*'(\d+\.\d+\.\d+)'/);
      if (!m || verCmp(m[1], VER.VERSION) <= 0) return;
      const a = document.activeElement;
      // Stancija se može osvježiti i dok je otvorena (stanje je na serveru), pa se nakon osvježavanja opet otvori
      if (room || modal || skokRun || galebRun || zmijaRun || krizRun || lobby.open || dm.with || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) return; // kasnije, kad bude mirno
      if (farmaRun) try { sessionStorage.setItem('brk_reopen', 'farma'); } catch { }
      try { if (sessionStorage.getItem('brk_reloadFor') === m[1]) return; sessionStorage.setItem('brk_reloadFor', m[1]); } catch { }
      // osvježi spremljene datoteke da se ne učita stara verzija iz predmemorije preglednika
      const files = [...document.scripts].map(x => x.getAttribute('src')).filter(Boolean).concat(['style.css', './']);
      await Promise.all(files.map(f => fetch(f, { cache: 'reload' }).catch(() => { })));
      location.reload();
    } catch { }
  }
  // i svakih 5 minuta (netko može dugo biti na istom ekranu, npr. u Stanciji)
  setInterval(() => { if (document.visibilityState === 'visible') checkNewVersion(); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkNewVersion(); else if (profTimer) flushProfile();
    // server zna je li stranica u pozadini: tada poruke i pozivi stižu i u Telegram
    if (net && net.ok) net.send({ type: 'vis', hidden: document.visibilityState === 'hidden' });
  });
  window.addEventListener('pagehide', () => { if (profTimer) flushProfile(); });

  const params = new URLSearchParams(location.search);
  const joinCode = params.get('soba');
  if (!window.BRK_OFFLINE && (joinCode || store.get('token', null))) { wnHold = true; setTimeout(() => { if (wnHold) { wnHold = false; render(); } }, joinCode ? 4000 : 1500); }
  if (!window.BRK_OFFLINE) {
    // poveznica ?soba=KOD: u sobu se ulazi čim je igrač prijavljen (odmah ili nakon prijave/registracije)
    if (joinCode) gate.join = joinCode.toUpperCase().slice(0, 8);
    // poveznica ?dm=KORISNIK (iz Telegram obavijesti): nakon prijave otvori razgovor
    const dmWith = params.get('dm');
    if (dmWith) { gate.dm = dmWith.trim().toLowerCase().slice(0, 20); try { history.replaceState(null, '', location.pathname); } catch { } }
    // poveznica ?igra=farma (Telegram obavijest Stancije): nakon prijave otvori imanje
    if (params.get('igra') === 'farma') { gate.farma = true; try { history.replaceState(null, '', location.pathname); } catch { } }
    // osvježeno zbog nove verzije dok je Stancija bila otvorena: otvori je opet
    try { if (sessionStorage.getItem('brk_reopen') === 'farma') { sessionStorage.removeItem('brk_reopen'); gate.farma = true; } } catch { }
    // ponovno spajanje u igru koja je u tijeku (npr. nakon osvježavanja): server vrati sobu nakon provjere prijave
    if (store.get('token', null) && store.get('auth', null)) ctrl = getNet();
    getNet(); // veza treba i za ekran prijave
    if (gate.wait) setTimeout(() => { if (gate.wait) { gate.wait = false; render(); } }, 6000);
  }
  render();
  window.__brk = { get room() { return room; }, get ctrl() { return ctrl; }, acc };
})();
