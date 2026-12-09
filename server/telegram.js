/* Telegram bot: poruke prijatelja i pozivi na partiju stižu u Telegram, a na poruku se može odgovoriti iz Telegrama.
 *
 * Uključuje se samo ako na serveru postoji TELEGRAM_BOT_TOKEN (token od @BotFathera). Bez njega ništa od ovoga ne radi
 * i igra izgleda kao prije.
 *  - APP_URL (zadano https://games.bottilabs.com) – adresa stranice; na nju Telegram šalje poruke (webhook /api/telegram)
 *    i na nju vode gumbi u obavijestima.
 *  - TELEGRAM_WEBHOOK=off – ne postavljaj webhook kod pokretanja (npr. lokalni rad s pravim botom).
 *  - TELEGRAM_API – adresa Telegram API-ja (samo za testove).
 * Tajna za webhook izvodi se iz tokena (Telegram je šalje u zaglavlju), pa je ne treba posebno postavljati.
 *
 * Povezivanje: u "Moj račun" klijent zatraži jednokratni kod (vrijedi 15 min) i otvori t.me/<bot>?start=<kod>;
 * bot dobije "/start <kod>" i spremi chat uz račun (u.tg). Na računu: tg = { chat, name, dm, inv, at, map, last }
 *   map  = { id Telegram poruke: id prijatelja } – na koju obavijest je igrač odgovorio (zadnjih MAP_KEEP)
 *   last = id prijatelja od kojeg je stigla zadnja poruka (odgovor bez "Reply" ide njemu)
 *   rep  = false: admin je isključio satni izvještaj (/izvjestaj off), vidi server/report.js
 */
'use strict';
const crypto = require('crypto');

const CODE_TTL = 15 * 60 * 1000, MAP_KEEP = 40, TEXT_MAX = 500;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * hooks: {
 *   acc        – računi (server/accounts.js)
 *   sendDm(u, fid, text) -> { error } | { friend }   – pošalji direktnu poruku kao da je napisana na stranici
 *   changed(uid)        – račun se promijenio (osvježi ga na stranici)
 *   isAdmin(u)          – (neobavezno) admin aplikacije: smije /izvjestaj
 *   report()            – (neobavezno) tekst izvještaja za trenutni sat
 * }
 */
