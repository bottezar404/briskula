/* Satni izvještaj za admine u Telegram: koliko je bilo aktivnih igrača, novih računa, koliko su vremena proveli
 * na stranici i koliko su partija odigrali. Izvještaj ide adminima (ADMINS) koji su povezali Telegram
 * (Moj račun → Poveži Telegram); u Telegramu ga gase/pale s /izvjestaj off | on, a /izvjestaj pokaže trenutni sat.
 * Sati bez ikakve aktivnosti se preskaču (ništa se ne šalje).
 *
 * Render (besplatni plan) uspava server nakon ~15 min bez prometa, pa sat u kojem je server zaspao ne bi stigao
 * na vrijeme. Zato se brojke pišu u bazu (zapis `rep`), a nakon buđenja server pošalje sve propuštene sate.
 * Da izvještaj stigne točno na početku sata, dovoljno je izvana svaki sat otvoriti /health (npr. cron-job.org).
 *
 * Zapis u pohrani:
 *   rep { sent: zadnji poslani sat, h: { <sat>: { u: { uid: ms na stranici }, n: [uid novih računa],
 *                                                g: { vrsta igre: broj partija po igraču }, gt: ms u partijama } } }
 *   <sat> = Math.floor(vrijeme / 1 h) (UTC, pa nema problema s ljetnim vremenom); čuva se zadnjih KEEP_H sati.
 */
'use strict';

const HOUR = 3600e3, TICK = 15000, KEEP_H = 48, TOP_N = 12;
const GAME_NAMES = {
  briskula: 'Briškula', briskula_meno: 'Briškula (Chi fa meno)', treseta: 'Trešeta', treseta_meno: 'Trešeta (Chi fa meno)',
  poker: 'Poker', turnir: 'Turnir', covjece: 'Čovječe', kviz: 'Kviz', sah: 'Šah', niz: 'Četiri u nizu', xo: 'Križić-kružić', ksp: 'Kamen, škare, papir', skok: 'Skakavac', galeb: 'Galeb', zmija: 'Zmija', krizaljka: 'Križaljka',
};
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hourOf = t => Math.floor(t / HOUR);

/** trajanje: "45 min", "2 h 15 min", "< 1 min" */
function dur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return ms > 0 ? '< 1 min' : '0 min';
  const h = Math.floor(m / 60);
  return h ? h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';
}
/** naslov sata po hrvatskom vremenu, npr. "3.12. 14:00–15:00" */
function hourTitle(h) {
  const f = t => { try { return new Date(t).toLocaleTimeString('hr-HR', { timeZone: 'Europe/Zagreb', hour: '2-digit', minute: '2-digit', hour12: false }); } catch { return new Date(t).toISOString().slice(11, 16); } };
  let day;
  try { const p = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Zagreb', day: 'numeric', month: 'numeric' }).formatToParts(new Date(h * HOUR)); day = p.find(x => x.type === 'day').value + '.' + p.find(x => x.type === 'month').value + '.'; }
  catch { const d = new Date(h * HOUR); day = d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.'; }
  return day + ' ' + f(h * HOUR) + '–' + f((h + 1) * HOUR);
}

/**
 * hooks: {
 *   store                 – pohrana (server/store.js)
 *   acc                   – računi (user(id))
 *   visible() -> [uid]    – prijavljeni koji upravo imaju otvorenu stranicu (nije u pozadini)
 *   admins() -> [user]    – admini aplikacije
 *   send(u, html) -> Promise<bool>   – pošalji poruku u Telegram (false ako nije povezan)
 *   now()                 – (testovi) trenutno vrijeme
 * }
 */
function create(hooks) {
  const store = hooks.store, ACC = hooks.acc;
  const now = hooks.now || Date.now;
  let last = 0, timer = null, ticker = null, started = false, sending = null;

  const doc = () => { let d = store.get('rep'); if (!d) { d = { sent: hourOf(now()) - 1, h: {} }; store.put('rep', d); } return d; };
  const bucket = (d, h) => d.h[h] || (d.h[h] = { u: {}, n: [], g: {}, gt: 0 });
  const ready = () => !hooks.isReady || hooks.isReady();

  /** zbroji vrijeme na stranici od zadnjeg poziva (najviše 2 × TICK, da se san servera ne broji) */
  function tick() {
    if (!ready()) return;
    const t = now();
    const dt = last ? Math.max(0, Math.min(t - last, 2 * TICK)) : 0;
    last = t;
    const ids = [...new Set(hooks.visible())];
    if (!ids.length) return;
    const d = doc(), b = bucket(d, hourOf(t));
    for (const id of ids) b.u[id] = (b.u[id] || 0) + dt;
    store.put('rep', d);
  }
  /** igrač je bio na stranici (i kad je samo nakratko otvorio) */
  function seen(uid) {
    if (!uid || !ready()) return;
    const d = doc(), b = bucket(d, hourOf(now()));
    if (!(uid in b.u)) { b.u[uid] = 0; store.put('rep', d); }
  }
  function registered(uid) {
    if (!uid || !ready()) return;
    const d = doc(), b = bucket(d, hourOf(now()));
    if (!b.n.includes(uid)) b.n.push(uid);
    if (!(uid in b.u)) b.u[uid] = 0;
    store.put('rep', d);
    notifyNew(uid);
  }
  /** odmah javi adminima da se netko registrirao (u Telegramu se gasi/pali s /novi off | on) */
  function notifyNew(uid) {
    const u = ACC.user(+uid);
    if (!u) return;
    const total = ACC.docs ? ACC.docs().length : 0;
    const html = '🆕 <b>Novi korisnik:</b> ' + esc(nameOf(uid)) + (total ? '\n👥 Ukupno računa: <b>' + total + '</b>' : '');
    for (const a of hooks.admins()) {
      if (!a || a.id === u.id || !a.tg || !a.tg.chat || a.tg.nov === false) continue;
      Promise.resolve(hooks.send(a, html)).catch(e => console.error('izvještaj (novi):', e.message));
    }
  }
  /** odigrana partija (zove se jednom za svakog igrača), ms = trajanje */
  function game(key, ms) {
    if (!ready()) return;
    const d = doc(), b = bucket(d, hourOf(now()));
    b.g[key] = (b.g[key] || 0) + 1;
    if (ms > 0) b.gt += Math.min(ms, 3 * HOUR);
    store.put('rep', d);
  }

  const nameOf = id => { const u = ACC.user(+id); return u ? u.name && u.name !== u.uname ? u.name + ' (' + u.uname + ')' : u.uname : '#' + id; };
  const active = b => !!b && (Object.keys(b.u).length > 0 || b.n.length > 0 || Object.keys(b.g).length > 0);

  /** tekst za jedan sat (HTML za Telegram) */
  function text(h, b, partial) {
    const ids = Object.keys(b.u), tot = ids.reduce((s, id) => s + b.u[id], 0);
    const lines = ['📊 <b>Shuffle · ' + esc(hourTitle(h)) + '</b>' + (partial ? ' <i>(do sad)</i>' : '')];
    lines.push('👥 Aktivni igrači: <b>' + ids.length + '</b>');
    lines.push('🆕 Novi računi: <b>' + b.n.length + '</b>' + (b.n.length ? ' (' + b.n.map(id => esc(nameOf(id))).join(', ') + ')' : ''));
    if (ids.length) lines.push('⏱ Na stranici: <b>' + dur(tot) + '</b> ukupno · prosjek <b>' + dur(tot / ids.length) + '</b> po igraču');
    const gs = Object.entries(b.g).sort((x, y) => y[1] - x[1]);
    const gn = gs.reduce((s, x) => s + x[1], 0);
    if (gn) lines.push('🎮 Partije (po igraču): <b>' + gn + '</b> (' + gs.map(([k, n]) => esc(GAME_NAMES[k] || k) + ' ' + n).join(' · ') + ')' + (b.gt > 0 ? ', u igri ' + dur(b.gt) : ''));
    if (ids.length) {
      const top = ids.sort((x, y) => b.u[y] - b.u[x]);
      lines.push('🧑 ' + top.slice(0, TOP_N).map(id => esc(nameOf(id)) + ' ' + dur(b.u[id])).join(' · ') + (top.length > TOP_N ? ' · +' + (top.length - TOP_N) : ''));
    }
    return lines.join('\n');
  }

  const recipients = () => hooks.admins().filter(u => u && u.tg && u.tg.chat && u.tg.rep !== false);

  /** pošalji sve završene sate koji još nisu poslani (sati bez aktivnosti se preskaču) */
  async function flushHours() {
    if (!ready()) return 0;
    if (sending) return sending;
    sending = (async () => {
      tick();
      const d = doc(), cur = hourOf(now());
      const due = [];
      for (let h = Math.max(d.sent + 1, cur - KEEP_H); h < cur; h++) if (active(d.h[h])) due.push(h);
      d.sent = cur - 1;
      for (const k in d.h) if (+k < cur - KEEP_H) delete d.h[k];
      store.put('rep', d);
      if (!due.length) return 0;
      // više propuštenih sati (npr. server je spavao) ide u jednu poruku, ali ne dulju od Telegramova ograničenja
      const parts = [];
      for (const h of due) {
        const t = text(h, d.h[h]);
        if (parts.length && parts[parts.length - 1].length + t.length + 2 < 3900) parts[parts.length - 1] += '\n\n' + t;
        else parts.push(t);
      }
      for (const u of recipients()) for (const p of parts) await hooks.send(u, p);
      return due.length;
    })().finally(() => { sending = null; });
    return sending;
  }

  /** trenutni sat do sad (za naredbu /izvjestaj) */
  function current() {
    tick();
    const h = hourOf(now()), d = doc(), b = d.h[h];
    if (active(b)) return text(h, b, true);
    return '📊 <b>Shuffle · ' + esc(hourTitle(h)) + '</b>\nOvaj sat još nitko nije bio na stranici.';
  }

  function schedule() {
    clearTimeout(timer);
    const t = now(), next = (hourOf(t) + 1) * HOUR + 5000; // 5 s iza punog sata
    timer = setTimeout(() => { flushHours().catch(e => console.error('izvještaj:', e.message)).finally(schedule); }, Math.max(1000, next - t));
    timer.unref && timer.unref();
  }
  /** pokreni (nakon što se baza učita): pošalji propušteno i zakaži sljedeći sat */
  function start() {
    if (started) return;
    started = true;
    last = now();
    ticker = setInterval(tick, TICK);
    ticker.unref && ticker.unref();
    flushHours().catch(e => console.error('izvještaj:', e.message));
    schedule();
  }
  function stop() { clearTimeout(timer); clearInterval(ticker); started = false; }

  return { tick, seen, registered, game, flushHours, current, start, stop, text, _hourOf: hourOf };
}

module.exports = { create, dur, hourTitle };