function create(hooks, env) {
  env = env || process.env;
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const api = String(env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');
  const app = String(env.APP_URL || 'https://games.bottilabs.com').replace(/\/+$/, '');
  const ACC = hooks.acc;
  const on = /^\d+:[\w-]{20,}$/.test(token) || (!!token && !!env.TELEGRAM_API);
  const secret = on ? crypto.createHash('sha256').update('brk-tg:' + token).digest('hex').slice(0, 48) : '';
  let botName = String(env.TELEGRAM_BOT_NAME || '').replace(/^@/, '');
  const codes = new Map(); // kod -> { uid, t }
  const seenUpd = [];      // zadnji update_id-jevi (Telegram ponavlja ako server kasni s odgovorom, npr. kod buđenja)
  let byChat = null;       // chat id -> uid (gradi se po potrebi)

  async function call(method, params) {
    if (!on) return null;
    try {
      const res = await fetch(`${api}/bot${token}/${method}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params || {}),
        signal: AbortSignal.timeout(10000),
      });
      const j = await res.json().catch(() => null);
      if (!j || !j.ok) { console.error('telegram ' + method + ':', j ? j.description : res.status); return null; }
      return j.result;
    } catch (e) { console.error('telegram ' + method + ':', e.message); return null; }
  }
  const say = (chat, text, extra) => call('sendMessage', Object.assign({ chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, extra || {}));
  const button = (text, url) => ({ reply_markup: { inline_keyboard: [[{ text, url }]] } });

  function chatIndex() {
    if (byChat) return byChat;
    byChat = new Map();
    const docs = ACC.docs ? ACC.docs() : [];
    for (const u of docs) if (u.tg && u.tg.chat) byChat.set(String(u.tg.chat), u.id);
    return byChat;
  }
  const userByChat = chat => { const id = chatIndex().get(String(chat)); const u = id && ACC.user(id); return u && u.tg && String(u.tg.chat) === String(chat) ? u : null; };

  async function init() {
    if (!on) return;
    const me = await call('getMe');
    if (me && me.username) botName = me.username;
    if (String(env.TELEGRAM_WEBHOOK || '').toLowerCase() === 'off') return;
    const ok = await call('setWebhook', { url: app + '/api/telegram', secret_token: secret, allowed_updates: ['message'], max_connections: 5 });
    if (ok) console.log('telegram: bot @' + (botName || '?') + ', webhook ' + app + '/api/telegram');
    await call('setMyCommands', { commands: [
      { command: 'start', description: 'Poveži račun' },
      { command: 'pomoc', description: 'Kako ovo radi' },
      { command: 'odspoji', description: 'Odspoji Telegram od računa' },
    ] });
  }

  /** stanje za "Moj račun" (null ako Telegram nije uključen na serveru) */
  function view(u) {
    if (!on) return null;
    const t = u.tg;
    return t && t.chat ? { avail: true, on: true, name: t.name || '', dm: t.dm !== false, inv: t.inv !== false, fm: t.fm !== false } : { avail: true, on: false, bot: botName };
  }
  /** jednokratna poveznica za povezivanje računa */
  function linkFor(u) {
    if (!on) return null;
    const now = Date.now();
    for (const [k, c] of codes) if (now - c.t > CODE_TTL || c.uid === u.id) codes.delete(k);
    const code = crypto.randomBytes(12).toString('base64url');
    codes.set(code, { uid: u.id, t: now });
    return { url: 'https://t.me/' + (botName || 'bot') + '?start=' + code, bot: botName };
  }
  function unlink(u, why) {
    if (!u.tg) return false;
    if (byChat) byChat.delete(String(u.tg.chat));
    const chat = u.tg.chat;
    delete u.tg; ACC.save(u);
    hooks.changed(u.id);
    if (why) say(chat, why);
    return true;
  }
  function settings(u, o) {
    if (!u.tg) return false;
    if ('dm' in o) u.tg.dm = !!o.dm;
    if ('inv' in o) u.tg.inv = !!o.inv;
    if ('fm' in o) u.tg.fm = !!o.fm;
    ACC.save(u); hooks.changed(u.id);
    return true;
  }
  const canDm = u => on && !!(u && u.tg && u.tg.chat && u.tg.dm !== false);
  const canInvite = u => on && !!(u && u.tg && u.tg.chat && u.tg.inv !== false);
  const canFarm = u => on && !!(u && u.tg && u.tg.chat && u.tg.fm !== false);

  // zapamti na koju obavijest se odgovara kome
  function remember(u, msgId, fid) {
    const cur = ACC.user(u.id);
    if (!cur || !cur.tg) return;
    const map = cur.tg.map || (cur.tg.map = {});
    map[msgId] = fid;
    const ks = Object.keys(map);
    if (ks.length > MAP_KEEP) ks.sort((a, b) => a - b).slice(0, ks.length - MAP_KEEP).forEach(k => delete map[k]);
    cur.tg.last = fid;
    ACC.save(cur);
  }

  /** poruka prijatelja: to (primatelj), from (pošiljatelj), text */
  async function notifyDm(to, from, text) {
    if (!canDm(to)) return false;
    const who = from.name || from.uname;
    const body = `💬 <b>${esc(who)}</b>${from.name && from.name !== from.uname ? ` <i>(${esc(from.uname)})</i>` : ''}\n${esc(text)}\n\n<i>↩️ Odgovori na ovu poruku (Reply) i odgovor stiže na stranicu.</i>`;
    const r = await say(to.tg.chat, body, button('Otvori razgovor', app + '/?dm=' + encodeURIComponent(from.uname)));
    if (r && r.message_id) remember(to, r.message_id, from.id);
    return !!r;
  }
  /** poziv na partiju: what = npr. "Briškula · Parovi" */
  async function notifyInvite(to, from, code, what) {
    if (!canInvite(to)) return false;
    const body = `🎮 <b>${esc(from.name || from.uname)}</b> te zove na partiju!\n${esc(what)} · soba <b>${esc(code)}</b>`;
    const r = await say(to.tg.chat, body, button('Uđi u sobu', app + '/?soba=' + encodeURIComponent(code)));
    if (r && r.message_id) remember(to, r.message_id, from.id);
    return !!r;
  }

  /** Stancija: nešto je gotovo za skupljanje (html već složen) */
  async function notifyFarm(u, html) {
    if (!canFarm(u)) return false;
    return !!(await say(u.tg.chat, html + '\n\n<i>Ove obavijesti isključuješ u Moj račun → Telegram.</i>', button('🌾 Otvori Stanciju', app + '/?igra=farma')));
  }
  /** poruka adminu (satni izvještaj); false ako Telegram nije povezan */
  async function sendTo(u, html) {
    if (!on || !u || !u.tg || !u.tg.chat) return false;
    return !!(await say(u.tg.chat, html));
  }
  const isAdmin = u => !!(u && hooks.isAdmin && hooks.isAdmin(u));

  const HELP = 'Ovaj bot ti javlja <b>poruke prijatelja</b>, <b>pozive na partiju</b> i <b>kad je nešto gotovo na Stanciji</b> s <b>Shuffle</b> (' + esc(app.replace(/^https?:\/\//, '')) + ') kad nisi na stranici.\n\n'
    + '↩️ Na poruku prijatelja odgovori s <b>Reply</b> i odgovor mu stiže na stranicu. Ako samo napišeš poruku, ide onome tko ti je zadnji pisao.\n\n'
    + 'Obavijesti uključuješ i isključuješ na stranici u <b>Moj račun → Telegram</b>. Naredba /odspoji odspaja ovaj chat od računa.';

  /** popis svih računa za admina (/korisnici), od najstarijeg; dijeli se u više poruka zbog Telegramova ograničenja */
  function userList() {
    const day = t => { try { return new Date(t).toLocaleDateString('hr-HR', { timeZone: 'Europe/Zagreb', day: 'numeric', month: 'numeric', year: 'numeric' }).replace(/\s/g, ''); } catch { return new Date(t).toISOString().slice(0, 10); } };
    const all = ACC.docs().slice().sort((a, b) => (a.created || 0) - (b.created || 0) || a.id - b.id);
    const lines = all.map((x, i) => (i + 1) + '. <b>' + esc(x.uname) + '</b>' + (x.name && x.name !== x.uname ? ' (' + esc(x.name) + ')' : '')
      + (x.created ? ' · od ' + day(x.created) : '') + (x.seen ? ' · zadnji put ' + day(x.seen) : ''));
    const parts = ['👥 <b>Svi korisnici: ' + all.length + '</b>'];
    for (const l of lines) {
      if (parts[parts.length - 1].length + l.length + 1 < 3900) parts[parts.length - 1] += '\n' + l;
      else parts.push(l);
    }
    return parts;
  }

  async function onMessage(m) {
    if (!m || !m.chat || m.chat.type !== 'private' || !m.from || m.from.is_bot) return;
    const chat = m.chat.id;
    const text = typeof m.text === 'string' ? m.text.trim() : '';
    const cmd = /^\/(\w+)(?:@\w+)?(?:\s+(.*))?$/s.exec(text);
    if (cmd) {
      const c = cmd[1].toLowerCase(), arg = (cmd[2] || '').trim();
      if (c === 'start' && arg) {
        const k = codes.get(arg);
        codes.delete(arg);
        const u = k && Date.now() - k.t < CODE_TTL ? ACC.user(k.uid) : null;
        if (!u) return say(chat, 'Ova poveznica je istekla. Na stranici otvori <b>Moj račun → Poveži Telegram</b> i pokušaj ponovno.', button('Otvori Shuffle', app + '/'));
        const prev = userByChat(chat);
        if (prev && prev.id !== u.id) unlink(prev);
        if (u.tg && u.tg.chat && String(u.tg.chat) !== String(chat)) { chatIndex().delete(String(u.tg.chat)); say(u.tg.chat, 'Tvoj račun <b>' + esc(u.uname) + '</b> sada je povezan s drugim Telegramom, pa ovdje više ne stižu obavijesti.'); }
        u.tg = { chat, name: m.from.username ? '@' + m.from.username : (m.from.first_name || '').slice(0, 40), dm: true, inv: true, at: Date.now() };
        ACC.save(u);
        chatIndex().set(String(chat), u.id);
        hooks.changed(u.id);
        return say(chat, `✅ Povezano s računom <b>${esc(u.uname)}</b>!\n\n` + HELP);
      }
      if (c === 'start' || c === 'pomoc' || c === 'help') {
        const u = userByChat(chat);
        if (!u) return say(chat, 'Bok! Da bi ti ovdje stizale poruke i pozivi, poveži račun: na stranici otvori <b>Moj račun → Poveži Telegram</b>.\n\n' + HELP, button('Otvori Shuffle', app + '/'));
        return say(chat, `Povezan si s računom <b>${esc(u.uname)}</b>.\n\n` + HELP + (isAdmin(u) && hooks.report ? '\n\n🛠 Admin: /izvjestaj pokaže trenutni sat, /izvjestaj off | on gasi i pali satni izvještaj. /korisnici ispiše sve račune. /novi off | on gasi i pali obavijest o svakom novom korisniku.' : ''));
      }
      if (c === 'odspoji' || c === 'stop') {
        const u = userByChat(chat);
        if (!u) return say(chat, 'Ovaj chat nije povezan ni s jednim računom.');
        return unlink(u, 'Telegram je odspojen od računa <b>' + esc(u.uname) + '</b>. Više ti ovdje neće stizati obavijesti. Ponovno ga povežeš u Moj račun → Poveži Telegram.');
      }
      if (c === 'izvjestaj' || c === 'izvještaj') {
        const u = userByChat(chat);
        if (!isAdmin(u) || !hooks.report) return say(chat, 'Ne znam tu naredbu. /pomoc');
        const a = arg.toLowerCase();
        if (a === 'off' || a === 'on') {
          if (a === 'off') u.tg.rep = false; else delete u.tg.rep;
          ACC.save(u);
          return say(chat, a === 'off' ? '🔕 Satni izvještaj je isključen. Uključuješ ga s /izvjestaj on' : '🔔 Satni izvještaj je uključen: stiže na početku svakog sata u kojem je netko bio na stranici.');
        }
        return say(chat, hooks.report() + '\n\n<i>Satni izvještaj je ' + (u.tg.rep === false ? 'isključen (/izvjestaj on)' : 'uključen (/izvjestaj off za isključiti)') + '.</i>');
      }
      if (c === 'novi') {
        const u = userByChat(chat);
        if (!isAdmin(u)) return say(chat, 'Ne znam tu naredbu. /pomoc');
        const a = arg.toLowerCase();
        if (a === 'off') { u.tg.nov = false; ACC.save(u); return say(chat, '🔕 Obavijesti o novim korisnicima su isključene. Uključuješ ih s /novi on'); }
        if (a === 'on') { delete u.tg.nov; ACC.save(u); }
        return say(chat, '🔔 Obavijesti o novim korisnicima su ' + (u.tg.nov === false ? 'isključene (/novi on).' : 'uključene: čim se netko registrira, stiže poruka (/novi off za isključiti).'));
      }
      if (c === 'korisnici') {
        const u = userByChat(chat);
        if (!isAdmin(u)) return say(chat, 'Ne znam tu naredbu. /pomoc');
        for (const p of userList()) await say(chat, p);
        return;
      }
      return say(chat, 'Ne znam tu naredbu. /pomoc');
    }
    const u = userByChat(chat);
    if (!u) return say(chat, 'Prvo poveži račun: na stranici otvori <b>Moj račun → Poveži Telegram</b>.', button('Otvori Shuffle', app + '/'));
    if (!text) return say(chat, 'Za sad mogu proslijediti samo tekst.');
    const rt = m.reply_to_message && m.reply_to_message.message_id;
    const map = u.tg.map || {};
    const fid = rt ? map[rt] : u.tg.last;
    if (rt && !fid) return say(chat, 'Ne znam kome je to. Odgovori (Reply) na poruku prijatelja koju ti je bot poslao.');
    if (!fid) return say(chat, 'Odgovori (Reply) na poruku prijatelja koju ti je bot poslao, pa mu odgovor stiže na stranicu.');
    const res = hooks.sendDm(u, fid, text.slice(0, TEXT_MAX));
    if (res.error) return say(chat, esc(res.error));
    u.tg.last = fid; ACC.save(u);
    const f = res.friend;
    // odgovor na obavijest: samo 👍 na poruci; inače se kaže kome je otišla
    if (rt && await call('setMessageReaction', { chat_id: chat, message_id: m.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] })) return;
    return say(chat, '✓ Poslano: <b>' + esc(f.name || f.uname) + '</b>');
  }

  /** HTTP: POST /api/telegram (webhook) */
  function handle(req, res) {
    const end = code => { res.writeHead(code, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end(); };
    if (!on || req.method !== 'POST') return end(404);
    const got = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
    const want = Buffer.from(secret);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return end(401);
    let b = '';
    req.on('data', ch => { b += ch; if (b.length > 100000) req.destroy(); });
    req.on('end', () => {
      let upd; try { upd = JSON.parse(b); } catch { return end(400); }
      end(200); // odmah, da Telegram ne ponavlja; obrada ide nakon toga
      if (!upd || seenUpd.includes(upd.update_id)) return;
      seenUpd.push(upd.update_id); if (seenUpd.length > 200) seenUpd.shift();
      // nakon buđenja servera baza možda još nije učitana
      Promise.resolve(ACC.ready).then(() => onMessage(upd.message)).catch(e => console.error('telegram:', e.message));
    });
  }

  return { on, init, view, linkFor, unlink, settings, canDm, canInvite, notifyDm, notifyInvite, notifyFarm, canFarm, sendTo, handle, get bot() { return botName; }, secret };
}

module.exports = { create };
