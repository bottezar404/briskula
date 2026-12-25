/* Stancija – sučelje igre imanja (crta se preko cijelog ekrana).
 * FarmaUI.open(host, opts) → { msg(m), close() }
 *  opts: { send(msg), onExit(), toast(t), beep(f, d), sound, friends() → [{ id, name, av }], avatar(who, cls) → html, myName }
 * Sve radnje idu na server (poruke farma*), a prikaz se osvježava iz njegovih odgovora.
 */
(function () {
  'use strict';
  const F = window.Farma;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = F.ITEMS;
  const LS_SEED = 'brk_fmSeed';
  // kupci za narudžbe (izmišljeni, s našeg mora)
  const BUYERS = [['Teta Mare', '👵'], ['Barba Šime', '👴'], ['Konoba Lanterna', '🏮'], ['Hotel Lungomare', '🏨'], ['Pekara Bura', '🥖'], ['Kuharica Jele', '👩‍🍳'], ['Ribar Tonći', '🎣'], ['Pazar u gradu', '🧺'], ['Fešta u selu', '🎉'], ['Škola na Rivi', '🏫'], ['Kafić Pjaca', '☕'], ['Obitelj Vidović', '🏡']];
  const fmtLeft = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60);
    if (m < 60) return m + ':' + String(s % 60).padStart(2, '0');
    const h = Math.floor(m / 60);
    return h + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  };
  const fmtDur = min => min % 1 && min < 60 ? (Math.floor(min) ? Math.floor(min) + ' min ' : '') + Math.round((min % 1) * 60) + ' s' : min < 60 ? min + ' min' : (min % 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min / 60 + ' h');
  const num = n => Math.round(+n || 0).toLocaleString('hr-HR');
  const gotTxt = got => Object.keys(got || {}).map(it => `+${got[it]} ${I[it] ? I[it].e : ''}`).join('  ');

  function open(host, opts) {
    let f = null, off = 0, closed = false, tab = 'imanje', sheet = null, visit = null, fr = null, top = null, busy = 0, arm = null, battle = null, today = null;
    let seed = (() => { try { return localStorage.getItem(LS_SEED) || 'psenica'; } catch { return 'psenica'; } })();
    const nowS = () => Date.now() + off;
    document.body.classList.add('fm-on');
    const wrap = document.createElement('div');
    wrap.className = 'fm';
    wrap.innerHTML = `<div class="fm-top"></div><div class="fm-main"><div class="fm-world hid"><div class="fm-wtb"></div><div class="fm-wbar hid"></div></div><div class="fm-body"><p class="muted fm-load">Učitavanje imanja…</p></div></div><nav class="fm-tabs"></nav><div class="fm-sheet hid"></div><div class="fm-fx"></div>`;
    host.appendChild(wrap);
    const $ = s => wrap.querySelector(s);
    const body = $('.fm-body');
    // v2.36.2 (Ivan: "sve treperi"): svaki odgovor servera crtao je cijeli zaslon iznova, pa su gumbi bljeskali,
    // a donji izbornik ponovno "ulijetao". Sad se dio zaslona mijenja samo kad mu se HTML stvarno promijeni.
    const nativeHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    for (const el of [$('.fm-top'), $('.fm-tabs'), $('.fm-wtb'), $('.fm-wbar'), body, $('.fm-sheet')]) {
      if (!el) continue;
      Object.defineProperty(el, 'innerHTML', {
        get() { return nativeHTML.get.call(this); },
        set(v) { if (this.__h === v) return; this.__h = v; nativeHTML.set.call(this, v); },
      });
    }
    const send = a => { if (closed) return; busy = Date.now(); opts.send({ type: 'farmaAct', a }); };
    opts.send({ type: 'farmaOpen' });

    function fx(text, x, y) {
      if (!text) return;
      const el = document.createElement('div');
      el.className = 'fm-pop'; el.textContent = text;
      const r = wrap.getBoundingClientRect();
      el.style.left = (x != null ? x - r.left : r.width / 2) + 'px';
      el.style.top = (y != null ? y - r.top : r.height / 2) + 'px';
      $('.fm-fx').appendChild(el);
      setTimeout(() => el.remove(), 1400);
    }
    let lastXY = null;
    wrap.addEventListener('pointerdown', e => { lastXY = [e.clientX, e.clientY]; }, true);
    // 🎣 držanje kod izvlačenja ribe (prst, miš ili razmaknica)
    const fHold = on => { if (fg && fg.st === 'reel') fg.hold = on; };
    wrap.addEventListener('pointerdown', e => { if (e.target.closest('[data-a="fhold"]')) { e.preventDefault(); fHold(true); } });
    window.addEventListener('pointerup', () => fHold(false)); window.addEventListener('pointercancel', () => fHold(false));
    wrap.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('fm-nmi')) { e.preventDefault(); const s = wrap.querySelector('[data-a="nmSave"]'); if (s) s.click(); } });
    window.addEventListener('keydown', e => { if (e.code === 'Space' && fg && fg.st === 'reel') { e.preventDefault(); fHold(true); } });
    window.addEventListener('keyup', e => { if (e.code === 'Space') fHold(false); });

    // ---------- vrh: razina, iskustvo, novčići, spremište ----------
    function renderTop() {
      const el = $('.fm-top');
      if (!f) { el.innerHTML = `<button class="fm-ib" data-a="exit" aria-label="Natrag">←</button><div class="fm-ttl"><b>🌾 ${F.NAME}</b></div>`; return; }
      const a = F.xpAt(f.lv), b = F.xpAt(f.lv + 1), pct = f.lv >= F.LV_MAX ? 100 : Math.round(100 * (f.xp - a) / (b - a));
      el.innerHTML = `<button class="fm-ib" data-a="${visit ? 'home' : 'exit'}" aria-label="Natrag">←</button>
        <div class="fm-ttl"><b>${visit ? (visit.scout ? '⚔️ ' : '🏡 ') + (visit.f.nm ? esc(visit.f.nm) + ' · ' : '') + esc(visit.name) : `<button class="fm-nm" data-a="rename" title="Promijeni ime imanja">🌾 ${esc(f.nm || F.NAME)} <small>✏️</small></button>`}</b>
          <div class="fm-lv"><span class="fm-lvb">${visit ? (visit.f.lv || '☠') : f.lv}</span><span class="fm-xp"><i style="width:${visit ? 100 : pct}%"></i></span>${visit ? '' : `<small>${num(f.xp)} / ${f.lv >= F.LV_MAX ? 'max' : num(b)}</small>`}</div></div>
        ${musBtn()}${chatBtn()}<div class="fm-res"><span title="Novčići">🪙 <b>${num(f.c)}</b></span><span title="Spremište" class="${F.invCount(f) >= f.cap ? 'full' : ''}">📦 <b>${F.invCount(f)}</b>/${f.cap}</span></div>`;
    }
    // 🔊 8-bitna glazba (public/farma-glazba.js)
    const G = window.FarmaGlazba;
    const musBtn = () => G ? `<button class="fm-ib fm-mus" data-a="mus" aria-label="${G.label()}" title="${G.label()} (klikni za promjenu)">${G.icon()}</button>` : '';
    if (G) G.start();
    // 💬 chat: kod kuće grupni chat, u posjetu poruka susjedu (koristi postojeći chat aplikacije)
    function chatBtn() {
      if (!opts.chat) return '';
      const n = opts.unread ? opts.unread() : 0;
      return `<button class="fm-ib fm-chat" data-a="chat" aria-label="Poruke" title="Poruke prijatelja i grupni chat">💬<i class="fm-cb"${n ? '' : ' hidden'}>${n > 9 ? '9+' : n || ''}</i></button>`;
    }
    function renderTabs() {
      const t = nowS();
      const ready = f ? f.plots.filter(p => F.plotState(p, t) === 'ready').length + f.trees.filter(x => x && t >= F.treeReady(x)).length + f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length + Object.values(f.bld).reduce((a, b) => a + (b.br ? 0 : b.q.filter(j => t >= j.e).length), 0) + F.sfReady(f, t) + (f.kam && f.kam.j && t >= f.kam.j.e ? 1 : 0) + F.brodReady(f, t) : 0;
      const ordOk = f ? f.ord.filter(o => o.need && F.has(f, o.need)).length + (f.sp || []).filter(o => o.wait == null && (o.k === 'r' ? F.has(f, o.need) : o.ok)).length : 0;
      const tabs = [['imanje', '🌱', 'Imanje', ready], ['spremiste', '📦', 'Spremište', f && f.box.length ? '🎁' : 0], ['narudzbe', '📋', 'Narudžbe', ordOk], ['susjedi', '👥', 'Susjedi', (f && f.ti && f.ti.length) || (fr ? fr.list.filter(x => x.w > 0 || x.gift).length : 0)]];
      $('.fm-tabs').innerHTML = tabs.map(([k, ic, n, badge]) => `<button data-tab="${k}" class="${tab === k && !visit ? 'on' : ''}"><span class="fm-tic">${ic}</span><span>${n}</span>${badge ? `<i class="fm-badge">${badge}</i>` : ''}</button>`).join('');
    }

    // ---------- radionice ----------
    function bldHtml(t, only) {
      return `<div class="fm-blds">${Object.keys(F.BUILDINGS).filter(k => !only || k === only).map(k => {
        const B = F.BUILDINGS[k], b = f.bld[k];
        if (!b) {
          const lock = B.lv > f.lv;
          return `<div class="fm-bld off"><div class="fm-bh"><span class="fm-bi">${B.e}</span><b>${B.n}</b></div>
            <p class="muted">${Object.keys(F.RECIPES).filter(r => F.RECIPES[r].b === k).map(r => I[r].e + ' ' + I[r].n).join(', ')}</p>
            ${lock ? `<div class="fm-lockline">🔒 Razina ${B.lv}</div>` : `<button class="small" data-build="${k}" ${f.c < B.c ? 'disabled' : ''}>Izgradi · ${num(B.c)} 🪙</button>`}</div>`;
        }
        const jobs = F.bldJobs(b, t), done = jobs.filter(j => j.done).length, sp = F.bSpeed(b), qm = F.qMaxOf(b), dur = R => Math.round(R.m * F.MIN * sp);
        const recs = Object.keys(F.RECIPES).filter(r => F.RECIPES[r].b === k);
        return `<div class="fm-bld"><div class="fm-bh"><span class="fm-bi">${B.e}</span><b>${B.n}</b><span class="fm-blv" title="Razina radionice">★ ${F.bLv(b)}</span>${done ? `<button class="small fm-take" data-take="${k}">Izvadi ${done} ✨</button>` : ''}</div>
          <div class="fm-q">${jobs.map((j, x) => { const R = F.RECIPES[j.r], s = x === 0 ? j.e - dur(R) : Math.max(jobs[x - 1].e, j.e - dur(R)); return j.done ? `<span class="fm-job done">${I[j.r].e}</span>` : `<button class="fm-job" data-unmake="${k}" data-j="${x}" data-s="${s}" data-e="${j.e}" title="Otkaži (sirovine se vraćaju)">${I[j.r].e}<small class="fm-tm">${fmtLeft(j.e - t)}</small><i class="fm-jx">✕</i></button>`; }).join('')}${Array.from({ length: Math.max(0, qm - jobs.length) }, () => '<span class="fm-job free"></span>').join('')}</div>
          <div class="fm-recs">${recs.map(r => { const R = F.RECIPES[r], lock = R.lv > f.lv, ok = !lock && F.has(f, R.in) && b.q.length < qm;
            return `<button class="fm-rec${ok ? '' : ' no'}" data-make="${r}" ${lock ? 'disabled' : ''}><span class="fm-ri">${I[r].e}</span><span><b>${I[r].n}</b><small>${lock ? '🔒 razina ' + R.lv : Object.keys(R.in).map(it => `<span class="${(f.inv[it] || 0) >= R.in[it] ? '' : 'miss'}">${R.in[it]}${I[it].e}</span>`).join(' ') + ' · ' + fmtDur(Math.max(1, Math.round(R.m * sp)))}</small></span></button>`; }).join('')}</div>
          ${only ? upRow('b:' + k) : ''}</div>`;
      }).join('')}</div>`;
    }

    // ---------- 👷 majstor i nadogradnje (prijedlog #41) ----------
    const durTxt = m => m < 60 ? m + ' min' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m / 60 + ' h');
    const upEffect = (k, l) => k === 's' ? `📦 +${F.SKL[l].cap} mjesta u spremištu` : k === 'z' ? `🛡 otjera ${Math.round(F.ZID[l].b * 100)} % nepodopština` : k === 'n' ? `💧 usjevi rastu ${Math.round(F.BUNAR[l].g * 100)} % brže` : k === 'l' ? `⚓ +${F.LUKA[l].b} mamaca, obnova ${Math.round((1 - F.LUKA[l].r) * 100)} % brža` : `⚡ ${Math.round((1 - F.B_SPEED[l]) * 100)} % brže · red ${F.QMAX + (l >= 3) + (l >= 5)}`;
    function upRow(k) {
      const t = nowS(), run = F.upsOf(f).find(u => u.k === k), U = F.upInfo(f, k);
      if (!U) return '';
      if (run) return `<div class="fm-upr run"><span class="fm-oe">👷</span><span class="fm-ot"><b>Gradi se razina ${run.l}</b><small>${upEffect(k, run.l)}</small><span class="fm-pbar"><i style="width:${Math.round(100 * Math.min(1, (t - (run.s || run.e - 60e3)) / Math.max(1, run.e - (run.s || run.e - 60e3))))}%"></i></span></span><b class="fm-cd" data-e="${run.e}">${fmtLeft(run.e - t)}</b></div>`;
      if (U.max) return `<p class="muted fm-note">⭐ Najviša razina (${U.l}).</p>`;
      const busyAll = F.upsOf(f).length >= F.builders(f), poor = f.c < U.c;
      const sub = U.lock ? `🔒 treba ${U.lock}${U.lock === 'veća kuća' ? ` (kuća dopušta do razine ${k.startsWith('b:') ? F.bldMax(f) : F.upMax(f)})` : ''}` : `${upEffect(k, U.l)} · 👷 ${durTxt(U.m)}`;
      return `<button class="fm-opt fm-upb" data-up="${k}" ${U.lock || busyAll || poor ? 'disabled' : ''}><span class="fm-oe">⬆️</span><span class="fm-ot"><b>${U.l === 1 && !k.startsWith('b:') ? 'Izgradi' : 'Nadogradi na razinu ' + U.l}</b><small>${sub}${!U.lock && busyAll ? ' · majstor je zauzet' : ''}</small></span><span class="fm-oc">${num(U.c)} 🪙</span></button>`;
    }
    // ---------- 🏘️ selo (v2.34): stanovnici, porez, zalihe i vijeće ----------
    function seloHtml() {
      const S = F.selOf(f), t = nowS(), n = Math.floor(S.n), r = F.rankOf(S.n), R = F.RANKS[r], nx = F.RANKS[r + 1], H0 = F.happy(f), want = F.popWant(f), hs = F.housing(f), sm = F.supplyMax(f);
      const PN = { osnova: 'osnova', ljepota: '🌼 ljepota imanja', porez: '💰 porez', zakon: '📜 zakon', hrana: '🧺 hrana', guzva: '🏚️ gužva' };
      const eatH = S.n >= 1 ? S.s / (S.n * F.SELO.eat) : 0;
      let h = `<div class="fm-selh"><span class="fm-selr">${R.e}</span><span><b>${R.n}</b><small>${n} stanovnika${nx ? ` · ${nx.e} ${nx.n} na ${nx.p}` : ''}</small></span></div>`;
      if (nx) h += `<span class="fm-pbar"><i style="width:${Math.round(100 * Math.min(1, (S.n - R.p) / (nx.p - R.p)))}%"></i></span>`;
      h += `<p class="fm-left">😊 Zadovoljstvo: <b>${H0.v} %</b> · 🏠 mjesta: <b>${hs}</b> · ⭐ napredak: <b>${F.prosperity(f)}</b></p>`;
      h += `<p class="muted fm-note">${Object.keys(H0.parts).filter(k => H0.parts[k]).map(k => `${PN[k]} ${H0.parts[k] > 0 ? '+' : ''}${H0.parts[k]}`).join(' · ')}</p>`;
      h += `<p class="muted fm-note">${H0.v < 35 ? '😟 Ljudi su nezadovoljni i odlaze. Donesi hranu, smanji porez ili izglasaj Feštu.' : H0.v < 50 ? '😐 Nitko novi ne dolazi dok zadovoljstvo ne bude barem 50 %.' : n < want ? `🙂 Dolaze novi stanovnici (želi ih doći ${want}).` : want >= hs ? '🏠 Svi su smješteni. Za nove ljude izgradi kuće (🛒 Gradi → Selo).' : '🏗️ Imanje treba više napretka: zgrade, nadogradnje, polja, stabla, ukrasi.'}</p>`;
      // blagajna
      const bank = Math.floor(S.b || 0);
      h += `<h4 class="fm-th">🏛️ Općinska blagajna</h4><p class="muted fm-note">Porez: ${F.taxRate(f).toFixed(1).replace('.', ',')} 🪙 po stanovniku na sat, najviše ${F.SELO.bank} h u blagajni.</p>`;
      h += `<button class="fm-opt" data-a="porez" ${bank < 1 ? 'disabled' : ''}><span class="fm-oe">💰</span><span class="fm-ot"><b>Skupi porez</b><small>${bank < 1 ? 'blagajna je prazna' : 'iz općinske blagajne'}</small></span><span class="fm-oc">${num(bank)} 🪙</span></button>`;
      h += `<div class="fm-cats">${Object.keys(F.TAX).map(k => `<button class="small ${S.x === k ? '' : 'ghost'}" data-tax="${k}">${F.TAX[k].n} porez${F.TAX[k].h ? ` (${F.TAX[k].h > 0 ? '+' : ''}${F.TAX[k].h} 😊)` : ''}</button>`).join('')}</div>`;
      // zalihe
      h += `<h4 class="fm-th">🧺 Seoske zalihe · ${Math.floor(S.s)} / ${sm}</h4><span class="fm-pbar"><i style="width:${Math.round(100 * Math.min(1, S.s / sm))}%"></i></span>`;
      h += `<p class="muted fm-note">${S.n >= 1 ? (S.s > 0 ? `Hrane ima za još ${eatH >= 1 ? Math.floor(eatH) + ' h' : 'manje od sat'}.` : '⚠️ Nema hrane! Stanovnici su nezadovoljni.') : 'Kad dođu prvi stanovnici, trebat će im hrana.'} Daj im usjeve, voće ili proizvode iz spremišta (vrijedi koliko i prodajna cijena).</p>`;
      const food = Object.keys(f.inv).filter(k => f.inv[k] > 0 && !F.noSteal(k)).sort((a, b) => f.inv[b] - f.inv[a] || I[a].p - I[b].p).slice(0, 8); // najprije ono čega ima najviše
      h += food.length ? `<div class="fm-self">${food.map(k => `<button class="fm-opt fm-self1" data-opskrba="${k}" data-n="${Math.min(f.inv[k], Math.max(1, Math.ceil((sm - S.s) / I[k].p)))}" ${S.s >= sm ? 'disabled' : ''}><span class="fm-oe">${I[k].e}</span><span class="fm-ot"><b>${esc(I[k].n)}</b><small>imaš ${f.inv[k]} · ${I[k].p} po komadu</small></span></button>`).join('')}</div>` : '<p class="muted">Spremište je prazno.</p>';
      // vijeće
      const cd = S.zt ? S.zt + F.SELO.cd - t : 0;
      h += `<h4 class="fm-th">📜 Vijeće</h4><p class="muted fm-note">Vrijedi jedan zakon odjednom. Vijeće se može predomisliti svakih ${F.SELO.cd / F.H} h${cd > 0 ? ` (sljedeća sjednica za <b class="fm-cd" data-e="${S.zt + F.SELO.cd}">${fmtLeft(cd)}</b>)` : ''}.</p>`;
      h += Object.keys(F.LAWS).map(k => { const Lw = F.LAWS[k], on = S.z === k, lock = r < Lw.r; return `<button class="fm-opt${on ? ' on' : ''}" data-law="${k}" ${on || lock || cd > 0 ? 'disabled' : ''}><span class="fm-oe">${Lw.e}</span><span class="fm-ot"><b>${Lw.n}${on ? ' ✓' : ''}</b><small>${lock ? `🔒 ${F.RANKS[Lw.r].e} ${F.RANKS[Lw.r].n} (${F.RANKS[Lw.r].p} stanovnika)` : Lw.txt}${Lw.h ? ` · ${Lw.h > 0 ? '+' : ''}${Lw.h} 😊` : ''}</small></span></button>`; }).join('');
      if (S.z && cd <= 0) h += `<button class="ghost small" data-law="">Ukini zakon</button>`;
      h += `<p class="muted fm-note">Stupanj sela (${F.RANKS.map(x => x.e + ' ' + x.n).join(' · ')}) diže zaradu od narudžbi: sad +${Math.round((F.orderBonus(f) - 1) * 100)} %.</p>`;
      return h;
    }
    function majstorHtml() {
      const ups = F.upsOf(f), n = F.builders(f);
      let h = `<p class="fm-left">👷 Majstori: <b>${n - ups.length} od ${n}</b> slobodno${ups.length ? ` · gradi: ${ups.map(u => esc(F.upName(u.k))).join(', ')}` : ''}</p>`;
      if (!f.mj) h += `<button class="fm-opt" data-a="hire" ${f.lv < F.UP.mj.lv || f.c < F.UP.mj.c ? 'disabled' : ''}><span class="fm-oe">👷</span><span class="fm-ot"><b>Zaposli drugog majstora</b><small>${f.lv < F.UP.mj.lv ? '🔒 razina ' + F.UP.mj.lv : 'dvije nadogradnje odjednom'}</small></span><span class="fm-oc">${num(F.UP.mj.c)} 🪙</span></button>`;
      h += `<h4 class="fm-th">📦 Skladište ${f.skl ? '· razina ' + f.skl : ''}</h4>` + (f.skl || f.pos.s ? upRow('s') : `<button class="fm-opt" data-shop="s:skladiste" ${f.lv < F.UP.skl || F.upsOf(f).length >= n || f.c < F.SKL[1].c ? 'disabled' : ''}><span class="fm-oe">📦</span><span class="fm-ot"><b>Izgradi skladište (2 × 2)</b><small>${f.lv < F.UP.skl ? '🔒 razina ' + F.UP.skl : `📦 +${F.SKL[1].cap} mjesta, nadograđuje se do +${F.SKL[F.SKL.length - 1].cap}`}</small></span><span class="fm-oc">${num(F.SKL[1].c)} 🪙</span></button>`);
      h += `<h4 class="fm-th">🧱 Obrambeni zid ${f.zid ? '· razina ' + f.zid : ''}</h4>` + upRow('z');
      h += `<h4 class="fm-th">💧 Cisterna ${f.bun ? '· razina ' + f.bun : ''}</h4><p class="muted fm-note">Kamena cisterna za kišnicu: usjevi posađeni nakon nadogradnje rastu brže.</p>` + upRow('n');
      h += `<h4 class="fm-th">⚓ Lučica ${f.luk ? '· razina ' + f.luk : ''}</h4><p class="muted fm-note">Mul i kućica za alat: više mamaca za pecanje i brže se obnavljaju.</p>` + upRow('l');
      const bks = Object.keys(f.bld);
      if (bks.length) h += `<h4 class="fm-th">🏭 Radionice</h4>` + bks.map(k => { const B = F.BUILDINGS[k]; return `<div class="fm-upn"><b>${B.e} ${esc(B.n)} <small>★ ${F.bLv(f.bld[k])}</small></b>${upRow('b:' + k)}</div>`; }).join('');
      h += `<p class="muted fm-note">Svaki majstor gradi jednu stvar odjednom. Najviša razina ovisi o kući: ${F.HOUSE.map((H0, i) => `${H0.e} ${Math.min(F.UP.bld, 2 + i)}`).join(' · ')}. Skladište, zid, cisterna i lučica idu do svoje najviše razine već s kaštelom, a vila i dvorac otključavaju radionice ★6 i ★7. Nadogradnja radionice skraćuje preradu i produljuje red, a radionica radi i dok se nadograđuje.</p>`;
      return h;
    }
    function secH(t, right) { return `<div class="fm-sh"><h3>${t}</h3>${right || ''}</div>`; }
    // v2.40.1 (Ivan): klizač koliko prodati odjednom, kao kod sjemena; odabir ostaje i nakon osvježavanja
    const sellQ = {};
    const sellN = it => { const m = f.inv[it] || 0; return Math.max(1, Math.min(m, sellQ[it] || m)); };
    const sellLbl = (it, n, tS) => `Prodaj ${n} · ${num(F.sellValue(f, it, n, tS))} 🪙`;
    function sellBox(it, tS) {
      const m = f.inv[it], n = sellN(it);
      return `<span class="fm-ibt">${m > 1 ? `<input type="range" class="fm-sl" min="1" max="${m}" step="1" value="${n}" data-ss="${it}" aria-label="Koliko prodati: ${esc(I[it].n)}"><button class="small ghost fm-sall" data-ssa="${it}">Sve</button>` : ''}<button class="small fm-sbtn" data-sell="${it}" data-n="${n}">${sellLbl(it, n, tS)}</button></span>`;
    }
    // 🔍 v2.49.1 (Ivan): tražilica i u spremištu, kao u izborniku sjemena
    let invQ = '';
    function invSeek(its) {
      const qs = seekNorm(invQ), any = its.some(it => seekNorm(I[it].n + ' ' + it).includes(qs));
      return `<input class="fm-seek fm-iseek" type="search" placeholder="🔍 Traži u spremištu…" value="${esc(invQ)}" aria-label="Traži u spremištu" autocomplete="off"><p class="muted fm-note fm-iseek0"${any ? ' hidden' : ''}>Nema toga u spremištu.</p>`;
    }
    function spremisteHtml() {
      const n = F.invCount(f), its = Object.keys(I).filter(it => f.inv[it]);
      let h = `<section class="fm-sec">${secH('📦 Spremište', `<span class="muted">${n} / ${f.cap}</span>`)}
        <div class="fm-capbar"><i style="width:${Math.min(100, Math.round(100 * n / f.cap))}%"></i></div>
        <div class="fm-row"><span class="muted">${f.capLv >= F.MAX.capLv ? 'Spremište je najveće.' : `Proširenje: +${F.CAP_STEP} mjesta`}</span>${f.capLv >= F.MAX.capLv ? '' : `<button class="small" data-a="upCap" ${f.c < F.capCost(f.capLv) ? 'disabled' : ''}>Proširi · ${num(F.capCost(f.capLv))} 🪙</button>`}</div></section>`;
      h += `<section class="fm-sec">${f.lv >= F.BURZA.lv ? `<button data-a="burza" style="width:100%">📈 Burza dionica${f.bz && Object.keys(f.bz).length ? ` · imaš ${Object.keys(f.bz).length} ${Object.keys(f.bz).length === 1 ? 'tvrtku' : 'tvrtke'}` : ''}</button><button data-a="kripto" class="fm-krbtn">💠 Kripto${f.kr && Object.keys(f.kr).length ? ' · imaš ulog' : ''}</button>` : `<p class="muted fm-note">📈 Burza dionica i 💠 kripto otvaraju se na razini ${F.BURZA.lv}.</p>`}</section>`;
      if (f.box.length) h += `<section class="fm-sec fm-gifts">${secH('🎁 Darovi od susjeda')}<p>${f.box.slice(0, 6).map(b => esc(b.f)).filter((x, i, a) => a.indexOf(x) === i).join(', ')} ${f.box.length === 1 ? 'ti je poslao/la dar' : `ti šalju darove (${f.box.length})`}.</p><button data-a="openBox" style="width:100%">Otvori ${f.box.length === 1 ? 'dar' : 'sve darove'} 🎁</button></section>`;
      const tS = nowS(), pc = it => Math.round(F.priceMul(f, it, tS) * 100), cur = it => Math.max(1, Math.round(I[it].p * F.priceMul(f, it, tS)));
      h += `<section class="fm-sec">${its.length ? `<p class="muted fm-note">🏪 Tržnica: jednu berbu svih tvojih polja, stabala i životinja uvijek plati punom cijenom. Tek za višak (npr. velika zaliha) cijena pada, najviše na pola, i vraća se otprilike dok usjev opet naraste (najmanje 1 h). Narudžbe uvijek plaćaju punu cijenu.</p>${invSeek(its)}<div class="fm-inv">${its.map(it => `<div class="fm-it" data-nm="${esc(seekNorm(I[it].n + ' ' + it))}"${invQ && !seekNorm(I[it].n + ' ' + it).includes(seekNorm(invQ)) ? ' hidden' : ''}><span class="fm-ie">${I[it].e}</span><span class="fm-in"><b>${I[it].n}</b><small>${pc(it) < 100 ? `<s>${I[it].p}</s> <span class="fm-mk${pc(it) < 50 ? ' lo' : ''}">${cur(it)} 🪙 (${pc(it)} %)</span>` : `${I[it].p} 🪙`} / kom${(() => { const L = F.mkFullLeft(f, it, tS); return L < f.inv[it] ? ` · <span class="fm-mk">puna cijena još ${num(L)} kom</span>` : ''; })()}</small></span><b class="fm-ic">×${f.inv[it]}</b>
          ${sellBox(it, tS)}${(() => { const tot = F.sellValue(f, it, f.inv[it], tS), full = I[it].p * f.inv[it]; return `<span class="fm-itot" title="Koliko dobiješ ako sad prodaš sve (s cijenom na tržnici)">${tot < full ? `<small><s>${num(full)}</s></small><b class="fm-mk${pc(it) < 50 ? ' lo' : ''}">${num(tot)} 🪙</b>` : `<small>ukupno</small><b>${num(tot)} 🪙</b>`}</span>`; })()}</div>`).join('')}</div>` : '<p class="muted">Spremište je prazno. Uberi nešto na poljima!</p>'}</section>`;
      return h + albumHtml();
    }

    function narudzbeHtml() {
      const t = nowS();
      return `<section class="fm-sec">${secH('📋 Narudžbe', '<span class="muted">isplati se više nego prodaja</span>')}<div class="fm-ords">${f.ord.map(o => {
        if (!o.need) return `<div class="fm-ord wait"><span class="fm-oi">🚚</span><div><b>Nova narudžba stiže</b><small class="fm-cd" ${o.wait > t ? `data-e="${o.wait}"` : ''}>${o.wait > t ? 'za ' + fmtLeft(o.wait - t) : 'upravo stiže…'}</small></div></div>`;
        const [who, ic] = BUYERS[o.id % BUYERS.length], ok = F.has(f, o.need);
        return `<div class="fm-ord${ok ? ' ok' : ''}"><div class="fm-oh"><span class="fm-oi">${ic}</span><b>${who}</b></div>
          <div class="fm-oneed">${Object.keys(o.need).map(it => { const have = f.inv[it] || 0; return `<span class="${have >= o.need[it] ? 'have' : ''}" title="${esc(I[it].n)}"><i>${I[it].e}</i><em>${esc(I[it].n)}</em><small>${Math.min(have, o.need[it])}/${o.need[it]}</small></span>`; }).join('')}</div>
          <div class="fm-or">Nagrada: <b>${num(o.c)} 🪙</b> · <b>${o.xp} ⭐</b></div>
          <div class="fm-row"><button class="small ghost" data-skip="${o.id}">Preskoči</button><button class="small" data-deliver="${o.id}" ${ok ? '' : 'disabled'}>Isporuči</button></div></div>`;
      }).join('')}${slotHtml()}</div></section>${specialHtml(t)}`;
    }
    // 🎣🦊 posebne narudžbe: ribarnica kupuje ribu, zoološki vrt traži divlju životinju
    function specialHtml(t) {
      const sp = f.sp || [];
      if (!sp.length) return '';
      return `<section class="fm-sec">${secH('⭐ Posebne narudžbe', '<span class="muted">riba s pecanja i divljač</span>')}<div class="fm-ords">${sp.map(o => {
        if (o.wait != null) return `<div class="fm-ord wait"><span class="fm-oi">${o.k === 'r' ? '🐟' : '🦊'}</span><div><b>${o.k === 'r' ? 'Ribarnica' : 'Zoološki vrt'} šalje novu narudžbu</b><small class="fm-cd" ${o.wait > t ? `data-e="${o.wait}"` : ''}>${o.wait > t ? 'za ' + fmtLeft(o.wait - t) : 'upravo stiže…'}</small></div></div>`;
        let ok, body;
        if (o.k === 'r') {
          ok = F.has(f, o.need);
          body = `<div class="fm-oneed">${Object.keys(o.need).map(it => { const have = f.inv[it] || 0; return `<span class="${have >= o.need[it] ? 'have' : ''}" title="${esc(I[it].n)}"><i>${I[it].e}</i><em>${esc(I[it].n)}</em><small>${Math.min(have, o.need[it])}/${o.need[it]}</small></span>`; }).join('')}</div>`;
        } else {
          const W = F.WILD[o.w]; ok = !!o.ok;
          body = `<div class="fm-oneed"><span class="${ok ? 'have' : ''}"><i>${W.e}</i><em>${esc(W.n)}</em><small>${ok ? '✓ uhvaćeno' : '0/1'}</small></span></div><p class="muted fm-note">${ok ? 'Uhvaćeno! Preuzmi nagradu.' : `Uhvati ovu životinju kad se pojavi na imanju (bilo koja razina).`}</p>`;
        }
        return `<div class="fm-ord fm-spo${ok ? ' ok' : ''}"><div class="fm-oh"><span class="fm-oi">${o.k === 'r' ? '🐟' : '🦁'}</span><b>${o.k === 'r' ? 'Ribarnica na Rivi' : 'Zoološki vrt'}</b></div>${body}
          <div class="fm-or">Nagrada: <b>${num(o.c)} 🪙</b> · <b>${o.xp} ⭐</b></div>
          <div class="fm-row"><button class="small ghost" data-spskip="${o.id}">Preskoči</button><button class="small" data-spdeliver="${o.id}" ${ok ? '' : 'disabled'}>${o.k === 'r' ? 'Isporuči' : 'Preuzmi'}</button></div></div>`;
      }).join('')}</div></section>`;
    }
    // ➕ dodatno mjesto za narudžbu (za novčiće Stancije)
    function slotHtml() {
      const S = F.ORDER_SLOTS[f.os || 0];
      if (!S) return '';
      const lock = f.lv < S.lv, poor = f.c < S.c;
      return `<div class="fm-ord fm-oslot"><span class="fm-oi">➕</span><div><b>Novo mjesto za narudžbu</b><small>${lock ? `🔒 otključava se na razini ${S.lv}` : `imat ćeš ${F.ordersOf(f) + 1} narudžbi odjednom`}</small></div><button class="small" data-a="orderSlot" ${lock || poor ? 'disabled' : ''}>${lock ? '🔒' : 'Kupi'} · ${num(S.c)} 🪙</button></div>`;
    }

    // 🔄 ponude za razmjenu: dolazne (prihvati / odbij) i moje (povuci)
    function tradesHtml() {
      const ti = f.ti || [], to = f.tout || [];
      if (!ti.length && !to.length) return '';
      const side = (it, c) => esc(F.tradeTxt(it || {}, c || 0));
      let h = `<div class="fm-trades">`;
      for (const T of ti) h += `<div class="fm-trade in"><div><b>${esc(T.fn)}</b> ti nudi <b>${side(T.give, T.gc)}</b><br>za tvoje <b>${side(T.want, T.wc)}</b></div><div class="fm-row"><button class="small ghost" data-tno="${esc(T.id)}" data-from="${T.from}">Odbij</button><button class="small" data-tyes="${esc(T.id)}" data-from="${T.from}" ${F.has(f, T.want) && f.c >= (T.wc || 0) ? '' : 'disabled title="Nemaš sve što traži"'}>Prihvati</button></div></div>`;
      for (const T of to) h += `<div class="fm-trade"><div>Tvoja ponuda za <b>${esc(T.tn)}</b>: <b>${side(T.give, T.gc)}</b> za <b>${side(T.want, T.wc)}</b><br><small class="muted">čeka odgovor</small></div><div class="fm-row"><button class="small ghost" data-tcancel="${esc(T.id)}">Povuci</button></div></div>`;
      return `<h4 class="fm-th">🔄 Razmjene</h4>` + h + '</div>';
    }
    // ☀️ što radi koje vrijeme (dodir na značku vremena)
    const W_INFO = {
      sunce: 'Stabla daju jedan plod više kod svake berbe.',
      kisa: 'Svi usjevi koji rastu dok pada kiša rastu 1,5× brže. Rijetke ribe i divljač su malo češće.',
      oblak: 'Mirno vrijeme, bez posebnog učinka.',
      bura: 'Mlin daje jedno brašno više kod vađenja, ali usjevi rastu malo sporije (0,85×).',
      magla: 'Divlje životinje se lakše hvataju (+10 % šanse).',
      tuca: 'Rijetka nepogoda: uništi do četvrtine usjeva (najviše 4 polja). Mreža protiv tuče (u 🛒 Gradi → Ukrasi) obrani usjeve u 60 % slučajeva, a nakon obrane se odmara 24 h.',
      mecava: 'Napada snijeg i sve uspori: usjevi, stabla, životinje, radionice i majstori rade upola sporije dok mećava traje (najviše 2 sata). Na početku smrzne dio usjeva koji još rastu (najviše 3 polja), a zreli su sigurni. Mećave ima samo zimi, do kraja ožujka.',
    };
    function weatherSheet() {
      const now = F.weatherAt(nowS()).k;
      const rows = Object.keys(F.WEATHER).filter(k => k !== 'mecava' || k === now || F.snowSeason(nowS())).map(k => { const W = F.WEATHER[k]; return `<div class="fm-opt${k === now ? ' on' : ''}"><span class="fm-oe">${W.e}</span><span class="fm-ot"><b>${W.n}${k === now ? ' · sada' : ''}</b><small>${W_INFO[k] || W.d}</small></span></div>`; }).join('');
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${F.WEATHER[now].e} Vrijeme: ${F.WEATHER[now].n}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${rows}<p class="muted fm-note">Vrijeme je isto za sve igrače i mijenja se nasumično, svakih pola sata do nekoliko sati.</p></div></div>`;
    }
    // ⭐ nova razina: nagrada i sve što se otključalo (prijedlog #42)
    function lvUpSheet() {
      const ls = []; for (let L = sheet.from + 1; L <= sheet.to; L++) ls.push(L);
      const item = x => `<div class="fm-opt"><span class="fm-oe">${x.e}</span><span class="fm-ot"><b>${esc(x.n)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></div>`;
      const body = ls.map(L => { const u = F.unlocksAt(L);
        return `${ls.length > 1 ? `<h4 class="fm-th">⭐ Razina ${L}</h4>` : ''}<div class="fm-lvr">${u.reward.map(x => `<span>${x.e} <b>${esc(x.n)}</b></span>`).join('')}</div>`
          + (u.open.length ? `<p class="muted fm-note">🔓 Otključano:</p><div class="fm-lvo">${u.open.map(item).join('')}</div>` : '<p class="muted fm-note">Na ovoj razini nema ništa novo za otključati, ali nagrada je tvoja!</p>'); }).join('');
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp fm-lvup"><div class="fm-sph"><b>🎉 Nova razina ${sheet.to}!</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${body}<button class="fm-ctb" data-a="closeSheet">Super!</button></div></div>`;
    }
    // list za slaganje ponude
    function tradeSheet() {
      const T = sheet, tab = T.tab || 'give', bag = tab === 'give' ? T.give : T.want;
      const its = tab === 'give' ? Object.keys(I).filter(it => f.inv[it]) : Object.keys(I);
      const step = it => `<span class="fm-tst"><button class="small ghost" data-tadd="${it}" data-d="-1" ${bag[it] ? '' : 'disabled'}>−</button><b>${bag[it] || 0}</b><button class="small ghost" data-tadd="${it}" data-d="1" ${tab === 'give' && (bag[it] || 0) >= f.inv[it] ? 'disabled' : ''}>+</button></span>`;
      const rows = its.length ? its.map(it => `<div class="fm-it"><span class="fm-ie">${I[it].e}</span><span class="fm-in"><b>${I[it].n}</b><small>${tab === 'give' ? `imaš ${f.inv[it]} · ` : ''}${I[it].p} 🪙 / kom</small></span>${step(it)}</div>`).join('') : '<p class="muted">Spremište je prazno.</p>';
      const cc = tab === 'give' ? T.gc : T.wc;
      const list = `<div class="fm-cats"><button class="small ${tab === 'give' ? '' : 'ghost'}" data-ttab="give">📤 Daješ</button><button class="small ${tab === 'want' ? '' : 'ghost'}" data-ttab="want">📥 Tražiš</button></div>
        <label class="fm-tco">🪙 Novčići (${tab === 'give' ? 'daješ' : 'tražiš'}) <input type="number" min="0" max="${F.TRADE.coins}" step="10" inputmode="numeric" data-tcoin="${tab}" value="${cc || ''}" placeholder="0"></label>
        <div class="fm-inv">${rows}</div>
        <p class="muted fm-note">Najviše ${F.TRADE.kinds} vrste stvari sa svake strane, a novčići samo na jednoj strani (najviše 3 × cijena stvari s druge strane). Ništa se ne uzima dok susjed ne prihvati.</p>
        <div class="fm-tfoot"><p class="fm-left">Daješ: <b>${esc(F.tradeTxt(T.give, T.gc))}</b><br>Tražiš: <b>${esc(F.tradeTxt(T.want, T.wc))}</b></p><button class="fm-ctb" data-a="tradeSend">🔄 Pošalji ponudu</button></div>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>🔄 Razmjena · ${esc(T.name)}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${list}</div></div>`;
    }

    function susjediHtml() {
      const friends = opts.friends();
      const d = fr ? Object.fromEntries(fr.list.map(x => [x.id, x])) : {};
      let h = `<section class="fm-sec">${f.lv >= F.KLAN.lv ? `<button data-a="klan" style="width:100%">${kl && kl.my ? `${kl.my.e} Klan: ${esc(kl.my.n)}` : '🛡️ Klanovi'}</button>` : `<p class="muted fm-note">🛡️ Klanovi se otvaraju na razini ${F.KLAN.lv}.</p>`}</section>`;
      h += `<section class="fm-sec">${secH('👥 Susjedi', '<span class="muted">tvoji prijatelji</span>')}`;
      if (!friends.length) h += '<p class="muted">Još nemaš prijatelja. Dodaj ih u izborniku (Prijatelji) pa im posjeti imanja: zalij im usjeve i pošalji dar.</p>';
      else h += `<div class="fm-nb">${friends.map(x => { const k = d[x.id];
        return `<div class="fm-nbr">${opts.avatar(x, 'sm')}<span class="fm-nn"><b>${esc(x.name)}</b><small>${!k ? '…' : k.lv ? `${k.nm ? '🏡 ' + esc(k.nm) + ' · ' : ''}Razina ${k.lv}${k.ev && F.EVENTS[k.ev] ? ` · ${F.EVENTS[k.ev].e} priredba u Areni!` : ''}${k.w ? ` · 💧 može ${k.w}` : k.left <= 0 ? ' · danas si pomogao/la' : ''}` : 'Još nema stanciju'}</small></span>
          ${opts.dm ? `<button class="small ghost" data-dm="${x.id}" title="Pošalji poruku" aria-label="Pošalji poruku">💬</button>` : ''}
          <button class="small ghost" data-gift="${x.id}" ${k && k.gift ? '' : 'disabled'} title="Pošalji dar (jednom na dan)">🎁</button>
          ${f.lv >= F.TRADE.lv ? `<button class="small ghost" data-trade="${x.id}" ${k && k.lv >= F.TRADE.lv ? '' : `disabled title="Susjed mora biti na razini ${F.TRADE.lv}"`} title="Razmjena" aria-label="Razmjena">🔄</button>` : ''}
          <button class="small${k && k.w ? '' : ' ghost'}" data-visit="${x.id}" ${k && !k.lv ? 'disabled title="Još nema Stanciju"' : ''}>Posjeti</button></div>`; }).join('')}</div>`;
      h += tradesHtml(d);
      h += `<p class="muted fm-note">${f.lv >= F.TRADE.lv ? '🔄 Razmjena: daj svoje stvari za susjedove (ili za novčiće). Ponuda vrijedi 24 sata, a najviše ' + F.TRADE.perDay + ' razmjena na dan. ' : `🔄 Razmjena sa susjedima otključava se na razini ${F.TRADE.lv}. `}Kod susjeda zalij usjeve koji rastu (💧 rastu ${Math.round(F.WATER * 100)} % brže): za svako polje dobiješ ${F.HELP_PAY.c} 🪙 i ${F.HELP_PAY.xp} ⭐, najviše ${F.HELP_DAY} polja po susjedu na dan. Svakom susjedu možeš jednom na dan poslati dar.</p></section>`;
      if (f.log.length) h += `<section class="fm-sec">${secH('📜 Tko je bio na tvojoj stanciji')}<ul class="fm-log">${f.log.slice().reverse().map(e => `<li>${logLine(e)} <small class="muted">${new Date(e.t - off).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></li>`).join('')}</ul></section>`;
      h += `<section class="fm-sec">${secH('🏆 Najveće stancije')}${!top ? '<p class="muted">Učitavanje…</p>' : top.top.length ? `<ol class="kv-board">${top.top.concat(top.me ? [top.me] : []).map(x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${opts.avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><span class="muted sk-fl">${num(x.xp)} ⭐</span><b>Lv ${x.lv}</b></li>`).join('')}</ol>` : '<p class="muted">Još nitko.</p>'}</section>`;
      if (top && top.all) h += `<section class="fm-sec">${secH('🛠 Svi sa Stancijom (admin)', `<span class="muted">${top.all.length}</span>`)}<ul class="fm-log">${top.all.map(x => `<li><b>${esc(x.name)}</b> <small class="muted">@${esc(x.uname)}</small> · Lv ${x.lv} · ${num(x.xp)} ⭐ · ${x.h} berbi${x.xp ? '' : ' · <i>nikad nije igrao/la</i>'}</li>`).join('')}</ul></section>`;
      return h;
    }

    // ---------- svijet (karta imanja) ----------
    let prevUpd = 0;
    let place = null, edit = false, lastCnt = '', sheetAt = 0, syncAt = 0;
    let tipSeen = (() => { try { return !!localStorage.getItem('brk_fmTip'); } catch { return false; } })();
    const world = window.FarmaWorld.create($('.fm-world'), { onTap, onHover, onPress: (x, y, first) => {
      // prvi dodir: samo ako se tu smije spustiti (inače prst pomiče kartu); dok se drži: isti vojnik dok ih ima
      const B = world.battleNow(); if (!B || !battle || !battle.live || B.over) return false;
      const k = battle.sel; if (!k || !(B.left[k] > 0)) return false;
      if (first) { if (!F.bkCanDrop(B, k, Math.round(x * 10) / 10, Math.round(y * 10) / 10)) return false; battle.hk = k; }
      else if (battle.hk !== k) return false;
      deployAt(x, y, !first);
      return B.left[k] > 0;
    } });
    wrap.__world = world; // za testove u pregledniku (snimke ekrana)
    // ⚔️ v2.50 bitka uživo: spuštanje vojnika, slanje serveru i kraj bitke
    function deployAt(x, y, quiet) {
      const B = world.battleNow(); if (!B || !battle || !battle.live || B.over) return;
      let k = battle.sel;
      if (!k || !(B.left[k] > 0)) { opts.toast('Odaberi vojnika dolje.'); return; }
      const x10 = Math.round(x * 10), y10 = Math.round(y * 10);
      if (!F.bkDeploy(B, k, x10 / 10, y10 / 10)) { if (!quiet) world.battleFlash(x, y); return; }
      battle.pend.push([B.t, k, x10, y10]);
      world.battleDrop(x10 / 10, y10 / 10);
      if (opts.sound && Date.now() - (battle.bp || 0) > 120) { battle.bp = Date.now(); opts.beep(520 + Math.random() * 80, 0.04); }
      if (!(B.left[k] > 0)) { k = Object.keys(B.left).find(q => B.left[q] > 0) || null; battle.sel = k; world.battleSel(k); }
      renderWorldBar();
    }
    function flushDeploy() { if (battle && battle.pend && battle.pend.length) opts.send({ type: 'farmaDeploy', d: battle.pend.splice(0, 60) }); }
    /** bitka je gotova (sve srušeno, isteklo vrijeme, svi pali ili "Završi"): javi serveru do kojeg tika */
    function battleOver() {
      if (!battle || !battle.live) return;
      const B = world.battleNow();
      battle.live = false; battle.wait = true; clearInterval(battle.iv);
      while (battle.pend.length) flushDeploy();
      opts.send({ type: 'farmaAttackEnd', T: B ? B.t : 0 });
      if (opts.sound) { const z = B ? (F.bkPct(B) >= 50) + (B.S[0].hp <= 0) : 0; if (z) { opts.beep(660, 0.1); setTimeout(() => opts.beep(880, 0.1), 120); } else opts.beep(220, 0.3); }
      if (!closed) render(true);
    }
    const wFarm = () => visit ? visit.f : f;
    const seedOf = () => F.CROPS[seed] && F.CROPS[seed].lv <= f.lv ? seed : 'psenica';
    function counts(t) {
      return {
        ready: f.plots.filter(p => { const s = F.plotState(p, t); return s === 'ready' || s === 'wilt'; }).length,
        empty: f.plots.filter(p => !p.c && !p.r).length,
        trees: f.trees.filter(x => x && t >= F.treeReady(x)).length,
        hungry: f.pens.filter(x => x && !F.penReady(x)).length,
        pens: f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length,
        bld: Object.values(f.bld).reduce((a, b) => a + (b.br ? 0 : b.q.filter(j => t >= j.e).length), 0),
        br: F.brodReady(f, t),
        ev: f.ar && f.ar.ev && t >= f.ar.ev.e ? 1 : 0,
      };
    }
    function renderWorldBar() {
      const tb = $('.fm-wtb'), pb = $('.fm-wbar');
      const zoom = `<button class="fm-zb" data-a="zin" aria-label="Približi">＋</button><button class="fm-zb" data-a="zout" aria-label="Udalji">－</button><button class="fm-zb" data-a="zc" aria-label="Na sredinu">🎯</button>`;
      if (visit && visit.scout) { // ⚔️ izviđanje i bitka
        const V = visit.f.vb || { l: 1, u: 0, n: 0, o: [] };
        if (battle && (battle.live || battle.wait) && !battle.done) {
          const B = world.battleNow();
          if (B) {
            const pct = F.bkPct(B), z = (pct >= 50 ? 1 : 0) + (B.S[0].hp <= 0 ? 1 : 0) + (pct >= 100 ? 1 : 0), left = Math.max(0, Math.ceil((B.T - B.t) * F.BK.dt));
            const any = Object.values(B.left).some(n => n > 0);
            tb.innerHTML = `<div class="fm-wl"><span class="fm-wtip fm-bhud"><b>⚔️ ${esc(visit.name)}</b><br><span class="fm-bstar">${'★'.repeat(z)}<i>${'★'.repeat(3 - z)}</i></span> <b>${pct} %</b> · ⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span>${battle.live ? '<button class="small ghost" data-a="bend">🏳️ Završi bitku</button>' : '<span class="fm-wtip">⏳ Računam ishod…</span>'}</div><div class="fm-wr">${zoom}</div>`;
            if (battle.live) {
              // gumbi se mijenjaju na mjestu (bez novog HTML-a), da klik ne promaši dok se brojevi mijenjaju
              const ks = Object.keys(B.left).filter(k => B.left[k] > 0 || B.sent[k]), cur = pb.querySelectorAll('.fm-tc');
              if (pb.classList.contains('fm-bbar') && cur.length === ks.length && [...cur].every((e, i) => e.dataset.k === ks[i])) {
                cur.forEach(e => { const k = e.dataset.k; e.classList.toggle('on', battle.sel === k); e.classList.toggle('off', !(B.left[k] > 0)); e.querySelector('b').textContent = '×' + B.left[k]; });
                const hn = pb.querySelector('.fm-thint'), ht = any ? (battle.sel ? `Dodirni kartu izvan crvene zone da spustiš: <b>${esc(F.TROOPS[battle.sel].n)}</b>${F.TROOPS[battle.sel].sea ? ' (samo na moru)' : ''}. Drži prst (i povlači) za više.` : 'Odaberi vojnika.') : 'Svi su vojnici na bojištu.';
                if (hn && hn.__t !== ht) { hn.innerHTML = ht; hn.__t = ht; }
                pb.classList.remove('hid');
                return;
              }
              pb.__h = null;
              pb.innerHTML = `<div class="fm-tcs">${Object.keys(B.left).filter(k => B.left[k] > 0 || B.sent[k]).map(k => `<button class="fm-tc${battle.sel === k ? ' on' : ''}${B.left[k] > 0 ? '' : ' off'}" data-a="bsel" data-k="${k}" title="${esc(F.TROOPS[k].n)}"><span>${F.TROOPS[k].e}</span><b>×${B.left[k]}</b></button>`).join('')}</div><small class="fm-thint">${any ? (battle.sel ? `Dodirni kartu izvan crvene zone da spustiš: <b>${esc(F.TROOPS[battle.sel].n)}</b>${F.TROOPS[battle.sel].sea ? ' (samo na moru)' : ''}. Drži prst (i povlači) za više.` : 'Odaberi vojnika.') : 'Svi su vojnici na bojištu.'}</small>`;
              pb.classList.remove('hid'); pb.classList.add('fm-bbar');
            } else pb.classList.add('hid');
            return;
          }
        }
        pb.classList.remove('fm-bbar');
        if (battle && !battle.done) tb.innerHTML = `<div class="fm-wl"><span class="fm-wtip">⏳ Bitka počinje…</span></div><div class="fm-wr">${zoom}</div>`;
        else if (battle) tb.innerHTML = `<div class="fm-wl"><span class="fm-wtip">${zvj(battle.res.z)} Srušeno ${battle.res.pct} %</span><button class="small" data-a="bres">📜 Rezultat</button><button class="small ghost" data-a="scoutEnd">🏡 Kući</button></div><div class="fm-wr">${zoom}</div>`;
        else tb.innerHTML = `<div class="fm-wl"><span class="fm-wtip">🏯 ${V.l} · 🏅 ${num(V.u)} · 🪖 posada ${V.n} · 🧱 ${V.o.length} obrana<br>💰 Možeš oteti do <b>${num(visit.loot)} 🪙</b>${visit.kind === 'gusari' ? '' : ' + stvari'}</span>
          <button class="small fm-pulse" data-a="attack">⚔️ Napadni!</button>${visit.kind !== 'gusari' && f.vb && f.vb.nk > 0 ? `<button class="small fm-nuke" data-a="attack" data-nk="1" title="Prije bitke sve zgrade i posada ostanu na ${Math.round(F.NUKE.left * 100)} % snage">☢️ S nuklearkom</button>` : ''}${visit.kind === 'trazi' ? `<button class="small ghost" data-a="vnext" ${f.c < F.VB.find * F.vbLv(f) ? 'disabled' : ''}>⏭ Dalje (${F.VB.find * F.vbLv(f)} 🪙)</button>` : ''}<button class="small ghost" data-a="scoutEnd">✕ Odustani</button></div><div class="fm-wr">${zoom}</div>`;
        pb.classList.add('hid');
        return;
      }
      if (visit) {
        const w = Math.min(visit.left, F.waterable(visit.f, nowS()).length), hung = visit.f.pens.filter(x => x && F.ANIMALS[x.k].f && !x.t).length;
        tb.innerHTML = `<div class="fm-wl"><span class="fm-wtip">${visit.left > 0 ? (w ? `💧 Klikni usjev s kanticom 🚿 i zalij ga. Danas još: <b>${w}</b>` : (hung ? `🌾 Gladne životinje (${hung}) možeš nahraniti svojom hranom.` : 'Ovdje sad nema ništa za zalijevanje.')) : 'Danas si ovom susjedu već pomogao/la. 🙏'}</span>${w ? `<button class="small" data-a="waterAll">Zalij sve (${w})</button>` : ''}<button class="small ghost fm-wb" data-a="raidSheet" title="Nepodopština (za novčiće)">😈 Nepodopština</button>${visit.f.ar && visit.f.ar.ev && visit.f.ar.ev.e > nowS() ? `<button class="small fm-wb fm-pulse" data-a="varena">🎟️ ${F.EVENTS[visit.f.ar.ev.k].n}</button>` : ''}${visit.f.vb && f.vb ? `<button class="small ghost fm-wb" data-a="vfriend" title="Napadni susjedovu tvrđavu na Školjiću">⚔️ Napadni tvrđavu</button>` : ''}</div><div class="fm-wr">${zoom}</div>`;
        pb.classList.add('hid');
        return;
      }
      const c = counts(nowS()), all = c.ready + c.trees + c.pens + c.bld + c.br;
      const sd = seedOf();
      const wt = F.weatherAt(nowS()), WT = F.WEATHER[wt.k];
      tb.innerHTML = `<div class="fm-wl">
          <button class="fm-wth" data-a="weather" title="${WT.n}: ${WT.d}" aria-label="Vrijeme: ${WT.n}">${WT.e} <small>${WT.n} · ${WT.d}</small></button>
          <button class="fm-seed" data-a="seeds" title="Sjeme za prazna polja">${I[sd].e} <span>${I[sd].n}</span> <small>${F.CROPS[sd].c} 🪙</small> ▾</button>
          ${c.empty ? `<button class="small ghost fm-wb" data-a="plantAll">🌱 Posadi (${c.empty})</button>` : ''}
          ${all ? `<button class="small fm-wb fm-pulse" data-a="takeAll">✨ Skupi sve (${all})</button>` : ''}
          ${c.hungry ? `<button class="small ghost fm-wb" data-a="feedAll">🌾 Nahrani (${c.hungry})</button>` : ''}
          ${f.lv >= F.FISHING.lv ? `<button class="small ghost fm-wb" data-a="fishSheet" title="Pecanje">🎣 Pecaj (${F.baitOf(f, nowS()).n})</button>` : ''}
        </div>
        <div class="fm-wr">${f.lv >= 3 || Object.keys(f.bld).length ? `<button class="small ghost fm-wb fm-mj" data-a="majstor" title="Majstor i nadogradnje">👷 ${F.upsOf(f).length ? fmtLeft(Math.min(...F.upsOf(f).map(u => u.e)) - nowS()) : F.builders(f) > 1 ? '2' : ''}</button>` : ''}${f.lv >= F.SELO.lv ? `<button class="small ghost fm-wb fm-sel" data-a="selo" title="Selo i vijeće">${F.RANKS[F.rankOf(F.selOf(f).n)].e} ${Math.floor(F.selOf(f).n)}${F.selOf(f).b >= 1 ? ' 💰' : ''}</button>` : ''}${f.vb ? `<button class="small ghost fm-wb fm-vbb" data-a="vojska" title="Tvrđava i vojska">⚔️ ${F.armySpace(f.vb)}/${F.TVR[f.vb.l].cap}${f.vb.sh > nowS() ? ' 🛡' : ''}${F.queueSpace(f.vb) ? ' ⏳' : ''}</button>` : ''}${f.i3 ? `<button class="small ghost fm-wb" data-a="arena" title="Arena na Brijunu">🏛️ ${f.ar.l}/${F.ARENA.length - 1}${f.ar.e ? ' 👷' : ''}${f.ar.ev ? (c.ev ? ' 🪙' : ' 🎭') : ''}</button><button class="small ghost fm-wb" data-a="luka" title="Luka i brodovi">⛵ ${f.br.v.filter(x => !x).length}/${f.br.v.length}${c.br ? ' 📦' : ''}</button>` : ''}<button class="small fm-wb" data-a="shop">🛒 Gradi</button>${f.gr ? `<button class="small ghost fm-wb" data-a="grad" title="Novigrad">${F.GRSTUP[f.gr.z].e} ${Math.floor(f.gr.n)}${F.grCash(f) >= 100 ? ' 🪙' : ''}</button>` : ''}${f.tu ? `<button class="small ghost fm-wb" data-a="turisti" title="Turisti na Brijunu">🧳 ${f.tu.g.length}/${F.tuMax(f)}${F.tuReady(f, nowS()) ? ' 🪙' : ''}</button>` : ''}${f.sf || f.kam || f.isk || f.muz ? `<button class="small ghost fm-wb" data-a="otok" title="Brijun: safari, kamenolom, iskopine i muzej">🏝️${f.sf && F.sfReady(f, nowS()) ? ' 🍼' : ''}${f.kam && f.kam.j && nowS() >= f.kam.j.e ? ' 🪨' : ''}${f.sf && Object.values(f.sf.z).some(Z => !(Z.g > nowS())) ? ' 🥕' : ''}</button>` : ''}<button class="small ${edit ? '' : 'ghost '}fm-wb" data-a="edit">✋ ${edit ? 'Gotovo' : 'Uredi'}</button>${zoom}</div>`;
      if (place) {
        const cost = place.move ? '' : place.w === 'p' ? ((f.fp || 0) > 0 ? ' · 🎁 besplatno' : ` · ${num(F.plotCost(f.plots.length))} 🪙`) : place.cost != null ? ` · ${num(place.cost)} 🪙` : '';
        pb.innerHTML = `<span><b>${place.emoji} ${esc(place.label)}${cost}</b><small>${place.move ? 'Dodirni novo mjesto' : 'Dodirni slobodno mjesto na zemlji'}</small></span><button class="small" data-a="placeEnd">${place.keep ? 'Gotovo' : 'Odustani'}</button>`;
        pb.classList.remove('hid');
      } else if (edit) {
        pb.innerHTML = '<span>✋ <b>Uređivanje</b><small>Dodirni nešto na imanju da ga premjestiš ili ukloniš.</small></span><button class="small" data-a="edit">Gotovo</button>';
        pb.classList.remove('hid');
      } else if (f.lv < 2 && f.st.h < 4 && !tipSeen) {
        pb.innerHTML = `<span><b>👋 Dobro došao/la na svoju stanciju!</b><small>Dodirni zrelu pšenicu ✨ da je ubereš, a prazno polje da posadiš sjeme. Povuci prstom (ili mišem) za pomicanje, a s dva prsta (ili kotačićem) zumiraš. U 🛒 Gradi kupuješ nova polja, stabla, životinje i ukrase.</small></span><button class="small" data-a="tipOk">U redu</button>`;
        pb.classList.remove('hid');
      } else pb.classList.add('hid');
    }
    function startPlace(p) {
      place = p; sheet = null; edit = false;
      const bri = p.w === 'n' || p.w === 'x' || (p.move && (p.move.w === 'n' || !!F.brgOf(p.move.w))); // safari, kamenolom, iskopine i muzej samo na Brijunu
      p.bri = bri; const nov = p.w === 'gc' || p.w === 'gb' || (p.move && p.move.w === 'g'); p.nov = nov; // grad samo u Novigradu
      const isl = ['v', 'o', 'k'].includes(p.w) || (p.move && ['v', 'o', 'k'].includes(p.move.w)); // tvrđava i obrane samo na Školjiću
      p.ok = (x, y) => F.fits(f, x, y, p.sw, p.sh, p.move ? { w: p.move.w, i: p.move.i } : null) && (!isl || F.onIsleRect(x, y, p.sw, p.sh)) && (!bri || F.onBrijunRect(x, y, p.sw, p.sh)) && (!nov || F.onNovi(x, y, p.sw, p.sh));
      world.setMode({ place: { sw: p.sw, sh: p.sh, emoji: p.emoji, move: p.move, ok: p.ok } });
      render(true);
    }
    function endPlace() { place = null; world.setMode(null); render(true); }
    const objLabel = o => o.w === 'c' ? ['🛣️', 'Cesta'] : o.w === 'g' ? [F.GRAD[o.k].e, F.GRAD[o.k].n] : o.w === 'p' ? ['🟫', 'Polje'] : o.w === 't' ? [F.TREES[f.trees[o.i].k].e, F.TREES[f.trees[o.i].k].n] : o.w === 'a' ? [F.ANIMALS[f.pens[o.i].k].e, F.ANIMALS[f.pens[o.i].k].n]
      : o.w === 'b' ? [F.BUILDINGS[o.i].e, F.BUILDINGS[o.i].n] : o.w === 'h' ? ['🏡', 'Kuća'] : o.w === 's' ? ['📦', 'Skladište'] : o.w === 'v' ? ['🏯', 'Tvrđava'] : o.w === 'r' ? ['🏛️', 'Arena'] : o.w === 'u' ? ['⛵', 'Luka'] : F.brgOf(o.w) ? [F.BRG[F.brgOf(o.w)].e, F.BRG[F.brgOf(o.w)].n] : o.w === 'n' ? [F.SAFARI[o.i].e, 'Safari: ' + F.SAFARI[o.i].n] : o.w === 'k' ? [F.VOJARNE[o.i].e, F.VOJARNE[o.i].n] : o.w === 'o' ? [F.DEF[o.k].e, F.DEF[o.k].n] : [F.DECOS[o.k].e, F.DECOS[o.k].n];
    // miš preko polja, stabla, životinje ili zgrade: mali natpis s imenom i vremenom (prijedlog #38)
    let hovEl = null;
    function hoverText(F0, o, t) {
      const left = e => t >= e ? null : fmtLeft(e - t);
      if (o.w === 'p') {
        const p = F0.plots[o.i], st = F.plotState(p, t);
        if (st === 'empty') return '🟫 Prazno polje';
        if (st === 'ruin') return `${p.r === 'v' ? '🐗' : p.r === 'm' ? '❄️' : p.r === 't' ? '🧊' : p.r === 's' ? '🦗' : p.r === 'n' ? '🦫' : p.r === 'o' ? '⛈️' : '🐦'} <b>${p.r === 'm' ? 'Smrznuto polje' : 'Uništeno polje'}</b> · dodirni da ga urediš`;
        const I0 = I[p.c] || { e: '🌱', n: p.c };
        return `${I0.e} <b>${esc(I0.n)}</b> · ` + (st === 'grow' ? `⏱ još ${left(F.readyAt(p))}${p.w ? ' 💧' : ''}${p.g ? ' 🧪' : ''}` : st === 'ready' ? '✨ zrelo' : '🥀 uvenulo');
      }
      if (o.w === 't') { const tr = F0.trees[o.i], T = F.TREES[tr.k], l = left(F.treeReady(tr)); return `${T.e} <b>${esc(T.n)}</b> · ${l ? '⏱ još ' + l : '✨ plodovi su zreli'}`; }
      if (o.w === 'a') { const pn = F0.pens[o.i], A = F.ANIMALS[pn.k], r = F.penReady(pn); return `${A.e} <b>${esc(A.n)}</b> · ${!r ? '🌾 gladna' : left(r) ? '⏱ još ' + left(r) : '✨ gotovo'}`; }
      if (o.w === 'b') { const B = F.BUILDINGS[o.i], q = (F0.bld[o.i] || { q: [] }).q; const dn = q.filter(j => t >= j.e).length; return `${B.e} <b>${esc(B.n)}</b> ★${F.bLv(F0.bld[o.i])}` + (dn ? ` · ✨ gotovo: ${dn}` : q.length ? ` · ⏱ još ${left(q[0].e)}` : ''); }
      if (o.w === 'h') { const H0 = F.houseOf(F0); return `${H0.e} <b>${esc(H0.n)}</b> · 🍀 ${Math.round(H0.luck * 100)} %${F0.zid ? ` · 🧱 zid ${F0.zid}` : ''}`; }
      if (o.w === 's') { const u = (F0.ups || []).find(x => x.k === 's'); return `📦 <b>Skladište</b>${F0.skl ? ' · razina ' + F0.skl : ''}${u ? ` · 👷 još ${left(u.e)}` : ''}`; }
      if (o.w === 'v') { const V = F0.vb; return V ? `🏯 <b>Tvrđava</b> · razina ${V.l}${V.sh > t ? ' · 🛡 štit ' + fmtLeft(V.sh - t) : ''}${F0 === f ? ` · 🪖 ${F.armySpace(V)}/${F.TVR[V.l].cap}` : ''}` : ''; }
      if (o.w === 'r') { const A = F0.ar; return A ? `🏛️ <b>Arena</b> · faza ${A.l}/${F.ARENA.length - 1}${A.e > t ? ` · 👷 još ${left(A.e)}` : ''}${A.ev && A.ev.e > t ? ` · ${F.EVENTS[A.ev.k].e} ${F.EVENTS[A.ev.k].n} još ${left(A.ev.e)}` : ''}` : ''; }
      if (o.w === 'u') { const v = (F0.br && F0.br.v) || []; return `⛵ <b>Luka</b> · brodova: ${v.length}, na putu: ${v.filter(x => x && t < x.e).length}`; }
      if (o.w === 'q') { const J = F0.kam && F0.kam.j; return `⛏️ <b>Kamenolom</b> · razina ${F0.kam.l}${J ? (t >= J.e ? ' · 🪨 kamen čeka' : ` · 👷 još ${left(J.e)}`) : ''}`; }
      if (o.w === 'c') return '🛣️ Cesta';
      if (o.w === 'g') { const b = F0.gr.b[o.i], B = F.GRAD[o.k]; return b ? `${B.e} <b>${o.k === 'kuca' ? F.GRKUCA[b.l].n : B.n}</b>${b.s ? ` ★${b.l}` : ''}${b.e > t ? ` · 👷 još ${left(b.e)}` : ''}` : ''; }
      if (o.w === 'j') return `🏺 <b>Iskopine</b>${F0 === f ? ` · lopatica: ${F.iskLop(f, t).n}/${F.ISK.max}` : ''}`;
      if (o.w === 'm') return `🖼️ <b>Muzej</b> · predmeta: ${F0 === f ? F.artN(f) : F0.muz.n}/${Object.keys(F.ART).length}`;
      if (o.w === 'n') { const A = F.SAFARI[o.i], Z = F0.sf && F0.sf.z[o.i]; return Z ? `${A.e} <b>${A.n}</b> · ${Z.v.length}/${F.SF.max}${Z.g > t ? ` · site još ${left(Z.g)}` : ' · 🥕 gladne'}${Z.b ? (t >= Z.b.e ? ' · 🍼 mladunče!' : ` · 🍼 ${left(Z.b.e)}`) : ''}` : ''; }
      if (o.w === 'k') { const V = F.VOJARNE[o.i], B = F0.vb && F0.vb.b && F0.vb.b[o.i], q = (B && B.q) || []; return V ? `${V.e} <b>${esc(V.n)}</b> · ${F.TROOPS[o.i].e}${q.length ? ` · ⏳ ${q.length}, još ${fmtLeft(q[q.length - 1] - t)}` : ''}` : ''; }
      if (o.w === 'o') { const q = F0.vb && F0.vb.o[o.i], D0 = F.DEF[o.k]; return q && D0 ? `${D0.e} <b>${esc(D0.n)}</b> ★${q[3] || 1}` : ''; }
      const D = F.DECOS[o.k]; return D ? `${D.e} <b>${esc(D.n)}</b>${D.g ? ' · ' + guardTxt(o.k, F0) : ''}` : '';
    }
    function onHover(o, xy) {
      const F0 = wFarm();
      const txt = o && F0 && !place && !sheet ? hoverText(F0, o, nowS()) : '';
      if (!txt) { if (hovEl) hovEl.hidden = true; return; }
      if (!hovEl) { hovEl = document.createElement('div'); hovEl.className = 'fm-hov'; $('.fm-world').appendChild(hovEl); }
      const r = $('.fm-world').getBoundingClientRect();
      hovEl.innerHTML = txt; hovEl.hidden = false;
      hovEl.style.left = Math.min(xy[0] - r.left + 14, r.width - hovEl.offsetWidth - 6) + 'px';
      hovEl.style.top = Math.max(4, xy[1] - r.top - hovEl.offsetHeight - 12) + 'px';
    }
    function onTap(h, tile) {
      if (hovEl) hovEl.hidden = true;
      if (h.wild && !visit && !place && !edit) { sheet = { k: 'catch', t: h.wild.t }; return render(true); }
      if (!f || closed) return;
      if (h.lost && !visit && !place && !edit) { fx(F.TUR_LOST[h.lost.o]); return send({ type: 'tuNasao', id: h.lost.id, x: h.lost.x, y: h.lost.y }); }
      if (h.tur && !visit && !place && !edit) { sheet = { k: 'turisti', id: h.tur.id }; return render(true); }
      if (battle && battle.live) { if (h.fx != null) deployAt(h.fx, h.fy); return; }
      if (visit && visit.scout) return;
      if (visit) {
        if (h.o && h.o.w === 'r' && visit.f.ar && visit.f.ar.ev) opts.send({ type: 'farmaArena', id: visit.id });
        if (h.o && h.o.w === 'p') opts.send({ type: 'farmaWater', id: visit.id, i: [h.o.i] });
        if (h.o && h.o.w === 'a') { const pn = visit.f.pens[h.o.i]; if (pn && !F.penReady(pn)) opts.send({ type: 'farmaFeed', id: visit.id, i: [h.o.i] }); }
        return;
      }
      const t = nowS();
      if (place) {
        const [x, y] = [tile.x, tile.y];
        if (!place.ok(x, y)) return opts.toast(!F.inLand(f, x, y) ? 'To nije tvoja zemlja.' : (['v', 'o', 'k'].includes(place.w) || (place.move && ['v', 'o', 'k'].includes(place.move.w))) && !F.onIsle(x, y) ? 'Vojne zgrade stoje samo na Školjiću.' : place.nov && !F.onNovi(x, y) ? 'Grad se gradi samo u Novigradu.' : place.bri ? 'Treba 3 × 3 slobodna mjesta na Brijunu.' : 'Tu je već nešto.');
        if (place.move) { send({ type: 'move', what: place.move.w, i: place.move.i, x, y }); return endPlace(); }
        const a = place.w === 'gc' ? { type: 'grCesta' } : place.w === 'gb' ? { type: 'grGradi', k: place.k } : place.w === 'x' ? { type: 'gradiB', k: place.k } : place.w === 'n' ? { type: 'nastamba', k: place.k } : place.w === 'k' ? { type: 'vojarna', k: place.k } : place.w === 'v' ? { type: 'tvrdava' } : place.w === 'o' ? { type: 'obrana', k: place.k } : place.w === 's' ? { type: 'up', k: 's' } : place.w === 'p' ? { type: 'buyPlot' } : place.w === 't' ? { type: 'tree', k: place.k } : place.w === 'a' ? { type: 'animal', k: place.k } : place.w === 'b' ? { type: 'build', b: place.k } : { type: 'deco', k: place.k };
        send(Object.assign(a, { x, y }));
        if (!place.keep) endPlace();
        return;
      }
      const o = h.o;
      if (!o) {
        if (!h.land && h.map) { sheet = { k: 'land', isle: !!h.isle, brijun: !!h.brijun, novi: !!h.novi }; return render(true); }
        if (h.land && edit) return;
        return;
      }
      if (o.w === 'r') { sheet = { k: 'arena' }; return render(true); }
      if (o.w === 'u') { sheet = { k: 'luka' }; return render(true); }
      if (o.w === 'g') { sheet = { k: o.k === 'vijecnica' ? 'grad' : 'grb', id: o.i, o }; opts.send({ type: 'farmaOpen' }); return render(true); }
      if (edit) { sheet = { k: 'edit', o }; return render(true); }
      if (o.w === 'n') { sheet = { k: 'safari', z: o.i, o }; return render(true); }
      if (F.brgOf(o.w)) { sheet = { k: F.brgOf(o.w), o }; return render(true); }
      if (o.w === 'p') {
        const p = f.plots[o.i], s = F.plotState(p, t);
        if (s === 'ruin') return send({ type: 'clear', i: o.i });
        if (s === 'empty') return send({ type: 'plant', i: [o.i], c: seedOf() });
        if (s === 'ready' || s === 'wilt') return send({ type: 'harvest', i: [o.i] });
        sheet = { k: 'grow', i: o.i, o }; return render(true);
      }
      if (o.w === 't') { const tr = f.trees[o.i]; if (t >= F.treeReady(tr)) return send({ type: 'pick', i: [o.i] }); sheet = { k: 'info', o }; return render(true); }
      if (o.w === 'a') {
        const r = F.penReady(f.pens[o.i]);
        if (!r) return send({ type: 'feed', i: [o.i] });
        if (t >= r) return send({ type: 'collect', i: [o.i] });
        sheet = { k: 'info', o }; return render(true);
      }
      if (o.w === 's') { sheet = { k: 'skl', o }; return render(true); }
      if (o.w === 'v') { sheet = { k: 'tvrdava', o }; return render(true); }
      if (o.w === 'k') { sheet = { k: 'vojarna', t: o.i, o }; return render(true); }
      if (o.w === 'o') { sheet = { k: 'obrana', i: o.i, o }; return render(true); }
      if (o.w === 'b') { const b = f.bld[o.i]; if (!b.br && b.q.some(j => t >= j.e)) send({ type: 'takeOut', b: o.i }); sheet = { k: 'bld', b: o.i, o }; return render(true); }
      sheet = { k: 'edit', o }; render(true);
    }

    // ---------- donji izbornik (sheet) ----------
    // bez kvačica i malim slovima, da "psenica" nađe "Pšenica"
    const seekNorm = v => String(v).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    function sheetHtml() {
      if (!sheet || !f) return '';
      if (sheet.k === 'chat') return chatSheet();
      if (sheet.k === 'raid') return raidSheet();
      if (sheet.k === 'vojska') return vojskaSheet();
      if (sheet.k === 'tvrdava') return tvrdavaSheet();
      if (sheet.k === 'vojarna') return vojarnaSheet();
      if (sheet.k === 'obrana') return obranaSheet();
      if (sheet.k === 'bitka') return bitkaSheet();
      if (sheet.k === 'catch') return catchSheet();
      if (sheet.k === 'fish') return fishSheet();
      if (sheet.k === 'trade') return tradeSheet();
      if (sheet.k === 'weather') return weatherSheet();
      if (sheet.k === 'lvup') return lvUpSheet();
      if (sheet.k === 'burza') return burzaSheet();
      if (sheet.k === 'kripto') return kriptoSheet();
      if (sheet.k === 'klan') return klanSheet();
      if (sheet.k === 'arena') return arenaSheet();
      if (sheet.k === 'luka') return lukaSheet();
      if (sheet.k === 'safari') return safariSheet();
      if (sheet.k === 'otok') return otokSheet();
      if (sheet.k === 'grad') return gradSheet();
      if (sheet.k === 'grb') return grbSheet();
      if (sheet.k === 'turisti') return turistiSheet();
      if (sheet.k === 'kam') return kamSheet();
      if (sheet.k === 'isk') return iskSheet();
      if (sheet.k === 'muz') return muzSheet();
      if (sheet.k === 'selo') return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>🏘️ Selo i vijeće</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${seloHtml()}</div></div>`;
      if (sheet.k === 'majstor') return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>👷 Majstor i nadogradnje</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${majstorHtml()}</div></div>`;
      if (sheet.k === 'name') return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>🏷️ Ime imanja</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl"><p class="muted fm-note">Daj svom imanju ime, kao da osnivaš svoje selo ili grad. Vide ga i susjedi kad te posjete.</p><div class="fm-row"><input class="fm-nmi" maxlength="${F.NAME_MAX}" placeholder="${F.NAME}" value="${esc(f.nm || '')}" style="flex:1;min-width:0"><button class="small" data-a="nmSave">Spremi</button></div>${f.nm ? `<div class="fm-row"><button class="ghost" data-a="nmReset" style="flex:1">Vrati na ${F.NAME}</button></div>` : ''}</div></div>`;
      if (sheet.k === 'skl') return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>📦 Skladište${f.skl ? ' · razina ' + f.skl : ' (gradi se)'}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl"><p class="muted fm-note">Spremište: <b>${F.invCount(f)} / ${f.cap}</b>. Skladište daje ${f.skl ? `+${F.SKL[f.skl].cap}` : 'još ništa'} mjesta.</p>${upRow('s')}<div class="fm-row"><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button></div></div></div>`;
      const L = f.lv;
      const row = (data, e, n, lv, sub, cost, on, off) => `<button class="fm-opt${on ? ' on' : ''}" ${data} ${lv > L || off ? 'disabled' : ''}><span class="fm-oe">${e}</span><span class="fm-ot"><b>${n}</b><small>${lv > L ? '🔒 razina ' + lv : sub}</small></span>${cost != null ? `<span class="fm-oc">${num(cost)} 🪙</span>` : ''}</button>`;
      const moveBtns = (o, rm) => `<div class="fm-row"><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button>${rm ? `<button class="ghost" data-a="remove" style="flex:1">🗑 ${rm}</button>` : ''}</div>`;
      let title = '', list = '';
      if (sheet.k === 'seed') {
        title = 'Odaberi sjeme';
        // v2.36.1 (Ivan): koliko je praznih polja i koliko čega posaditi odjednom
        const empty = f.plots.filter(p => !p.c && !p.r).length, q = sheet.q || (sheet.q = {}), tot = Object.values(q).reduce((a, b) => a + b, 0), cost = Object.keys(q).reduce((a, k) => a + q[k] * F.CROPS[k].c, 0);
        list = `<p class="fm-left">🟫 Prazna polja: <b>${empty}</b>${empty ? ` · odabrano <b class="fm-qt">${tot}</b>` : ''}</p><p class="muted fm-note">${empty ? 'Dodirni usjev da ga odabereš za sadnju jednim dodirom, ili klizačem složi koliko čega želiš posaditi odjednom.' : 'Nema praznih polja. Dodirni usjev da ga odabereš za sljedeću sadnju.'}</p>`;
        // v2.46.0 (prijedlog #47): tražilica sjemena, jer kultura ima sve više
        const qs = seekNorm(sheet.s || '');
        list += `<input class="fm-seek" type="search" placeholder="🔍 Traži sjeme…" value="${esc(sheet.s || '')}" aria-label="Traži sjeme" autocomplete="off"><p class="muted fm-note fm-seek0"${Object.keys(F.CROPS).some(k => seekNorm(I[k].n + ' ' + k).includes(qs)) ? ' hidden' : ''}>Nema sjemena s tim imenom.</p>`;
        list += Object.keys(F.CROPS).map(k => { const C = F.CROPS[k], n = q[k] || 0, lock = C.lv > L, nm = seekNorm(I[k].n + ' ' + k);
          return `<div class="fm-seedr" data-nm="${esc(nm)}"${qs && !nm.includes(qs) ? ' hidden' : ''}>${row(`data-pick="${k}"`, I[k].e, I[k].n, C.lv, `${fmtDur(C.m)} · urod ${C.y} × ${I[k].p} 🪙 · ${C.xp} ⭐`, C.c, k === seed)}${!lock && empty ? `<div class="fm-qty${n ? ' on' : ''}"><input type="range" class="fm-sl" min="0" max="${empty}" step="1" value="${n}" data-sr="${k}" aria-label="Koliko posaditi: ${esc(I[k].n)}"><b>${n}</b><button class="small ghost" data-sq="${k}" data-d="${empty}">Sve</button></div>` : ''}</div>`; }).join('');
        if (empty) list += `<button class="fm-plsel" data-a="plantSel" ${tot && f.c >= cost ? '' : 'disabled'}>🌱 Posadi odabrano (${tot}) · ${num(cost)} 🪙</button>`;
      } else if (sheet.k === 'shop') {
        title = '🛒 Gradi i sadi';
        const cat = sheet.cat || 'polja';
        const cats = [['polja', '🟫 Polja'], ['stabla', '🌳 Stabla'], ['zivotinje', '🐓 Životinje'], ['zgrade', '🏭 Zgrade'], ['majstor', '👷 Nadogradnje'], ['ukrasi', '🌼 Ukrasi'], ['selo', '🏘️ Selo'], ['vojska', '⚔️ Vojska'], ...(L >= F.NOVI.lv - 1 ? [['grad', '🏙️ Grad']] : []), ...(L >= F.LV_OLD ? [['safari', '🏝️ Brijun']] : []), ['zemlja', '🗺️ Zemlja']];
        list = `<div class="fm-cats">${cats.map(([k, n]) => `<button class="small ${cat === k ? '' : 'ghost'}" data-cat="${k}">${n}</button>`).join('')}</div>`;
        if (cat === 'polja') {
          const n = f.plots.length, mx = F.plotsMax(L);
          const fp = f.fp || 0;
          list += `<p class="muted fm-note">🎁 Svakih ${F.PLOT5} razina dobiješ ${F.PLOT5} besplatnih polja.${fp ? ` Sad imaš <b>${fp}</b> besplatnih.` : ''}</p>`;
          list += row('data-shop="p:polje"', '🟫', fp ? `Novo polje (🎁 besplatno, još ${fp})` : 'Novo polje', 1, n < mx ? `imaš ${n} od ${mx} (više na višim razinama)` : n >= F.MAX.plots ? 'imaš najviše polja' : `imaš ${n}, novo na razini ${L + 1}`, fp ? 0 : F.plotCost(n), false, n >= mx);
        } else if (cat === 'stabla') {
          const n = f.trees.length, mx = F.treesMax(L);
          list += `<p class="muted fm-note">${L < 4 ? 'Voćnjak se otvara na razini 4.' : `Stabala: ${n} od ${mx}.`} Stabla daju plod iznova i ne propadaju.</p>`;
          list += Object.keys(F.TREES).map(k => { const T = F.TREES[k]; return row(`data-shop="t:${k}"`, T.e, T.n, T.lv, `svakih ${fmtDur(T.h * 60)} · ${T.y} × ${I[T.it].e} ${I[T.it].p} 🪙`, T.c, false, n >= mx || f.c < T.c); }).join('');
        } else if (cat === 'zivotinje') {
          const n = f.pens.length, mx = F.pensMax(L);
          list += `<p class="muted fm-note">${L < 2 ? 'Štala se otvara na razini 2.' : `Životinja: ${n} od ${mx}.`}</p>`;
          list += Object.keys(F.ANIMALS).map(k => { const A = F.ANIMALS[k]; return row(`data-shop="a:${k}"`, A.e, A.n, A.lv, `${A.f ? 'jede ' + F.fmtNeed(A.f) + ' · ' : 'ne treba hranu · '}${fmtDur(A.m)} → ${A.y} × ${I[A.it].e}`, A.c, false, n >= mx || f.c < A.c); }).join('');
        } else if (cat === 'zgrade') {
          const ks = Object.keys(F.BUILDINGS).filter(k => !f.bld[k]);
          list += ks.length ? ks.map(k => { const B = F.BUILDINGS[k]; return row(`data-shop="b:${k}"`, B.e, B.n, B.lv, '2 × 2 · ' + Object.keys(F.RECIPES).filter(r => F.RECIPES[r].b === k).map(r => I[r].e + ' ' + I[r].n).join(', '), B.c, false, f.c < B.c); }).join('') : '<p class="muted">Sve zgrade su izgrađene. 🎉</p>';
        } else if (cat === 'majstor') {
          list += majstorHtml();
        } else if (cat === 'selo') {
          list += `<p class="muted fm-note">${L < F.SELO.lv ? `🔒 Selo se otvara na razini ${F.SELO.lv}.` : `U kuće se useljavaju stanovnici: plaćaju porez i pomažu imanju. Sad ima mjesta za ${F.housing(f)} ljudi.`}</p>`;
          list += Object.keys(F.DECOS).filter(k => F.DECOS[k].st).map(k => { const D = F.DECOS[k]; return row(`data-shop="d:${k}"`, D.e, D.n, D.lv, `🏠 ${D.st} stanovnika`, D.c, false, f.c < D.c); }).join('');
        } else if (cat === 'vojska') {
          // ⚔️ v2.40: tvrđava i obrane (samo na Školjiću)
          if (!f.vb) {
            const T1 = F.TVR[1];
            list += `<p class="muted fm-note">${!f.i2 ? '🏝️ Tvrđava se gradi na otoku Školjiću: prvo ga kupi (🗺️ Zemlja).' : 'Na Školjiću izgradi tvrđavu: u njoj obučavaš vojnike i s njima napadaš tvrđave drugih igrača i gusara te otimaš novčiće i stvari. Napasti te mogu samo kad i sam/a imaš tvrđavu.'}</p>`;
            list += row('data-shop="v:tvrdava"', '🏯', 'Tvrđava', T1.lv, `2 × 2 na Školjiću · vojska ${T1.cap} · 🛡 6 h štit na početku`, T1.c, false, !f.i2 || f.c < T1.c);
          } else {
            const cl = F.vbClosedCount(f.vb);
            list += `<p class="muted fm-note">Vojarne i obrane stoje samo na Školjiću. Koliko čega smiješ imati ovisi o razini tvrđave (${f.vb.l}).</p><button class="ghost small" data-a="vojska">⚔️ Vojska i napadi</button><h4 class="fm-th">🪖 Vojarne</h4>`;
            list += Object.keys(F.VOJARNE).map(k => { const V = F.VOJARNE[k], T = F.TROOPS[k], has = f.vb.b && f.vb.b[k], lock = T.vl > f.vb.l;
              return `<button class="fm-opt" data-shop="k:${k}" ${lock || has || f.c < V.c ? 'disabled' : ''}><span class="fm-oe">${V.e}</span><span class="fm-ot"><b>${V.n}</b><small>${has ? '✔ izgrađeno' : lock ? `🔒 tvrđava razine ${T.vl}` : `2 × 2 · obučava ${T.e} ${T.n}`}</small></span><span class="fm-oc">${has ? '' : num(V.c) + ' 🪙'}</span></button>`; }).join('');
            list += `<h4 class="fm-th">🛡 Obrane</h4><p class="muted fm-note">🧱 Zidine slaži jednu do druge i zatvori krug oko tvrđave i obrana: što je unutra, pješaci ne mogu napasti dok ne probiju zid. Sad je unutar zidina <b>${cl.n}</b> od ${cl.of} zgrada.</p>`;
            list += Object.keys(F.DEF).map(k => { const D = F.DEF[k], n = F.defCount(f.vb, k), mx = D.max[f.vb.l], lock = D.vl > f.vb.l;
              return `<button class="fm-opt" data-shop="o:${k}" ${lock || n >= mx || f.c < D.c ? 'disabled' : ''}><span class="fm-oe">${D.e}</span><span class="fm-ot"><b>${D.n}</b><small>${lock ? `🔒 tvrđava razine ${D.vl}` : `${n} / ${mx} · ❤️ ${D.hp}${D.dps ? ` · ⚔️ ${D.dps}${D.trap ? ' (jednom)' : D.spl ? ' (sve vrste)' : ''}` : ''}`}</small></span><span class="fm-oc">${num(D.c)} 🪙</span></button>`; }).join('');
          }
        } else if (cat === 'safari') {
          list += `<p class="muted fm-note">${f.i3 ? 'Sve ovo stoji na Brijunu i zauzima 3 × 3 mjesta.' : '🏝️ Prvo kupi otok Brijun (🗺️ Zemlja).'}</p>`;
          list += Object.keys(F.BRG).map(k => { const B = F.BRG[k], hv = f[k], nd = Object.keys(B.need).map(it => ` + ${B.need[it]} ${I[it].e}`).join(''); return row(`data-shop="x:${k}"`, B.e, B.n, B.lv, hv ? '✔ izgrađeno' : { kam: 'radnici kopaju kamen za muzej', isk: 'otkopavaj rimske i pretpovijesne predmete', muz: 'izloži predmete i skupljaj ulaznice' }[k] + (nd ? ` · treba${nd.slice(2)}` : ''), hv ? null : B.c, false, !f.i3 || hv || f.c < B.c || !F.has(f, B.need)); }).join('');
          list += `<h4 class="fm-th">🦓 Safari park</h4><p class="muted fm-note">${f.i3 ? 'Dok su životinje site, posjetitelji plaćaju ulaznice, a dvije životinje mogu dobiti mladunče.' : '🏝️ Safari park se gradi na otoku Brijunu: prvo ga kupi (🗺️ Zemlja).'}</p>`;
          list += Object.keys(F.SAFARI).map(k => { const Z = F.SAFARI[k], hv = f.sf && f.sf.z[k]; return row(`data-shop="n:${k}"`, Z.e, Z.n, Z.lv, hv ? '✔ već je u parku' : `3 × 3 · ${Z.a} 🪙 na sat po životinji`, hv ? null : Z.c, false, !f.i3 || hv || f.c < Z.c); }).join('');
        } else if (cat === 'grad') {
          list += gradShop();
        } else if (cat === 'ukrasi') {
          list += `<p class="muted fm-note">Ukrasi su za ljepotu, a strašilo, pas i gromobran čuvaju imanje od nepodopština susjeda. Staze i suhozid možeš slagati jedan za drugim.</p><p class="muted fm-note">Na imanju: <b>${f.pos.d.length} / ${F.DECO_MAX}</b> (ukrasi i kuće zajedno).</p>`;
          list += Object.keys(F.DECOS).filter(k => !F.DECOS[k].st).map(k => { const D = F.DECOS[k]; return row(`data-shop="d:${k}"`, D.e, D.n, D.lv, D.g ? (F.RAIDS[D.g] ? `🛡 tjera: ${F.RAIDS[D.g].e} ${F.RAIDS[D.g].n.toLowerCase()}` : '🛡 štiti usjeve od tuče 🧊') : k === 'staza' || k === 'suhozid' || k === 'cvijece' ? 'slaži redom' : 'ukras', D.c, false, f.c < D.c); }).join('');
        } else {
          list += landRow() + noviRow() + brijunRow();
        }
      } else if (sheet.k === 'land') {
        title = sheet.novi ? '🏙️ Otok Novigrad' : sheet.brijun ? '🏝️ Otok Brijun' : sheet.isle ? '🏝️ Otok Školjić' : '🗺️ Proširi zemlju'; list = sheet.novi ? noviRow() : sheet.brijun ? brijunRow() : landRow(sheet.isle);
      } else if (sheet.k === 'bld') {
        const B = F.BUILDINGS[sheet.b];
        title = B.e + ' ' + B.n;
        const br = f.bld[sheet.b] && f.bld[sheet.b].br, rc = F.repairCost(sheet.b);
        list = (br ? `<div class="fm-broken"><p>⛈️ <b>Oštećeno u oluji.</b> Dok ne popraviš, ništa se ne radi ni ne vadi.</p><button data-a="repair" data-b="${sheet.b}" ${f.c < rc ? 'disabled' : ''}>🔨 Popravi · ${num(rc)} 🪙</button></div>` : '') + bldHtml(nowS(), sheet.b) + moveBtns(sheet.o);
      } else if (sheet.k === 'info') {
        const o = sheet.o, x = o.w === 't' ? f.trees[o.i] : f.pens[o.i];
        if (!x) return '';
        const D = o.w === 't' ? F.TREES[x.k] : F.ANIMALS[x.k];
        const end = o.w === 't' ? F.treeReady(x) : F.penReady(x);
        title = D.e + ' ' + D.n;
        list = `<p class="muted">${o.w === 't' ? `Daje ${D.y} × ${I[D.it].e} ${I[D.it].n} svakih ${fmtDur(Math.round(D.h * 60))}. Plodovi ne propadaju.` : `${D.f ? 'Jede ' + F.fmtNeed(D.f) + ', a nakon ' : 'Svakih '}${fmtDur(D.m)} daje ${D.y} × ${I[D.it].e} ${I[D.it].n}.`}</p>
          ${!end ? `<p class="fm-left">🌾 Gladna je: dodirni je da je nahraniš (${F.fmtNeed(D.f)}).</p>` : nowS() >= end ? '<p class="fm-left">✨ Gotovo je! Dodirni da skupiš.</p>' : `<p class="fm-left">⏱ Gotovo za <b class="fm-cd" data-e="${end}">${fmtLeft(end - nowS())}</b></p>`}${moveBtns(o, o.w === 't' ? 'Iskrči' : 'Prodaj')}`;
      } else if (sheet.k === 'grow') {
        const p = f.plots[sheet.i];
        if (!p || !p.c) return '';
        title = I[p.c].e + ' ' + I[p.c].n;
        const ra = F.readyAt(p), ripe = nowS() >= ra;
        list = `<p class="fm-left">${ripe ? '✨ Zrelo je! Dodirni polje da ubereš.' : `⏱ Zrelo za <b class="fm-cd" data-e="${ra}">${fmtLeft(ra - nowS())}</b>`}</p><div class="fm-pbar"><i style="width:${Math.round(100 * Math.min(1, (nowS() - p.t) / (ra - p.t)))}%"></i></div><p class="muted">${p.w ? '💧 Susjed je zalio ovo polje.' : 'Susjedi ga mogu zaliti da brže raste.'}${p.g ? ' 🧪 Pognojeno.' : ''}</p>${ripe || p.g ? '' : (() => { const nf = f.plots.filter(q => q.c && !q.g && F.plotState(q, nowS()) === 'grow'), all = nf.reduce((a, q) => a + F.fertCost(q.c), 0); return `<div class="fm-row"><button data-a="fert" style="flex:1" ${f.c < F.fertCost(p.c) ? 'disabled' : ''}>🧪 Pognoji · ${num(F.fertCost(p.c))} 🪙</button>${nf.length > 1 ? `<button class="ghost" data-a="fertAll" style="flex:1" ${f.c < all ? 'disabled' : ''}>🧪 Sva (${nf.length}) · ${num(all)} 🪙</button>` : ''}</div><p class="muted fm-note">Gnojivo skraćuje rast za ${Math.round(F.FERT * 100)} %.</p>`; })()}<div class="fm-row"><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button><button class="ghost" data-a="clear" style="flex:1">⛏ Iskopaj</button></div>`;
      } else if (sheet.k === 'edit') {
        const o = sheet.o, [e, n] = objLabel(o);
        title = e + ' ' + n;
        const rm = o.w === 'h' || o.w === 'b' || o.w === 's' || o.w === 'v' || o.w === 'k' || o.w === 'n' || o.w === 'g' || F.brgOf(o.w) ? null : o.w === 'o' ? 'Ukloni' : o.w === 'p' ? (f.plots[o.i] && f.plots[o.i].c ? null : 'Ukloni polje') : o.w === 't' ? 'Iskrči' : o.w === 'a' ? 'Prodaj' : 'Ukloni';
        if (o.w === 'h') title = F.houseOf(f).e + ' ' + F.houseOf(f).n;
        list = (o.w === 'h' ? houseHtml() : '') + (o.w === 'd' ? guardHtml(o.k) : '') + (o.w === 'c' ? '<button class="ghost" data-a="remove">🗑 Ukloni cestu</button>' : moveBtns(o, rm)) + (rm ? '<p class="muted fm-note">Uklanjanje ne vraća novac.</p>' : '');
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${title}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${list}</div></div>`;
    }
    // 💬 poruke: grupni chat + prijatelji (prvo oni koji su ti pisali), kao pretinac
    function chatSheet() {
      const fr = (opts.friends ? opts.friends() : []).slice();
      const vid = visit ? visit.id : 0;
      fr.sort((a, b) => (b.id === vid) - (a.id === vid) || (b.unread || 0) - (a.unread || 0) || (b.last || 0) - (a.last || 0) || !!b.at - !!a.at || a.name.localeCompare(b.name, 'hr'));
      const ln = opts.lobbyUnread ? opts.lobbyUnread() : 0;
      const nb = n => n ? `<i class="fm-unr">${n > 9 ? '9+' : n}</i>` : '';
      const lobbyRow = `<button class="fm-opt" data-a="lobby"><span class="fm-oe">👥</span><span class="fm-ot"><b>Grupni chat</b><small>${ln ? `${ln} ${ln === 1 ? 'nova poruka' : 'novih poruka'}` : 'poruke za sve koji su online'}</small></span>${nb(ln)}</button>`;
      const rows = fr.map(x => `<button class="fm-opt${x.unread ? ' on' : ''}" data-dm="${x.id}"><span class="fm-oav">${opts.avatar(x, 'sm')}</span><span class="fm-ot"><b>${esc(x.name)}</b><small>${x.unread ? `💬 ${x.unread === 1 ? 'nova poruka' : x.unread + ' novih poruka'}` : x.id === vid ? 'tvoj susjed (posjet)' : x.at ? '🟢 online' : 'nije online'}</small></span>${nb(x.unread)}</button>`).join('');
      const list = lobbyRow + (fr.length ? `<p class="muted fm-note">Prijatelji</p>${rows}` : '<p class="muted fm-note">Još nemaš prijatelja. Dodaj ih u izborniku ili u grupnom chatu.</p>');
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>💬 Poruke</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${list}</div></div>`;
    }
    function logLine(e) {
      const R = F.RAIDS[e.x];
      if (e.a === 'mraz') return `❄️ Mećava je smrznula ${e.k} ${e.k === 1 ? 'polje' : 'polja'}`;
      if (e.a === 'h') return e.k ? `🧊 Tuča je uništila ${e.k} ${e.k === 1 ? 'polje' : e.k < 5 ? 'polja' : 'polja'}` : '🥅 Mreža je obranila usjeve od tuče';
      if (e.a === 'x' && R && e.d) return `${R.e} <b>${esc(e.n)}</b> ti je poslao/la: ${R.n.toLowerCase()} (${esc(e.d)})`;
      if (e.a === 'x' && R) return `${R.e} <b>${esc(e.n)}</b> ti je poslao/la: ${R.n.toLowerCase()} (${e.b ? 'pokvarena ' + esc(F.BUILDINGS[e.b] ? F.BUILDINGS[e.b].n : '') : `uništeno ${e.k} ${e.k === 1 ? 'polje' : 'polja'}`})`;
      if (e.a === 's' && R) return `🛡️ <b>${esc(e.n)}</b> je poslao/la ${R.n.toLowerCase()}, ali seoska straža je to otjerala`;
      if (e.a === 'z' && R) return `🧱 <b>${esc(e.n)}</b> je poslao/la ${R.n.toLowerCase()}, ali obrambeni zid je to zaustavio`;
      if (e.a === 'b' && R) return `🛡 <b>${esc(e.n)}</b> je poslao/la ${R.n.toLowerCase()}, ali zaštita je to otjerala`;
      if (e.a === 'e') return `🎟️ <b>${esc(e.n)}</b> je bio/la na tvojoj priredbi u Areni`;
      if (e.a === 'f') return `🌾 <b>${esc(e.n)}</b> ti je nahranio/la ${e.k} ${e.k === 1 ? 'životinju' : 'životinje'}`;
      return `${e.a === 'w' ? '💧' : '🎁'} <b>${esc(e.n)}</b> ${e.a === 'w' ? `je zalio/la ${e.k} ${e.k === 1 ? 'polje' : 'polja'}` : 'ti je poslao/la dar'}`;
    }
    // 🎯 hvatanje divlje životinje: krug se smanjuje, dodirni kad je u zlatnom prstenu
    let catchRaf = 0;
    // v2.25.4: širi zlatni prsten; nacrtan je točno koliko je širok (oko pola veličine kruga)
    const CT1 = l => 0.16 - l * 0.015, CT2 = l => 0.06 - l * 0.006;
    function catchSheet() {
      const w = f.wild; if (!w) return '';
      const W = F.WILD[w.k], l = F.wildTier(w), R = F.RARITY[l], left = F.HUNT.tries - w.n;
      setTimeout(startCatch, 0);
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp fm-catch"><div class="fm-sph"><b>${W.e} ${W.n} <small class="fm-rar r${l}">${R.n}</small></b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div>
        <div class="fm-ctw t${l}"><div class="fm-ctg" style="width:${Math.round(220 * (0.5 + CT1(l)))}px;height:${Math.round(220 * (0.5 + CT1(l)))}px;margin:-${Math.round(110 * (0.5 + CT1(l)))}px 0 0 -${Math.round(110 * (0.5 + CT1(l)))}px;border-width:${Math.round(220 * CT1(l))}px"></div><div class="fm-ctr"></div><span class="fm-cte">${W.e}</span></div>
        <p class="muted fm-note" style="text-align:center">Dodirni kad je bijeli krug u zlatnom prstenu. Što točnije, to je veća šansa! Pokušaja: <b>${left}</b> · nagrada <b>${num(F.wildCoins(w.k, l))} 🪙</b> · ${(f.alb && f.alb[w.k]) ? '📖 već je u albumu' : '📖 nova za album (dupla nagrada)'}</p>
        <button class="fm-ctb" data-a="throw">🥅 Baci mrežu</button></div>`;
    }
    function startCatch() {
      cancelAnimationFrame(catchRaf);
      const ring = wrap.querySelector('.fm-ctr'); if (!ring || !f.wild) return;
      const per = 1500 - F.wildTier(f.wild) * 220, t0 = performance.now();
      const loop = now => { if (!ring.isConnected) return; const p = ((now - t0) % per) / per; ring.style.setProperty('--s', (1 - p * 0.8).toFixed(3)); catchRaf = requestAnimationFrame(loop); };
      catchRaf = requestAnimationFrame(loop);
    }
    function throwNet() {
      const ring = wrap.querySelector('.fm-ctr'); if (!ring || busy) return;
      cancelAnimationFrame(catchRaf);
      const s = +ring.style.getPropertyValue('--s') || 1, d = Math.abs(s - 0.5); // zlatni prsten je na pola veličine
      const l = f.wild ? F.wildTier(f.wild) : 0, q = d < CT2(l) ? 2 : d < CT1(l) ? 1 : 0; // rjeđe = uži prsten
      fx(q === 2 ? '🎯 Savršeno!' : q === 1 ? '👍 Dobro!' : '💨 Promašaj…');
      send({ type: 'catch', q });
      setTimeout(() => { if (sheet && sheet.k === 'catch') render(true); }, 700);
    }
    // 📖 album divljih životinja (u Spremištu)
    function albumHtml() {
      if (f.lv < F.HUNT.lv) return '';
      const alb = f.alb || {}, alt = f.alt || {}, ks = Object.keys(F.WILD), got = ks.filter(k => alb[k]).length;
      return `<section class="fm-sec">${secH('📖 Album divljih životinja', `<span class="muted">${got} / ${ks.length}</span>`)}
        <div class="fm-alb">${ks.map(k => { const W = F.WILD[k]; const b = Math.max(alt[k] || 0, W.r); return alb[k] ? `<span class="r${b}" title="${W.n} · najbolja: ${F.RARITY[b].n}"><i>${W.e}</i><small>${W.n}${alb[k] > 1 ? ' ×' + alb[k] : ''}</small><em class="fm-rar r${b}">${F.RARITY[b].n}</em></span>` : `<span class="no"><i>${W.e}</i><small>?</small></span>`; }).join('')}</div>
        <p class="muted fm-note">Dok usjevi rastu, na imanje svako malo zaluta divlja životinja. Svaka može biti obična, neobična, rijetka, epska ili legendarna: što je rjeđa, to brže bježi i teže se hvata, ali donosi puno više novčića. Album pamti najbolju razinu.</p></section>`
        + fishAlbumHtml();
    }
    function fishAlbumHtml() {
      if (f.lv < F.FISHING.lv) return '';
      const ra = f.ralb || {}, got = F.FISH.filter(k => ra[k]).length;
      return `<section class="fm-sec">${secH('🎣 Riblji album', `<span class="muted">${got} / ${F.FISH.length}</span>`)}
        <div class="fm-alb">${F.FISH.map(k => { const it = I[k]; return ra[k] ? `<span class="r${it.r}" title="${it.n}"><i>${it.e}</i><small>${it.n}${ra[k] > 1 ? ' ×' + ra[k] : ''}</small><em class="fm-rar r${it.r}">${F.RARITY[it.r].n}</em></span>` : `<span class="no r${it.r}"><i>${it.e}</i><small>?</small><em class="fm-rar r${it.r}">${F.RARITY[it.r].n}</em></span>`; }).join('')}</div></section>`;
    }
    // 🎣 pecanje: baci udicu, pričekaj da zagrize, pa drži ribu u zelenoj zoni dok se traka ne napuni
    const FZ = [38, 35, 32, 29, 26], FV = [24, 30, 37, 44, 50]; // v2.25.2: lakše, posebno rijetke // veličina zone i brzina ribe po razini (%)
    let fg = null, fishRaf = 0;
    function fishSheet() {
      const t = nowS(), h = f.fh && t < f.fh.u ? f.fh : null, b = F.baitOf(f, t);
      if (!h && fg && fg.k) fg = null;
      if (h && (!fg || fg.k !== h.k + h.t)) fg = { k: h.k + h.t, st: 'wait', bite: Date.now() + 1200 + Math.random() * 2300 };
      const head = `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp fm-fish"><div class="fm-sph"><b>🎣 Pecanje${h && fg.st === 'reel' ? ` <small class="fm-rar r${h.l}">${F.RARITY[h.l].n}</small>` : ''}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div>`;
      setTimeout(startFish, 0);
      if (!h) return head + `<div class="fm-fsea"><span class="fm-fboat">🛶</span></div>
        <p class="fm-left">🪱 Mamci: <b>${b.n} / ${b.max}</b>${b.next ? ` · novi za <b class="fm-cd" data-e="${b.next}">${fmtLeft(b.next - t)}</b>` : ''}</p>
        <p class="muted fm-note" style="text-align:center">Baci udicu i pričekaj da zagrize. Onda drži gumb (ili prst na traci) da zelena zona prati ribu. Rjeđe ribe brže bježe, ali više vrijede. Ulov ide u Spremište.</p>
        <button class="fm-ctb" data-a="cast" ${b.n < 1 ? 'disabled' : ''}>🎣 Baci udicu</button></div>`;
      if (fg.st === 'wait') return head + `<div class="fm-fsea"><span class="fm-ffloat">🎈</span></div><p class="fm-left" style="text-align:center">Čekaj da zagrize…</p></div>`;
      return head + `<div class="fm-freel"><div class="fm-fbar" data-a="fhold"><div class="fm-fzone" style="height:${FZ[h.l]}%"></div><span class="fm-ffish">🐟</span></div><div class="fm-fprog"><i></i></div></div>
        <p class="muted fm-note" style="text-align:center">Drži da se zelena zona digne, pusti da padne. Riba mora biti u zoni!</p>
        <button class="fm-ctb fm-fhold" data-a="fhold">⬆ Drži</button></div>`;
    }
    function startFish() {
      cancelAnimationFrame(fishRaf);
      if (!fg || !sheet || sheet.k !== 'fish' || !f.fh) return;
      const h = f.fh;
      if (fg.st === 'wait') {
        const go = () => { if (!fg || fg.st !== 'wait' || !sheet || sheet.k !== 'fish') return; if (Date.now() >= fg.bite) { fg.st = 'reel'; Object.assign(fg, { z: 10, v: 0, y: 30, ty: 50, nt: 0, p: 40, inT: 0, allT: 0, last: 0, hold: false }); fx('❗ Zagrizla!'); if (opts.sound) opts.beep(1300, 0.08); render(true); } else fishRaf = requestAnimationFrame(go); };
        fishRaf = requestAnimationFrame(go); return;
      }
      if (fg.st !== 'reel') return;
      const bar = wrap.querySelector('.fm-fbar'), zone = wrap.querySelector('.fm-fzone'), fish = wrap.querySelector('.fm-ffish'), prog = wrap.querySelector('.fm-fprog i');
      if (!bar) return;
      const Z = FZ[h.l], V = FV[h.l];
      const loop = now => {
        if (!bar.isConnected || !fg || fg.st !== 'reel') return;
        const dt = fg.last ? Math.min(0.05, (now - fg.last) / 1000) : 0; fg.last = now;
        // zona: drži = gore, pusti = dolje
        fg.v += (fg.hold ? 260 : -220) * dt; fg.v = Math.max(-90, Math.min(90, fg.v));
        fg.z += fg.v * dt; if (fg.z < 0) { fg.z = 0; fg.v = 0; } if (fg.z > 100 - Z) { fg.z = 100 - Z; fg.v = 0; }
        // riba: skače prema nasumičnim ciljevima
        if (now > fg.nt) { fg.ty = 5 + Math.random() * 85; fg.nt = now + (1500 - h.l * 120) * (0.6 + Math.random()); }
        const d = fg.ty - fg.y; fg.y += Math.sign(d) * Math.min(Math.abs(d), V * dt);
        const inside = fg.y >= fg.z - 5 && fg.y <= fg.z + Z + 1;
        fg.allT += dt; if (inside) fg.inT += dt;
        fg.p += (inside ? 22 : -(7 + h.l)) * dt;
        zone.style.bottom = fg.z + '%'; zone.classList.toggle('on', inside); fish.style.bottom = fg.y + '%'; prog.style.height = Math.max(0, Math.min(100, fg.p)) + '%';
        if (fg.p >= 100 || fg.p <= 0 || fg.allT > 45) {
          const q = fg.p >= 100 ? (fg.inT / fg.allT >= 0.7 ? 2 : 1) : 0;
          fg.st = 'done'; fx(q === 2 ? '🎯 Savršeno!' : q ? '👍 Izvučena!' : '💨 Pobjegla…');
          send({ type: 'reel', q }); return;
        }
        fishRaf = requestAnimationFrame(loop);
      };
      fishRaf = requestAnimationFrame(loop);
    }
    // 😈 nepodopštine u posjetu susjedu
    function raidSheet() {
      if (!visit) return '';
      const V = visit.f, why = visit.raid, deco = (V.pos && V.pos.d) || [];
      const rows = Object.keys(F.RAIDS).map(k => {
        const R = F.RAIDS[k], gk = Object.keys(F.DECOS).find(g => F.DECOS[g].g === k), G = F.DECOS[gk], has = deco.some(d => d[0] === gk) && F.guardReady(V, gk, nowS());
        const lock = f.lv < R.lv, poor = f.c < R.c;
        return `<button class="fm-opt" data-raid="${k}" ${why || lock || poor ? 'disabled' : ''}><span class="fm-oe">${R.e}</span><span class="fm-ot"><b>${R.n}</b><small>${lock ? '🔒 razina ' + R.lv : `${R.txt}${R.kill ? ` (do ${R.kill} polja)` : R.all ? ` (do ${R.all} polja)` : R.steal ? ` (do ${R.steal} komada)` : ''}${has ? ` · ${G.e} susjed ima ${G.n.toLowerCase()}!` : ''}`}</small></span><span class="fm-oc">${R.c} 🪙</span></button>`;
      }).join('');
      const list = (why ? `<p class="fm-left">🙅 ${esc(why)}</p>` : '<p class="muted fm-note">Malo zezancije za novčiće. Susjed dobije obavijest tko je to bio. Zaštita (strašilo, pas, gromobran, guska, kućica za ptice, mačka, žičana ograda) otjera nepodopštinu u 60 % slučajeva, a novčići su onda bačeni. Nakon obrane se zaštita odmara nekoliko sati.</p>') + (V.zid ? `<p class="fm-left">🧱 Susjed ima obrambeni zid (razina ${V.zid}): sam zaustavi ${Math.round(F.ZID[V.zid].b * 100)} % nepodopština.</p>` : '') + rows
        + `<p class="muted fm-note">Najviše ${F.RAID.perDay} na dan, jednom po susjedu. Početnici (ispod razine ${F.RAID.minLv}) su zaštićeni.</p>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>😈 Nepodopština · ${esc(visit.name)}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${list}</div></div>`;
    }
    // 🏠 kuća: razina, sreća i nadogradnja za dukate (prijedlog #37)
    function houseHtml() {
      const H0 = F.houseOf(f), nx = F.HOUSE[(f.hl || 0) + 1];
      const pc = x => Math.round(x * 100) + ' %';
      let h = `<div class="fm-house"><div class="fm-hst"><span>🍀 <b>${pc(H0.luck + F.arLuck(f))}</b><small>dupli urod</small></span><span>💰 <b>${pc(H0.find)}</b><small>vrećica novčića</small></span><span>📦 <b>+${H0.cap}</b><small>spremište</small></span></div>
        <p class="muted fm-note">Kod svake berbe, plodova sa stabla i proizvoda iz štale imaš šansu za dupli urod ili vrećicu novčića. Što je kuća veća, to je više sreće. ${f.st.h} berbi, ${f.st.o} narudžbi.</p>`;
      if (nx) {
        const lock = f.lv < nx.lv, poor = f.c < nx.c;
        h += `<button class="fm-opt" data-a="house" ${lock || poor ? 'disabled' : ''}><span class="fm-oe">${nx.e}</span><span class="fm-ot"><b>Nadogradi: ${nx.n}</b><small>${lock ? '🔒 razina ' + nx.lv : `🍀 ${pc(nx.luck)} · 💰 ${pc(nx.find)} · 📦 +${nx.cap}`}</small></span><span class="fm-oc">${num(nx.c)} 🪙</span></button>`;
        if (!lock && poor) h += `<p class="muted fm-note">Treba još ${num(nx.c - f.c)} 🪙. Novčiće zarađuješ berbom, narudžbama i lovom na divlje životinje.</p>`;
      } else h += '<p class="muted fm-note">👑 Imaš najveću kuću. Svaka čast!</p>';
      h += `<p class="muted fm-note">🏠 Kuća je glavna zgrada: o njoj ovisi najviša razina radionica, skladišta i zida (sad do ${F.bldMax(f)}).${f.zid ? ` 🧱 Zid: razina ${f.zid}.` : ''}</p><button class="ghost" data-a="majstor" style="width:100%">👷 Majstor i nadogradnje</button>`;
      return h + '</div>';
    }
    // 🛡 zaštita: spremna ili se odmara nakon obrane
    function guardTxt(k, F0) {
      const D = F.DECOS[k]; if (!D || !D.g) return '';
      const until = (F0.gcd || {})[k], t = nowS();
      return until > t ? `😴 odmara se još ${fmtLeft(until - t)}` : '🛡 spreman/na';
    }
    function guardHtml(k) {
      const D = F.DECOS[k]; if (!D || !D.g) return '';
      const what = F.RAIDS[D.g] ? `${F.RAIDS[D.g].e} ${F.RAIDS[D.g].n.toLowerCase()}` : '🧊 tuču';
      const until = (f.gcd || {})[k], t = nowS();
      return `<p class="fm-left">${until > t ? `😴 Nakon obrane se odmara još <b class="fm-cd" data-e="${until}">${fmtLeft(until - t)}</b>` : '🛡 Spreman/na za obranu'}</p><p class="muted fm-note">Tjera ${what} u ${Math.round(F.RAID.guard * 100)} % slučajeva. Kad nešto otjera, odmara se ${Math.round((F.GUARD_REST[k] || 0) / F.H)} h i tada ne štiti.</p>`;
    }
    function landRow(isle) {
      const L = f.lv;
      let h = '';
      if (!isle) {
        if (f.land >= F.LAND.max) h += '<p class="muted">Glavni otok je sav tvoj.</p>';
        else {
          const need = F.landLv(f.land), cost = F.landCost(f.land);
          h += `<p class="muted fm-note">Sad imaš ${f.land} × ${f.land} pločica. Proširenje dodaje ${F.LAND.step} reda sa svake strane, do ${F.LAND.max} × ${F.LAND.max}.</p>` +
            `<button class="fm-opt" data-a="expand" ${L < need || f.c < cost ? 'disabled' : ''}><span class="fm-oe">🗺️</span><span class="fm-ot"><b>Proširi na ${f.land + F.LAND.step} × ${f.land + F.LAND.step}</b><small>${L < need ? '🔒 razina ' + need : 'više mjesta za polja i zgrade'}</small></span><span class="fm-oc">${num(cost)} 🪙</span></button>`;
        }
      }
      // 🏝️ v2.33 (prijedlog #43): Školjić, drugi otok preko mosta
      const I = F.ISLE, n = f.i2 || 0;
      h += `<h4 class="fm-th">🏝️ Otok Školjić${n ? ` · ${n} × ${n}` : ''}</h4>`;
      if (n) h += `<button class="ghost small" data-a="goIsle">🏝️ Pogledaj Školjić</button>`;
      if (n >= I.max) return h + '<p class="muted">Školjić je sav tvoj.</p>';
      const need = F.isleLv(n), cost = F.isleCost(n);
      return h + `<p class="muted fm-note">${n ? `Školjić raste za ${I.step} reda, do ${I.max} × ${I.max}.` : 'Mali otok istočno od imanja. Kad ga kupiš, do njega vodi drveni most, a na njega možeš stavljati sve: polja, stabla, životinje, zgrade i ukrase.'}</p>` +
        `<button class="fm-opt" data-a="isle" ${L < need || f.c < cost ? 'disabled' : ''}><span class="fm-oe">🏝️</span><span class="fm-ot"><b>${n ? `Proširi Školjić na ${n + I.step} × ${n + I.step}` : `Kupi Školjić (${I.start} × ${I.start})`}</b><small>${L < need ? '🔒 razina ' + need : n ? 'više mjesta na otoku' : 'nova zemlja + most'}</small></span><span class="fm-oc">${num(cost)} 🪙</span></button>`;
    }

    // ---------- 🏝️ v2.52: Brijun (Arena, priredbe i trgovački brodovi) ----------
    const sheetBox = (ttl, h) => `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${ttl}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    function brijunRow() {
      const B = F.BRIJUN, n = f.i3 || 0;
      let h = `<h4 class="fm-th">🏝️ Otok Brijun${n ? ` · ${n} × ${n}` : ''}</h4>`;
      if (n) h += '<button class="ghost small" data-a="goBrijun">🏝️ Pogledaj Brijun</button>';
      if (n >= B.max) return h + '<p class="muted">Brijun je sav tvoj.</p>';
      const need = F.brijunLv(n), cost = F.brijunCost(n);
      return h + `<p class="muted fm-note">${n ? `Brijun raste za ${B.step} reda, do ${B.max} × ${B.max}.` : 'Veliki otok južno od imanja, sa starom rimskom Arenom koju obnavljaš i lukom iz koje šalješ brodove u Trst, Veneciju i Dubrovnik. Na njega možeš stavljati i polja, stabla, životinje, zgrade i ukrase.'}</p>` +
        `<button class="fm-opt" data-a="brijun" ${f.lv < need || f.c < cost ? 'disabled' : ''}><span class="fm-oe">🏝️</span><span class="fm-ot"><b>${n ? `Proširi Brijun na ${n + B.step} × ${n + B.step}` : `Kupi Brijun (${B.start} × ${B.start})`}</b><small>${f.lv < need ? '🔒 razina ' + need : n ? 'više mjesta na otoku' : 'nova zemlja, Arena i prvi brod'}</small></span><span class="fm-oc">${num(cost)} 🪙</span></button>`;
    }
    const needChips = need => `<div class="fm-oneed">${Object.keys(need).map(it => { const have = f.inv[it] || 0; return `<span class="${have >= need[it] ? 'have' : ''}" title="${esc(I[it].n)}"><i>${I[it].e}</i><em>${esc(I[it].n)}</em><small>${Math.min(have, need[it])}/${need[it]}</small></span>`; }).join('')}</div>`;
    function arenaSheet() {
      const A = f.ar, t = nowS(); if (!A) return '';
      const mx = F.ARENA.length - 1, P = F.arNext(f), l = A.l + 1;
      let h = `<p class="fm-left">Obnovljeno: <b>${A.l} od ${mx}</b> faza</p><span class="fm-pbar" style="display:block"><i style="width:${Math.round(100 * A.l / mx)}%"></i></span>`;
      if (!P) h += '<p class="fm-left">🎉 Arena je potpuno obnovljena. Svaka čast!</p>';
      else if (A.e) h += `<h4 class="fm-th">👷 Faza ${l}: ${P.n}</h4><p class="fm-left">Radovi su gotovi za <b class="fm-cd" data-e="${A.e}">${fmtLeft(A.e - t)}</b></p><p class="muted fm-note">🎁 Bonus: ${P.b}.</p>`;
      else {
        const lock = f.lv < F.arLv(l), left = P.c - A.c;
        h += `<h4 class="fm-th">🏛️ Faza ${l}: ${P.n}</h4><p class="muted fm-note">🎁 Kad je gotova: ${P.b}. Radovi traju ${P.h} h, a robu i novčiće možeš davati malo po malo.</p>`;
        if (lock) h += `<p class="fm-left">🔒 Otključava se na razini ${F.arLv(l)}.</p>`;
        const row = (e, n, have, want, btns) => `<div class="fm-opt fm-arr"><span class="fm-oe">${e}</span><span class="fm-ot"><b>${n}</b><small>${num(have)} / ${num(want)}</small><span class="fm-pbar"><i style="width:${Math.round(100 * have / want)}%"></i></span></span>${btns}</div>`;
        const step = [1000, 5000, 10000, 25000].filter(x => x < left).pop() || left, all = Math.min(left, f.c);
        h += row('🪙', 'Novčići', A.c, P.c, left <= 0 ? '<span class="fm-oc">✅</span>' : lock ? '' : `<span class="fm-arb"><button class="small ghost" data-arc="${step}" ${f.c < step ? 'disabled' : ''}>+${num(step)}</button>${step === left ? '' : `<button class="small" data-arc="${all}" ${all < 1 ? 'disabled' : ''}>+${num(all)}</button>`}</span>`);
        for (const it in P.need) {
          const g = A.g[it] || 0, w = P.need[it] - g, hv = f.inv[it] || 0;
          h += row(I[it].e, esc(I[it].n), g, P.need[it], w <= 0 ? '<span class="fm-oc">✅</span>' : lock ? '' : `<button class="small" data-ari="${it}" data-n="${Math.min(w, hv)}" ${hv ? '' : 'disabled'}>${hv ? 'Daj ' + Math.min(w, hv) : 'nemaš'}</button>`);
        }
        if (Object.keys(P.need).some(it => it.startsWith('m_'))) h += '<p class="muted fm-note">⚪ Mramor, 🧣 svilu i 🧂 začine dovoze tvoji brodovi iz luke.</p>';
      }
      // priredbe
      h += '<h4 class="fm-th">🎭 Priredbe</h4>';
      const ev = A.ev, cd = (A.cd || 0) - t;
      if (ev) {
        const E = F.EVENTS[ev.k], n = (ev.v || []).length;
        h += `<p class="fm-left">${E.e} <b>${E.n}</b> · gostiju: <b>${n} / ${F.EVENT.guests}</b> · zarada: <b>${num(F.evPay(f))} 🪙</b></p>` + (t < ev.e ? `<p class="fm-left">Završava za <b class="fm-cd" data-e="${ev.e}">${fmtLeft(ev.e - t)}</b></p><p class="muted fm-note">Pozovi prijatelje da te posjete i dodirnu Arenu: svaki gost diže zaradu za ${Math.round(F.EVENT.guest * 100)} %, a i sam dobije novčiće.</p>` : '<button class="fm-ctb" data-a="evEnd">🪙 Pokupi zaradu</button>');
      } else {
        if (cd > 0) h += `<p class="muted fm-note">Arena se čisti, sljedeća priredba za <b class="fm-cd" data-e="${A.cd}">${fmtLeft(cd)}</b>.</p>`;
        for (const k in F.EVENTS) {
          const E = F.EVENTS[k], lock = !F.arHas(f, E.al), ok = !lock && cd <= 0 && F.has(f, E.need);
          h += `<div class="fm-ord${ok ? ' ok' : ''}"><div class="fm-oh"><span class="fm-oi">${E.e}</span><b>${E.n}</b></div>${lock ? `<p class="muted fm-note">🔒 Otvara se nakon faze ${E.al} (${F.ARENA[E.al].n}).</p>` : needChips(E.need) + `<div class="fm-or">Traje ${E.h} h · zarada: <b>${num(E.c + E.pop * Math.floor(F.selOf(f).n))} 🪙</b> · <b>${E.xp} ⭐</b></div><div class="fm-row"><button class="small" data-ev="${k}" ${ok ? '' : 'disabled'}>Započni</button></div>`}</div>`;
        }
      }
      return sheetBox('🏛️ Arena', h);
    }
    // ⛏️ v2.54: pregled Brijuna, kamenolom, iskopine i muzej
    const nav = '<button class="ghost small" data-a="otok">← Brijun</button>', mvb = '<button class="ghost small" data-a="move">✋ Premjesti</button>';
    function otokSheet() {
      const t = nowS(), T = f.tu, rw = (at, e, n, s) => `<button class="fm-opt" ${at}><span class="fm-oe">${e}</span><span class="fm-ot"><b>${n}</b><small>${s}</small></span><span class="fm-oc">›</span></button>`;
      let h = T ? rw('data-a="turisti"', '🧳', 'Turisti', `${zvBr(F.tuStars(f))} · čeka ih ${T.g.length} / ${F.tuMax(f)}${F.tuReady(f, t) ? ' · 🪙 obilazak je gotov' : ''}`) : '';
      if (f.sf) h += rw('data-a="safari"', '🦓', 'Safari park', `${num(Math.floor(F.sfCash(f, t)))} 🪙 u blagajni${F.sfReady(f, t) ? ' · 🍼 mladunče!' : ''}${Object.values(f.sf.z).some(Z => !(Z.g > t)) ? ' · 🥕 gladni' : ''}`);
      if (f.kam) h += rw('data-brg="kam"', '⛏️', 'Kamenolom', !f.kam.j ? 'radnici čekaju smjenu' : t >= f.kam.j.e ? '🪨 kamen čeka' : `gotovo za ${fmtLeft(f.kam.j.e - t)}`);
      if (f.isk) h += rw('data-brg="isk"', '🏺', 'Iskopine', `lopatica: ${F.iskLop(f, t).n} / ${F.ISK.max}`);
      if (f.muz) h += rw('data-brg="muz"', '🖼️', 'Muzej', `${num(Math.floor(F.muzCash(f, t)))} 🪙 u blagajni · predmeta ${F.artN(f)} / ${Object.keys(F.ART).length}`);
      return sheetBox('🏝️ Brijun', h + '<button class="ghost small" data-a="safShop">➕ Gradi na Brijunu</button>');
    }
    // 🏙️ v2.61: grad na Novigradu
    function noviRow() {
      const B = F.NOVI, n = f.i4 || 0; if (!n && f.lv < B.lv - 1) return '';
      let h = `<h4 class="fm-th">🏙️ Otok Novigrad${n ? ` · ${n} × ${n}` : ''}</h4>`;
      if (n) h += '<button class="ghost small" data-a="goNovi">🏙️ Pogledaj Novigrad</button>';
      if (n >= B.max) return h + '<p class="muted">Novigrad je sav tvoj.</p>';
      const need = F.noviLv(n), cost = F.noviCost(n);
      return h + `<p class="muted fm-note">${n ? `Novigrad raste za ${B.step} reda, do ${B.max} × ${B.max}.` : 'Otok na kojem gradiš svoj grad: ceste, kuće, trgovine koje prodaju robu s farme, školu, kazalište… Građani plaćaju porez. Ako želiš, možeš preseliti i kuće s farme.'}</p>` +
        `<button class="fm-opt" data-a="novigrad" ${f.lv < need || f.c < cost ? 'disabled' : ''}><span class="fm-oe">🏙️</span><span class="fm-ot"><b>${n ? `Proširi Novigrad na ${n + B.step} × ${n + B.step}` : `Kupi Novigrad (${B.start} × ${B.start})`}</b><small>${f.lv < need ? '🔒 razina ' + need : n ? 'više mjesta za grad' : 'nova zemlja i gradska vijećnica'}</small></span><span class="fm-oc">${num(cost)} 🪙</span></button>`;
    }
    const GR_OPIS = { kuca: `za ${F.GRKUCA[1].cap} građana, poslije raste do ${F.GRKUCA[5].cap}`, vodotoranj: 'treba za katnice', skola: 'treba za kuće od 3. razine', park: 'treba za stambene zgrade', ambulanta: 'treba za palače', kazaliste: 'treba za palače' };
    function gradShop() {
      if (!f.gr) return '<p class="muted fm-note">🏙️ Prvo kupi otok Novigrad.</p>' + noviRow();
      const z = f.gr.z;
      return `<p class="muted fm-note">Zgrade su 2 × 2 i moraju dodirivati cestu koja vodi do vijećnice. Javna zgrada služi kućama do ${F.GR.r} polja daleko.</p>` +
        `<button class="fm-opt" data-shop="gc:cesta" ${f.c < F.GR.road ? 'disabled' : ''}><span class="fm-oe">🛣️</span><span class="fm-ot"><b>Cesta</b><small>slaži polje po polje</small></span><span class="fm-oc">${F.GR.road} 🪙</span></button>` +
        Object.keys(F.GRAD).filter(k => F.GRAD[k].v !== 'h').map(k => { const B = F.GRAD[k], n = F.grCount(f, k), mx = F.grMax(f, k), lock = z < B.z;
          return `<button class="fm-opt" data-shop="gb:${k}" ${lock || n >= mx || f.c < B.c ? 'disabled' : ''}><span class="fm-oe">${B.e}</span><span class="fm-ot"><b>${B.n}</b><small>${lock ? `🔒 kad grad postane ${F.GRSTUP[B.z].n}` : `${n} / ${mx} · ${GR_OPIS[k] || 'prodaje: ' + F.grItems(k).filter(r => F.RECIPES[r].lv <= f.lv).map(r => I[r].e).join(' ')}`}</small></span><span class="fm-oc">${num(B.c)} 🪙</span></button>`; }).join('');
    }
    function gradSheet() {
      const G = f.gr, t = nowS(); if (!G) return '';
      const N = F.grNet(f), S = F.GRSTUP[G.z], nx = F.GRSTUP[G.z + 1], cap = F.grCap(f, N), cash = F.grCash(f), n = Math.floor(G.n), off0 = Object.keys(G.b).filter(id => !N.b.has(id));
      let h = `<p class="fm-left">${S.e} <b>${S.n}</b> · građana <b>${n} / ${cap}</b> · porez <b>${num(F.grTax(f, N))} 🪙 / h</b></p>`;
      if (nx) h += `<span class="fm-pbar" style="display:block"><i style="width:${Math.min(100, Math.round(100 * (n - S.p) / (nx.p - S.p)))}%"></i></span><p class="muted fm-note">${nx.e} ${nx.n} na ${nx.p} građana: nagrada ${num(nx.c)} 🪙, više kuća i nove zgrade.</p>`;
      h += `<button class="fm-ctb" data-a="grUzmi" ${cash < 1 ? 'disabled' : ''}>🪙 Uzmi iz gradske blagajne · ${num(cash)} 🪙</button><button class="ghost small" data-a="gradShop">➕ Gradi u gradu</button>`;
      if (cap <= n && !off0.length) h += '<p class="muted fm-note">Sve su kuće pune. Izgradi novu ili nadogradi postojeću.</p>';
      if (off0.length) h += `<p class="fm-left">🚧 Nije spojeno cestom s vijećnicom: <b>${off0.length}</b>. Te zgrade ne rade.</p>`;
      if (N.d) h += `<p class="muted fm-note">🏠 U kućama preseljenim s farme ima mjesta za ${N.d} građana.</p>`;
      const ids = Object.keys(G.b).filter(id => G.b[id].k !== 'vijecnica').sort((a, b) => 'ksj'.indexOf(F.GRAD[G.b[a].k].v) - 'ksj'.indexOf(F.GRAD[G.b[b].k].v) || a - b);
      h += ids.map(id => { const b = G.b[id], B = F.GRAD[b.k], st = b.e > t ? `👷 još ${fmtLeft(b.e - t)}` : !N.b.has(id) ? '🚧 nema ceste' : b.s ? (F.grStock(b) ? `na policama ${F.grStock(b)} / ${F.GRSHOP[b.l].hold}` : '📦 prazne police') : B.v === 'k' ? `do ${F.GRKUCA[b.l].cap} građana` : 'radi';
        return `<button class="fm-opt" data-grb="${id}"><span class="fm-oe">${B.e}</span><span class="fm-ot"><b>${B.v === 'k' ? F.GRKUCA[b.l].n : B.n}${b.s ? ` ★${b.l}` : ''}</b><small>${st}</small></span><span class="fm-oc">›</span></button>`; }).join('');
      h += '<p class="muted fm-note">Kuću s farme preseliš tako da je dodirneš, odabereš ✋ Premjesti i staviš uz cestu u Novigradu. Njezini stanovnici tada pripadaju gradu, a ne selu.</p>';
      return sheetBox('🏙️ Novigrad', h + '<button class="ghost small" data-a="move">✋ Premjesti vijećnicu</button>');
    }
    function grbSheet() {
      const b = f.gr && f.gr.b[sheet.id], t = nowS(); if (!b) return '';
      const B = F.GRAD[b.k], N = F.grNet(f), on = N.b.has(sheet.id), U = F.grUpInfo(f, b, N);
      let h = '<button class="ghost small" data-a="grad">← Novigrad</button>';
      if (!on) h += '<p class="fm-left">🚧 Zgrada ne radi: spoji je cestom s vijećnicom.</p>';
      if (B.v === 'k') h += `<p class="fm-left">Mjesta za <b>${F.GRKUCA[b.l].cap}</b> građana · razina <b>${b.l}</b> / ${F.GRKUCA.length - 1}</p>`;
      if (B.v === 'j') { const ks = Object.values(f.gr.b).filter(q => q.k === 'kuca'), nr = ks.filter(q => Math.max(Math.abs(q.p[0] - b.p[0]), Math.abs(q.p[1] - b.p[1])) <= F.GR.r).length; h += `<p class="fm-left">Služi kućama do ${F.GR.r} polja daleko: sad ih je blizu <b>${nr}</b> od ${ks.length}.</p>`; }
      if (b.s) {
        const st = F.grStock(b), hold = F.GRSHOP[b.l].hold, its = F.grItems(b.k).filter(it => f.inv[it] || b.s[it]);
        h += `<p class="fm-left">Police: <b>${st} / ${hold}</b> · proda oko <b>${F.grRate(f, b).toFixed(1).replace('.', ',')}</b> na sat · u blagajni <b>${num(Math.floor(b.c))} 🪙</b></p><p class="muted fm-note">Građani plaćaju ${Math.round((F.GR.mul - 1) * 100)} % više od obične cijene. Dok trgovina ima robe, i porez je veći.</p>`;
        h += its.length ? its.map(it => { const n = Math.min(f.inv[it] || 0, hold - st); return `<div class="fm-opt" style="cursor:default"><span class="fm-oe">${I[it].e}</span><span class="fm-ot"><b>${esc(I[it].n)}</b><small>na policama ${b.s[it] || 0} · imaš ${f.inv[it] || 0} · ${num(I[it].p * F.GR.mul)} 🪙</small></span>${n > 5 ? `<button class="small ghost" data-grpuni="${it}" data-n="5">+5</button>` : ''}<button class="small" data-grpuni="${it}" data-n="${n}" ${n < 1 ? 'disabled' : ''}>+${Math.max(0, n)}</button></div>`; }).join('') : `<p class="muted fm-note">Nemaš robe za ovu trgovinu. Prodaje: ${F.grItems(b.k).filter(r => F.RECIPES[r].lv <= f.lv).map(r => `${I[r].e} ${I[r].n}`).join(', ')}.</p>`;
      }
      if (b.e > t) h += `<p class="fm-left">👷 Radovi traju još <b class="fm-cd" data-e="${b.e}">${fmtLeft(b.e - t)}</b>.</p>`;
      else if (U) {
        const kv = B.v === 'k' ? F.GRKUCA[U.l] : null;
        h += `<h4 class="fm-th">⬆️ ${kv ? `${kv.n}: ${kv.cap} građana` : `Razina ${U.l}: ${F.GRSHOP[U.l].hold} mjesta i brža prodaja`}</h4>`;
        if (kv) h += `<p class="fm-left">U blizini: ${kv.u.map(k => `${U.miss.includes(k) ? '❌' : '✅'} ${F.GRAD[k].n}`).join(' · ')}</p>` + needChips(U.need);
        h += `<button class="fm-ctb" data-grup="${sheet.id}" ${U.lock || !on || U.miss.length || f.c < U.c || !F.has(f, U.need) ? 'disabled' : ''}>${U.lock ? `🔒 kad grad postane ${U.lock}` : `Nadogradi · ${num(U.c)} 🪙 · ${fmtDur(U.m)}`}</button>`;
      } else if (B.v !== 'j') h += '<p class="muted fm-note">🎉 Najviša razina.</p>';
      h += `<div class="fm-row"><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button><button class="ghost" data-a="grRusi" style="flex:1">🗑 ${sheet.sure ? 'Sigurno sruši?' : 'Sruši'}</button></div><p class="muted fm-note">Rušenje ne vraća novac${b.s ? ', ali se roba s polica vraća u spremište' : ''}.</p>`;
      return sheetBox(`${B.e} ${B.v === 'k' ? F.GRKUCA[b.l].n : B.n}`, h);
    }
    // 🧳 v2.59: turisti
    const zvBr = z => '⭐'.repeat(z) + '☆'.repeat(5 - z);
    const TU_IME = ['Hans iz Graza', 'Giulia iz Trsta', 'Marko iz Zagreba', 'Emma iz Beča', 'Luca iz Padove', 'Petra iz Ljubljane', 'Jan iz Praga', 'Sofija iz Osijeka', 'Klaus iz Münchena', 'Zofia iz Krakova', 'Ivo iz Splita', 'Nora iz Osla', 'Pierre iz Lyona', 'Lucija iz Varaždina', 'Balázs iz Pečuha', 'Maja iz Maribora'];
    const TU_CILJ = { a: ['🏛️', 'Arenu'], m: ['🖼️', 'muzej'], j: ['🏺', 'iskopine'] };
    const tuWish = g => g.w === 'r' ? 'Želi nešto s tvoje farme:' : g.w === 'i' ? `Izgubljeno je: ${F.TUR_LOST[g.o]} Leži negdje na Brijunu. Pronađi i dodirni na karti.` : g.w === 's' ? `Želi razgledati safari i vidjeti: ${F.SAFARI[g.z].e} ${F.SAFARI[g.z].n.toLowerCase()}` : `Želi razgledati ${TU_CILJ[g.w][1]} ${TU_CILJ[g.w][0]}`;
    function turistiSheet() {
      const T = f.tu, t = nowS(); if (!T) return '';
      const z = F.tuStars(f), nx = F.TUR.stars[z + 1], lo = F.TUR.stars[z], mx = F.tuMax(f);
      let h = nav + `<p class="fm-left"><b>${zvBr(z)}</b>${nx ? ` · do sljedeće: <b>${T.b - lo} / ${nx - lo}</b>` : ' · najviše zvjezdica!'} · turisti plaćaju <b>+${Math.round(F.TUR.pay * z * 100)} %</b></p>`;
      if (nx) h += `<span class="fm-pbar" style="display:block"><i style="width:${Math.round(100 * (T.b - lo) / (nx - lo))}%"></i></span>`;
      const gs = sheet.id ? T.g.slice().sort((a, b) => (b.id === sheet.id) - (a.id === sheet.id)) : T.g;
      h += gs.map(g => {
        const K = F.TIPOVI[g.k], fin = g.e && t >= g.e, ok = g.w === 'r' ? F.has(f, g.need) : fin, why = g.e || g.w === 'r' || g.w === 'i' ? null : F.tuWhy(f, g, t);
        const btn = g.w === 'r' ? `<button class="small" data-tu="tuDaj" data-id="${g.id}" ${ok ? '' : 'disabled'}>Daj</button>`
          : g.w === 'i' ? '<button class="small" data-a="goBrijun">🔍 Traži na karti</button>'
            : fin ? `<button class="small" data-tu="tuGotov" data-id="${g.id}">🪙 Naplati</button>`
              : g.e ? `<span>🚩 Obilazak: još <b class="fm-cd" data-e="${g.e}">${fmtLeft(g.e - t)}</b></span>`
                : `<button class="small" data-tu="tuVodi" data-id="${g.id}" ${why ? 'disabled' : ''}>🚩 Povedi (${fmtDur(F.TUR.tour / F.MIN)})</button>`;
        return `<div class="fm-ord${ok ? ' ok' : ''}"><div class="fm-oh"><span class="fm-oi">${K.e}</span><span><b>${esc(TU_IME[g.i])}</b><br><small class="muted">${K.n}</small></span></div><p class="fm-left">${tuWish(g)}</p>${g.w === 'r' ? needChips(g.need) : ''}${why ? `<p class="muted fm-note">${esc(why)}</p>` : ''}<div class="fm-or">Plaća <b>${num(F.tuPay(f, g))} 🪙</b> · <b>${g.xp} ⭐</b></div><div class="fm-row">${btn}${g.e ? '' : `<button class="small ghost" data-tu="tuOtpravi" data-id="${g.id}">Isprati</button>`}</div></div>`;
      }).join('');
      h += T.g.length < mx ? `<p class="fm-left">⛴️ Sljedeći turist stiže za <b class="fm-cd" data-e="${T.t}">${fmtLeft(T.t - t)}</b>.</p>` : '<p class="muted fm-note">Otok je pun. Novi turisti stižu kad nekome ispuniš želju.</p>';
      h += '<p class="muted fm-note">Turisti te čekaju i kad nisi tu. Više zvjezdica znači više mjesta, bolju zaradu i bogatije goste, a od 3 zvjezdice imaš i drugog vodiča.</p>';
      return sheetBox('🧳 Turisti na Brijunu', h);
    }
    function kamSheet() {
      const K = f.kam, t = nowS(); if (!K) return '';
      const J = K.j, U = F.kamUp(K.l);
      let h = nav + `<p class="fm-left">Razina <b>${K.l}</b> / ${F.KAM.max} · kamena imaš: <b>${f.inv.m_kamen || 0} 🪨</b></p>`;
      const nosi = q => `${q.y} 🪨${q.m ? ` + ${q.m} ⚪` : ''}`;
      if (J && t >= J.e) h += `<button class="fm-ctb" data-a="kamUzmi">Pokupi ${nosi(J)}</button>`;
      else if (J) h += `<p class="fm-left">👷 ${F.SMJENE[J.k].n}: gotovo za <b class="fm-cd" data-e="${J.e}">${fmtLeft(J.e - t)}</b>, donosi ${nosi(J)}.</p>`;
      else h += '<p class="muted fm-note">Radnicima daj hranu i odaberi smjenu. Kamen treba za muzej, nova nalazišta i lopatice.</p>' + Object.keys(F.SMJENE).map(k => { const S = F.SMJENE[k], ok = F.has(f, S.need); return `<div class="fm-ord${ok ? ' ok' : ''}"><div class="fm-oh"><b>${S.n} · ${S.h} h</b></div>${needChips(S.need)}<div class="fm-or">Donosi: <b>${nosi(F.kamY(f, k))}</b></div><div class="fm-row"><button class="small" data-smj="${k}" ${ok ? '' : 'disabled'}>Pošalji radnike</button></div></div>`; }).join('');
      if (U) h += `<h4 class="fm-th">⬆️ Razina ${K.l + 1}</h4><p class="muted fm-note">Svaka smjena donosi 25 % kamena više.</p>${needChips(U.need)}<button class="fm-ctb" data-a="kamUp" ${f.c < U.c || !F.has(f, U.need) ? 'disabled' : ''}>Nadogradi · ${num(U.c)} 🪙</button>`;
      return sheetBox('⛏️ Kamenolom', h + mvb);
    }
    function iskSheet() {
      const S = f.isk, t = nowS(); if (!S) return '';
      const L = F.iskLop(f, t), all = !S.left, canSkip = F.has(f, F.ISK.skip);
      let h = nav + `<p class="fm-left">⛏️ Lopatica: <b>${L.n} / ${F.ISK.max}</b>${L.next ? ` · nova za <b class="fm-cd" data-e="${L.next}">${fmtLeft(L.next - t)}</b>` : ''}</p>`;
      h += `<p class="muted fm-note">${all ? '🎉 Sve je pronađeno!' : `Pod zemljom ${S.left === 1 ? 'je još 1 predmet' : `su još ${S.left} predmeta`}. Veći predmeti leže na više polja: otkopaj ih cijele.`}</p>`;
      h += `<div class="fm-dig">${S.g.map((v, i) => { const A = F.ART[v]; return v == null ? `<button data-kop="${i}" aria-label="Kopaj polje ${i + 1}" ${L.n < 1 || all ? 'disabled' : ''}></button>` : `<span class="${A ? 'art' : ''}"${A ? ` title="${esc(A.n)}"` : ''}>${A ? A.e : v === 'c' ? '🪙' : v === 'k' ? '🪨' : ''}</span>`; }).join('')}</div>`;
      h += all ? '<button class="fm-ctb" data-a="nalaziste">🏺 Novo nalazište</button>' : `<div class="fm-row"><button class="ghost" style="flex:1" data-a="nalaziste" ${canSkip ? '' : 'disabled'}>Novo polje · ${F.ISK.skip.m_kamen} 🪨</button><button class="ghost" style="flex:1" data-a="lopatice" ${L.n + F.ISK.toolN > F.ISK.max || !F.has(f, F.ISK.tool) ? 'disabled' : ''}>+${F.ISK.toolN} lopatice · ${F.ISK.tool.m_kamen} 🪨</button></div>`;
      h += zbirke();
      return sheetBox('🏺 Iskopine', h + mvb);
    }
    // sve četiri zbirke; nepronađeni predmeti su sakriveni
    function zbirke() {
      const du = F.artDup(f), sh = F.muzShow(f);
      return `<h4 class="fm-th">📖 Zbirke · ${F.artN(f)} / ${Object.keys(F.ART).length}</h4>` + (du ? `<button class="fm-ctb" data-a="artProdaj">Prodaj duplikate · ${num(du)} 🪙</button>` : '') + Object.keys(F.ZB).map(z => { const Z = F.ZB[z], ful = F.artFull(f, z), lock = f.lv < Z.lv;
        return `<div class="fm-zb2${ful ? ' ful' : ''}"><b>${Z.e} ${Z.n}</b><small>${lock ? `🔒 razina ${Z.lv}` : `${ful ? '✔' : 'cijela zbirka:'} ${Z.b}`}</small><div>${Object.keys(F.ART).filter(k => F.ART[k].z === z).map(k => { const n = (f.art || {})[k] || 0, A = F.ART[k]; return `<span class="${n ? '' : 'no'}" title="${n ? esc(A.n) : 'još nije pronađeno'}">${n ? A.e : '?'}${n > 1 ? `<i>×${n}</i>` : ''}<em>${n ? esc(A.n) : '???'}</em>${n && f.muz && !sh.includes(k) ? '<em>(u spremištu)</em>' : ''}</span>`; }).join('')}</div></div>`; }).join('');
    }
    function muzSheet() {
      const M = f.muz, t = nowS(); if (!M) return '';
      const cash = Math.floor(F.muzCash(f, t)), U = F.MUZ[M.l + 1], cap = F.MUZ[M.l].cap, n = F.artN(f);
      let h = nav + `<p class="fm-left">Razina <b>${M.l}</b> / ${F.MUZ.length - 1} · izloženo <b>${Math.min(n, cap)} / ${cap}</b> · ulaznice <b>${num(Math.round(F.muzRate(f)))} 🪙 / h</b></p><button class="fm-ctb" data-a="muzBlagajna" ${cash < 1 ? 'disabled' : ''}>🎟️ Uzmi ulaznice · ${num(cash)} 🪙</button><p class="muted fm-note">${n ? `Blagajna se puni najviše ${F.MUZ_H} h. Muzej sam izlaže najvrjednije predmete koji stanu.` : 'Muzej je još prazan: pronađi predmete u iskopinama.'}</p>`;
      if (U) h += `<h4 class="fm-th">⬆️ Razina ${M.l + 1}: mjesta za ${U.cap} predmeta</h4>${needChips(U.need)}<button class="fm-ctb" data-a="muzUp" ${f.c < U.c || !F.has(f, U.need) ? 'disabled' : ''}>Nadogradi · ${num(U.c)} 🪙</button>`;
      return sheetBox('🖼️ Muzej', h + zbirke() + mvb);
    }
    // 🦓 v2.53: safari park (pregled i jedna nastamba)
    const boja = v => `<span class="fm-boja b${v}">${F.BOJE[v].n}</span>`;
    function safariSheet() {
      const S = f.sf, t = nowS(); if (!S) return '';
      if (sheet.z && S.z[sheet.z]) {
        const k = sheet.z, A = F.SAFARI[k], Z = S.z[k], n = Z.v.length, fed = Z.g > t, food = F.sfFood(k, n), full = n >= F.SF.max;
        let h = `<button class="ghost small" data-a="safari">← Safari park</button><p class="fm-left">${A.e} Životinja: <b>${n} / ${F.SF.max}</b> · ulaznice: <b>${num(Math.round(F.sfRate(f, k)))} 🪙 / h</b></p>`;
        h += `<p class="fm-left">${Z.v.slice().sort((a, b) => b - a).map(boja).join(' ')}</p>`;
        if (Z.b && t >= Z.b.e && Z.b.v != null) {
          const v = Z.b.v, mn = Math.min(...Z.v), stay = !full || mn < v, nw = !((S.al[k] || 0) >> v & 1);
          h += `<div class="fm-ord ok"><div class="fm-oh"><span class="fm-oi">🍼</span><b>Stiglo je mladunče!</b></div><p class="fm-left">Boja: ${boja(v)}${nw ? ' · 📖 novo u albumu!' : ''}</p>${full && stay ? `<p class="muted fm-note">Nastamba je puna: mladunče zamjenjuje jednu životinju (${F.BOJE[mn].n} boja), a ona se proda.</p>` : full ? '<p class="muted fm-note">Nastamba je puna jednako rijetkih životinja.</p>' : ''}<div class="fm-arb"><button class="small ghost" data-sfm="${k}">Prodaj · ${num(F.sfSell(k, v))} 🪙</button><button class="small" data-sfm="${k}" data-keep="1" ${stay ? '' : 'disabled'}>Zadrži</button></div></div>`;
        } else if (Z.b) h += `<p class="fm-left">🍼 Mladunče stiže za <b class="fm-cd" data-e="${Z.b.e}">${fmtLeft(Z.b.e - t)}</b></p>`;
        h += `<h4 class="fm-th">🥕 Hrana</h4><p class="fm-left">${fed ? `Site su još <b class="fm-cd" data-e="${Z.g}">${fmtLeft(Z.g - t)}</b>.` : 'Gladne su! Dok ih ne nahraniš, posjetitelji ne dolaze.'}</p>${needChips(food)}<button class="fm-ctb" data-sfh="${k}" ${Z.g - t > F.SF.feed * F.H / 2 || !F.has(f, food) ? 'disabled' : ''}>${Z.g - t > F.SF.feed * F.H / 2 ? 'Još su site' : `Nahrani za ${F.SF.feed} h`}</button>`;
        if (!Z.b) {
          const q = F.sfFood(k, 2), od = F.sfOdds(Z.v);
          h += `<h4 class="fm-th">🍼 Mladunče</h4><p class="muted fm-note">Stiže za ${A.h} h. Šanse: ${od.map((p, v) => `${F.BOJE[v].n} ${Math.round(p * 100)} %`).join(' · ')}. Rijetki roditelji povećavaju šansu za rijetke boje.</p>${needChips(q)}<button class="fm-ctb" data-sfp="${k}" ${n < 2 || !fed || !F.has(f, q) ? 'disabled' : ''}>${n < 2 ? 'Trebaju dvije životinje' : !fed ? 'Prvo ih nahrani' : '🍼 Dobij mladunče'}</button>`;
        }
        if (!full) h += `<button class="fm-opt" data-sfb="${k}" ${f.c < F.sfBuy(k, n) ? 'disabled' : ''}><span class="fm-oe">➕</span><span class="fm-ot"><b>Kupi još jednu</b><small>obična boja</small></span><span class="fm-oc">${num(F.sfBuy(k, n))} 🪙</span></button>`;
        h += '<button class="ghost small" data-a="move">✋ Premjesti nastambu</button>';
        return sheetBox(`${A.e} ${A.n}`, h);
      }
      const ks = Object.keys(S.z), cash = Math.floor(F.sfCash(f, t)), rate = ks.reduce((a, k) => a + (S.z[k].g > t ? F.sfRate(f, k) : 0), 0), al = F.sfAlbum(f), all = Object.keys(F.SAFARI).length * F.BOJE.length;
      let h = `<p class="fm-left">🎟️ U blagajni: <b>${num(cash)} 🪙</b> · sad <b>${num(Math.round(rate))} 🪙 / h</b></p><button class="fm-ctb" data-a="safBlag" ${cash < 1 ? 'disabled' : ''}>🎟️ Uzmi ulaznice · ${num(cash)} 🪙</button>`;
      if (ks.some(k => S.z[k].g - t < F.SF.feed * F.H / 2)) h += '<button class="fm-ctb" data-sfh="">🥕 Nahrani sve</button>';
      h += ks.map(k => { const A = F.SAFARI[k], Z = S.z[k]; return `<button class="fm-opt" data-saf="${k}"><span class="fm-oe">${A.e}</span><span class="fm-ot"><b>${A.n} · ${Z.v.length}/${F.SF.max}</b><small>${Z.b ? (t >= Z.b.e ? '🍼 stiglo je mladunče! · ' : `🍼 za ${fmtLeft(Z.b.e - t)} · `) : ''}${Z.g > t ? `site još ${fmtLeft(Z.g - t)}` : '🥕 gladne su'}</small></span><span class="fm-oc">›</span></button>`; }).join('');
      if (ks.length < Object.keys(F.SAFARI).length) h += '<button class="ghost small" data-a="safShop">➕ Nova nastamba</button>';
      h += `<h4 class="fm-th">📖 Album · ${al} / ${all}</h4><p class="muted fm-note">Svaka nova boja donosi nagradu i trajno 1 % više od ulaznica. Više stanovnika u selu znači i više posjetitelja.</p>`;
      h += Object.keys(F.SAFARI).map(k => `<p class="fm-left">${F.SAFARI[k].e} ${F.BOJE.map((B, v) => (S.al[k] || 0) >> v & 1 ? boja(v) : `<span class="fm-boja no">${B.n}</span>`).join(' ')}</p>`).join('');
      return sheetBox('🦓 Safari park', h);
    }
    const cargoN = q => Object.values(q).reduce((a, b) => a + b, 0);
    const dealTxt = (to, q) => { const D = F.brodDeal(to, q, nowS()), m = Object.keys(D.m).map(it => `${D.m[it]} ${I[it].e}`).join(' + '); return D.n ? `Teret ${D.n} / ${F.brodHold(f)} · dobit ćeš <b>${num(D.c)} 🪙</b>${m ? ` + <b>${m}</b>` : ''}${D.v < F.BROD.min ? `<br>⚠️ Teret mora vrijediti barem ${num(F.BROD.min)} 🪙.` : ''}` : `Teret 0 / ${F.brodHold(f)} · odaberi što šalješ`; };
    const dealOk = (to, q) => { const D = F.brodDeal(to, q, nowS()); return D.n > 0 && D.n <= F.brodHold(f) && D.v >= F.BROD.min && F.has(f, q); };
    function lukaSheet() {
      const v = f.br && f.br.v, t = nowS(); if (!v) return '';
      if (sheet.to) { // utovar
        const P = F.PORTS[sheet.to], q = sheet.cg || (sheet.cg = {}), ask = F.portAsk(sheet.to, t), hold = F.brodHold(f);
        for (const it in q) { q[it] = Math.min(q[it], f.inv[it] || 0); if (!q[it]) delete q[it]; }
        const its = Object.keys(F.RECIPES).filter(it => f.inv[it]).sort((a, b) => ask.includes(b) - ask.includes(a) || I[b].p - I[a].p);
        let h = `<button class="ghost small" data-a="lukaBack">← Luke</button><p class="muted fm-note">${P.n} sad posebno traži: ${ask.map(it => `<b>${I[it].e} ${esc(I[it].n)}</b>`).join(', ')} (plaća ${Math.round((F.BROD.ask - 1) * 100)} % više).</p>`;
        h += its.length ? its.map(it => `<div class="fm-seedr"><div class="fm-opt${ask.includes(it) ? ' on' : ''}" style="cursor:default"><span class="fm-oe">${I[it].e}</span><span class="fm-ot"><b>${esc(I[it].n)}${ask.includes(it) ? ' 🔥' : ''}</b><small>imaš ${f.inv[it]} · ${num(I[it].p)} 🪙 / kom</small></span></div><div class="fm-qty${q[it] ? ' on' : ''}"><input type="range" class="fm-sl" min="0" max="${Math.min(hold, f.inv[it])}" step="1" value="${q[it] || 0}" data-cs="${it}" aria-label="Koliko natovariti: ${esc(I[it].n)}"><b>${q[it] || 0}</b></div></div>`).join('') : '<p class="muted">Nemaš proizvoda iz radionica. Brodovi voze samo prerađenu robu (kruh, sir, vino, ulje…).</p>';
        h += `<p class="fm-left fm-deal">${dealTxt(sheet.to, q)}</p><button class="fm-plsel" data-a="isplovi" ${dealOk(sheet.to, q) ? '' : 'disabled'}>⛵ Isplovi u ${{ trst: 'Trst', venecija: 'Veneciju', dubrovnik: 'Dubrovnik' }[sheet.to]} (${fmtDur(Math.round(F.brodMs(f, sheet.to) / F.MIN))})</button>`;
        return sheetBox(`${P.e} ${P.n}`, h);
      }
      const free = v.filter(x => !x).length, rd = F.brodReady(f, t);
      let h = v.map((b, i) => !b ? `<div class="fm-opt" style="cursor:default"><span class="fm-oe">⛵</span><span class="fm-ot"><b>${i + 1}. brod</b><small>u luci, spreman za utovar</small></span></div>`
        : t >= b.e ? `<div class="fm-opt on" style="cursor:default"><span class="fm-oe">📦</span><span class="fm-ot"><b>${i + 1}. brod se vratio</b><small>${F.PORTS[b.to].n}: ${num(b.c)} 🪙 ${Object.keys(b.m).map(it => `+ ${b.m[it]} ${I[it].e}`).join(' ')}</small></span></div>`
          : `<div class="fm-opt" style="cursor:default"><span class="fm-oe">🌊</span><span class="fm-ot"><b>${i + 1}. brod · ${F.PORTS[b.to].n}</b><small>vraća se za <b class="fm-cd" data-e="${b.e}">${fmtLeft(b.e - t)}</b></small><span class="fm-pbar"><i style="width:${Math.round(100 * (t - b.t) / (b.e - b.t))}%"></i></span></span></div>`).join('');
      if (rd) h += '<button class="fm-ctb" data-a="istovar">📦 Istovari</button>';
      const N = F.BROD.buy[v.length];
      if (N) h += `<button class="fm-opt" data-a="kupiBrod" ${f.lv < N.lv || f.c < N.c ? 'disabled' : ''}><span class="fm-oe">➕</span><span class="fm-ot"><b>Kupi ${v.length + 1}. brod</b><small>${f.lv < N.lv ? '🔒 razina ' + N.lv : 'još jedno putovanje istovremeno'}</small></span><span class="fm-oc">${num(N.c)} 🪙</span></button>`;
      h += `<h4 class="fm-th">🧭 Kamo ploviti?</h4><p class="muted fm-note">Natovari robu iz radionica (do ${F.brodHold(f)} komada). Što teret više vrijedi, to brod donese više novčića i građe za Arenu i nove recepte.</p>`;
      h += Object.keys(F.PORTS).map(k => { const P = F.PORTS[k], lock = f.lv < P.lv; return `<button class="fm-opt" data-luka="${k}" ${lock || !free ? 'disabled' : ''}><span class="fm-oe">${P.e}</span><span class="fm-ot"><b>${P.n}</b><small>${lock ? '🔒 razina ' + P.lv : `${fmtDur(Math.round(F.brodMs(f, k) / F.MIN))} · novčići ×${String(P.k).replace('.', ',')} · dovozi ${Object.keys(P.m).map(it => I[it].e + ' ' + I[it].n.toLowerCase()).join(', ')}<br>traži: ${F.portAsk(k, t).map(it => I[it].e).join(' ')}`}</small></span><span class="fm-oc">›</span></button>`; }).join('');
      if (!free) h += '<p class="muted fm-note">Svi su brodovi na putu ili čekaju istovar.</p>';
      return sheetBox('⛵ Luka na Brijunu', h);
    }

    // ---------- ⚔️ v2.40: tvrđava, vojska i napadi (Školjić) ----------
    const T_ = F.TROOPS, D_ = F.DEF;
    const zvj = z => '⭐'.repeat(z) + '☆'.repeat(3 - z);
    const lootLine = (c, it) => [c ? num(c) + ' 🪙' : '', ...Object.keys(it || {}).map(k => `${it[k]} ${I[k] ? I[k].e : ''}`)].filter(Boolean).join(', ');
    const armyTxt = a => Object.keys(a || {}).filter(k => a[k] > 0 && T_[k]).map(k => `${a[k]} ${T_[k].e}`).join(' ') || '—';
    function vojskaSheet() {
      const vb = f.vb, tb = sheet.tab || 'vojska', t = nowS();
      if (!vb) return '';
      const T0 = F.TVR[vb.l], tabs = [['vojska', '🪖 Vojska'], ['napad', '⚔️ Napad'], ['rp', '📜 Izvještaji']];
      let h = `<div class="fm-cats">${tabs.map(([k, n]) => `<button class="small ${tb === k ? '' : 'ghost'}" data-vt="${k}">${n}${k === 'rp' && (vb.rp || []).some(r => !r.a && t - r.t < F.VB.osveta && !r.rv && r.z) ? ' ❗' : ''}</button>`).join('')}</div>`;
      const sp = F.armySpace(vb), qs = F.queueSpace(vb);
      if (tb === 'vojska') {
        h += `<p class="fm-left">🪖 Vojska: <b>${sp}</b> / ${T0.cap} mjesta${qs ? ` · na obuci ${qs}` : ''}</p><p class="muted fm-note">Spremno: ${armyTxt(vb.tr)}</p>`;
        h += '<p class="muted fm-note">Svaka vrsta vojnika ima svoju zgradu na Školjiću i sve zgrade obučavaju odjednom. Dodirni zgradu da obučiš vojnike.</p>';
        h += Object.keys(T_).map(k => {
          const T = T_[k], V = F.VOJARNE[k], B = (vb.b || {})[k], lock = T.vl > vb.l;
          if (B) { const q = B.q || []; return `<button class="fm-opt" data-vo="${k}"><span class="fm-oe">${V.e}</span><span class="fm-ot"><b>${V.n}</b><small>${T.e} ${T.n}${vb.tr[k] ? ` · spremno ${vb.tr[k]}` : ''}${q.length ? ` · ⏳ ${q.length} na obuci, gotovo za <b class="fm-cd" data-e="${q[q.length - 1]}">${fmtLeft(q[q.length - 1] - t)}</b>` : ''}</small></span><span class="fm-oc">›</span></button>`; }
          return `<button class="fm-opt" data-shop="k:${k}" ${lock || f.c < V.c ? 'disabled' : ''}><span class="fm-oe">${V.e}</span><span class="fm-ot"><b>Izgradi: ${V.n}</b><small>${lock ? `🔒 tvrđava razine ${T.vl}` : `2 × 2 · obučava ${T.e} ${T.n}`}</small></span><span class="fm-oc">${num(V.c)} 🪙</span></button>`;
        }).join('');
        h += '<p class="muted fm-note">Hranu (krumpir, kukuruz, kruh, ulje…) proizvodiš na glavnom otoku. Vojnici koji su kod kuće brane tvrđavu upola snage i ne ginu u obrani; u napadu oni koji padnu ne vraćaju se.</p>';
      } else if (tb === 'napad') {
        const D = vb.d && vb.d.d === todayKey() ? vb.d : { n: 0, g: 0 }, fee = F.VB.find * vb.l, has = F.armyCount(vb) > 0;
        h += `<p class="fm-left">🪖 Za napad je spremno: <b>${armyTxt(vb.tr)}</b></p>`;
        if (!has) h += '<p class="muted fm-note">Prvo obuči vojnike (🪖 Vojska).</p>';
        h += `<button class="fm-opt" data-a="vtrazi" ${!has || D.n >= F.VB.perDay || f.c < fee ? 'disabled' : ''}><span class="fm-oe">🔎</span><span class="fm-ot"><b>Traži protivnika</b><small>tvrđava sličnog ugleda · danas ${D.n}/${F.VB.perDay} napada</small></span><span class="fm-oc">${fee} 🪙</span></button>`;
        h += `<button class="fm-opt" data-a="vgusari" ${!has || D.g >= F.VB.gusari ? 'disabled' : ''}><span class="fm-oe">🏴‍☠️</span><span class="fm-ot"><b>Gusarsko gnijezdo</b><small>vježba: plijen su samo novčići · danas ${D.g}/${F.VB.gusari}</small></span><span class="fm-oc">do ${F.npcCoins(vb.l, 100)} 🪙</span></button>`;
        h += `<p class="muted fm-note">Prije napada vidiš protivnikov otok i koliko možeš oteti. U bitki sam/a spuštaš vojnike dodirom na kartu (izvan crvene zone oko zgrada, galije samo na more) i oni ruše zgradu po zgradu. Tko ne bude spušten, ostaje kod kuće, a tko padne, ne vraća se. Bitka traje najviše ${Math.round(F.BK.T * F.BK.dt / 60)} min. Srušiš li pola, dobiješ ⭐, tvrđavu ⭐ i sve ⭐. Oteti se može ${Math.round(F.VB.loot * 100)} % novčića iznad riznice (najviše ${num(T0.maxLoot)} 🪙) i do ${F.VB.items} stvari iz spremišta. Prijatelje možeš napasti i iz posjeta (Susjedi → Posjeti). Napadnuti dobiju štit 🛡 na ${Math.round(F.VB.shield / F.H)} h, a svaka tvrđava može biti napadnuta najviše ${F.VB.hitDay} puta na dan.</p>`;
      } else {
        const rp = vb.rp || [];
        h += rp.length ? `<ul class="fm-log fm-rp">${rp.map(r => {
          const when = new Date(r.t - off).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
          const lt = lootLine(r.c, r.it);
          if (r.a) return `<li>${r.nk ? '☢️' : '⚔️'} Napao/la si <b>${esc(r.n)}</b>: ${zvj(r.z)} ${r.pct} %${lt ? ` · oteto ${lt}` : ''}${r.du ? ` · 🏅 ${r.du > 0 ? '+' : ''}${r.du}` : ''}${Object.keys(r.lost || {}).length ? ` · palo: ${armyTxt(r.lost)}` : ''} <small class="muted">${when}</small></li>`;
          const can = !r.rv && t - r.t < F.VB.osveta && r.id;
          return `<li>${r.nk ? '☢️' : r.z ? '🔥' : '🛡'} <b>${esc(r.n)}</b> te napao/la${r.nk ? ' nuklearkom' : ''}: ${zvj(r.z)} ${r.pct} %${lt ? ` · oteto ${lt}` : ' · ništa nije oteto'}${r.dp ? ` · nagrada za obranu +${r.dp} 🪙` : ''}${r.du ? ` · 🏅 ${r.du}` : ''} <small class="muted">${when}</small>${can ? ` <button class="small" data-osveta="${r.id}" ${F.armyCount(vb) ? '' : 'disabled'}>⚔️ Osveta</button>` : r.rv ? ' <small>✔ osveta</small>' : ''}</li>`;
        }).join('')}</ul><p class="muted fm-note">Osveta vrijedi 24 sata i ide i preko štita.</p>` : '<p class="muted">Još nema bitaka.</p>';
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>⚔️ Vojska · tvrđava ${vb.l}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // 🏯 tvrđava (v2.42, Ivan): glavna zgrada se samo nadograđuje
    function tvrdavaSheet() {
      const vb = f.vb, t = nowS(); if (!vb) return '';
      const T0 = F.TVR[vb.l], sp = F.armySpace(vb), cl = F.vbClosedCount(vb);
      let h = `<div class="fm-house"><div class="fm-hst"><span>🏯 <b>${vb.l}</b><small>razina</small></span><span>🪖 <b>${sp}/${T0.cap}</b><small>vojska</small></span><span>🏅 <b>${num(vb.u || 0)}</b><small>ugled</small></span><span>💰 <b>${num(T0.safe)}</b><small>riznica</small></span></div>`;
      h += vb.sh > t ? `<p class="fm-left">🛡 Štit: nitko te ne može napasti još <b class="fm-cd" data-e="${vb.sh}">${fmtLeft(vb.sh - t)}</b>. Ako ti napadneš nekoga, štit nestaje.</p>` : '<p class="fm-left">⚔️ Nemaš štit: drugi te mogu napasti.</p>';
      h += `<p class="fm-left">🧱 Unutar zidina: <b>${cl.n}</b> od ${cl.of} zgrada</p><p class="muted fm-note">Zidine štite samo ono što potpuno zatvore u krug (bez rupa, i dijagonalno ne smije biti prolaza). U bitki pješaci ne mogu proći kroz zid: moraju srušiti komad po komad, a obrane ih za to vrijeme gađaju. Strijelci, topnici i HIMARS gađaju preko zida kad su dovoljno blizu.</p>`;
      h += `<p class="muted fm-note">Tvrđava (${num(T0.hp)} ❤️, gađa ${T0.dps}) je srce baze: o njoj ovisi veličina vojske, koje vojarne i obrane smiješ graditi i koliko je novčića u riznici sigurno.</p>`;
      h += upRow('v') + `<div class="fm-row"><button data-a="vojska" style="flex:1">⚔️ Vojska i napadi</button></div><div class="fm-row"><button class="ghost" data-a="vshop" style="flex:1">🧱 Gradi vojarne i obrane</button><button class="ghost" data-a="move" data-mv="v" style="flex:1">✋ Premjesti</button></div></div>`;
      { const N = F.NUKE, need = Object.keys(N.f).map(it => `<span class="${(f.inv[it] || 0) >= N.f[it] ? '' : 'miss'}">${N.f[it]}${I[it].e}</span>`).join(' '), nk = vb.nk || 0, lock = vb.l < N.vl;
        h += `<div class="fm-vt${lock || nk >= N.max || f.c < N.c || !F.has(f, N.f) ? ' no' : ''}"><span class="fm-oe">${N.e}</span><span class="fm-ot"><b>${N.n} · u silosu ${nk}/${N.max}</b><small>${lock ? `🔒 tvrđava razine ${N.vl}` : `jednokratni udar prije bitke: sve zgrade i posada ostanu na ${Math.round(N.left * 100)} % snage`}</small><small>${num(N.c)} 🪙 + ${need}</small></span><span class="fm-vbtn"><button class="small" data-a="nukeBuy" ${lock || nk >= N.max || f.c < N.c || !F.has(f, N.f) ? 'disabled' : ''}>Kupi</button></span></div>`; }
      const nx = F.TVR[vb.l + 1];
      if (nx) h += `<p class="muted fm-note">Razina ${vb.l + 1}: vojska ${nx.cap}, riznica ${num(nx.safe)} 🪙, plijen do ${num(nx.maxLoot)} 🪙${Object.keys(T_).filter(k => T_[k].vl === vb.l + 1).map(k => ` · novo: ${F.VOJARNE[k].e} ${F.VOJARNE[k].n} (${T_[k].n})`).join('')}${Object.keys(D_).filter(k => D_[k].vl === vb.l + 1).map(k => ` · ${D_[k].e} ${D_[k].n}`).join('')}.</p>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>🏯 Tvrđava · razina ${vb.l}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // vojarna: obuka jedne vrste vojnika
    function vojarnaSheet() {
      const vb = f.vb, k = sheet.t, B = vb && vb.b && vb.b[k], T = T_[k], V = F.VOJARNE[k], t = nowS();
      if (!B) return '';
      const T0 = F.TVR[vb.l], sp = F.armySpace(vb), qs = F.queueSpace(vb), q = B.q || [], qm = F.vojQMax(vb);
      const room = T0.cap - sp - qs >= T.sp, ok = room && q.length < qm && f.c >= T.c && F.has(f, T.f);
      const need = Object.keys(T.f).map(it => `<span class="${(f.inv[it] || 0) >= T.f[it] ? '' : 'miss'}">${T.f[it]}${I[it].e}</span>`).join(' ');
      let h = `<p class="fm-left">🪖 Vojska: <b>${sp}</b> / ${T0.cap}${qs ? ` · na obuci ${qs}` : ''} · ${T.e} spremno: <b>${vb.tr[k] || 0}</b></p>`;
      h += `<div class="fm-vt${ok ? '' : ' no'}"><span class="fm-oe">${T.e}</span><span class="fm-ot"><b>${T.n}</b><small>⚔️ ${T.atk}${T.str ? ' (×' + T.str + ' na zgrade)' : ''} · ❤️ ${T.hp}${T.rng ? ' · 🎯 iz daljine (preko zidina)' : ''} · ${T.sp} mj. · ${fmtDur(T.m)}</small><small>${T.c} 🪙 + ${need}</small></span><span class="fm-vbtn"><button class="small" data-train="${k}" data-n="1" ${ok ? '' : 'disabled'}>+1</button><button class="small ghost" data-train="${k}" data-n="5" ${ok ? '' : 'disabled'}>+5</button></span></div>`;
      h += `<div class="fm-q fm-vq">${q.map((e, x) => `<span class="fm-job${x === 0 ? '' : ' wait'}" data-e="${e}">${T.e}${x === 0 ? `<small class="fm-tm">${fmtLeft(e - t)}</small>` : ''}</span>`).join('')}${Array.from({ length: Math.max(0, qm - q.length) }, () => '<span class="fm-job free"></span>').join('')}</div>`;
      if (q.length) h += `<div class="fm-row"><span class="muted" style="flex:1">Sve gotovo za <b class="fm-cd" data-e="${q[q.length - 1]}">${fmtLeft(q[q.length - 1] - t)}</b></span><button class="small ghost" data-trainx="${k}">✕ Otkaži zadnjeg</button></div>`;
      if (!room) h += '<p class="muted fm-note">Vojska je puna: nadogradi tvrđavu za više mjesta.</p>';
      h += `<div class="fm-row"><button class="ghost" data-a="vojska" style="flex:1">⚔️ Sva vojska</button><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button></div>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${V.e} ${V.n}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // današnji dan kao na serveru (Zagreb) da se brojač napada slaže; server ionako provjerava
    const todayKey = () => today;
    function obranaSheet() {
      const vb = f.vb, o = vb && vb.o[sheet.i];
      if (!o) return '';
      const D = D_[o[0]], l = o[3] || 1, m = F.defMul(l), mx = Math.min(5, vb.l), c = F.defUpCost(o[0], l);
      let h = `<p class="fm-left">★ Razina ${l} · ❤️ ${Math.round(D.hp * m)}${D.dps ? ` · ⚔️ ${Math.round(D.dps * m)}${D.trap ? ' (jednom)' : ''}` : ''}</p><p class="muted fm-note">${D.wall ? 'Pješaci ne mogu kroz zidine: moraju ih rušiti komad po komad. Strijelci, topnici i HIMARS gađaju preko njih kad su blizu. Ne broje se u postotak rušenja.' : D.trap ? 'Skrivena zamka: opali kad napadač stane na nju i rani sve oko sebe. Ne broji se u rušenje.' : D.spl ? `Katapult baca kamenje daleko (do ${D.r} polja, ali ne preblizu) i pogađa sve vojnike oko mjesta pada.` : D.melee ? 'Vrelo ulje pada na pješake i konjanike tik uz kulu (strijelci i topnici su predaleko).' : `Gađa napadače u dometu od ${D.r} polja dok god stoji.`}</p>`;
      h += l >= 5 ? '<p class="muted fm-note">⭐ Najviša razina.</p>' : `<button class="fm-opt" data-oup="${sheet.i}" ${l >= mx || f.c < c ? 'disabled' : ''}><span class="fm-oe">⬆️</span><span class="fm-ot"><b>Nadogradi na razinu ${l + 1}</b><small>${l >= mx ? `🔒 treba tvrđava razine ${l + 1}` : `❤️ ${Math.round(D.hp * F.defMul(l + 1))}${D.dps ? ` · ⚔️ ${Math.round(D.dps * F.defMul(l + 1))}` : ''}`}</small></span><span class="fm-oc">${num(c)} 🪙</span></button>`;
      if (D.wall && l < 5) { // v2.50 (Ivan): cijeli red zidina odjednom
        const rows = [['h', '↔️ Cijeli vodoravni red'], ['v', '↕️ Cijeli okomiti red'], ['sve', `🧱 Sve zidine razine ${l}`]].map(([r, n]) => [r, n, F.wallRow(vb, sheet.i, r).length]).filter(([r, , n], i, a) => n > 1 && (r !== 'sve' || n > Math.max(a[0][2], a[1][2])));
        for (const [r, n, cnt] of rows) h += `<button class="fm-opt" data-oup="${sheet.i}" data-row="${r}" ${l >= mx || f.c < c ? 'disabled' : ''}><span class="fm-oe">⬆️</span><span class="fm-ot"><b>${n} (${cnt} kom)</b><small>${l >= mx ? `🔒 treba tvrđava razine ${l + 1}` : `svi na razinu ${l + 1}${f.c < c * cnt ? ` · novčića ima za ${Math.floor(f.c / c)}` : ''}`}</small></span><span class="fm-oc">${num(c * cnt)} 🪙</span></button>`;
      }
      h += `<div class="fm-row"><button class="ghost" data-a="move" style="flex:1">✋ Premjesti</button><button class="ghost" data-a="remove" style="flex:1">🗑 Ukloni</button></div>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${D.e} ${D.n}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // ⚔️ rezultat bitke (nakon animacije)
    // 📈 burza (v2.47): cijene stižu sa servera (farmaBurza), osvježavaju se dok je prozor otvoren
    let bz = null, bzAsk = 0;
    const spark = (h, up) => { if (!h || h.length < 2) return ''; const lo = Math.min(...h), hi = Math.max(...h), w = 90, ht = 26, d = hi - lo || 1;
      return `<svg class="fm-bzsp" viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" aria-hidden="true"><polyline fill="none" stroke="${up ? '#2e8b3e' : '#c0392b'}" stroke-width="1.6" points="${h.map((p, i) => `${(i * w / (h.length - 1)).toFixed(1)},${(ht - 2 - (p - lo) / d * (ht - 4)).toFixed(1)}`).join(' ')}"/></svg>`; };
    function burzaSheet() {
      const B = F.BURZA, mine = f.bz || {};
      let h = '';
      if (!bz) h = '<p class="muted">Učitavam cijene…</p>';
      else {
        const t = nowS(), ev = bz.ev && t - bz.ev.at < 2 * F.H ? bz.ev : null;
        let val = 0, paid = 0;
        for (const k in mine) { val += Math.floor(mine[k].n * (bz.p[k] || 0) * (1 - B.fee)); paid += mine[k].c; }
        h += `<p class="muted fm-note">Cijene su iste za sve igrače i mijenjaju se svakih ${Math.round(B.step / F.MIN)} min (sljedeća promjena za <b class="fm-cd" data-e="${bz.next}">${fmtLeft(bz.next - t)}</b>). Kupi jeftino, prodaj skupo! Provizija je ${(B.fee * 100).toFixed(1).replace('.', ',')} % pri kupnji i pri prodaji.</p>`;
        if (ev) h += `<p class="fm-left">📰 <b>${esc(B.s[ev.k].e + ' ' + ev.t)}</b> ${ev.d > 0 ? '📈' : '📉'}</p>`;
        if (Object.keys(mine).length) h += `<p class="fm-left">💼 Tvoje dionice vrijede <b>${num(val)} 🪙</b> · ${val - paid >= 0 ? `<span class="fm-up">zarada +${num(val - paid)}</span>` : `<span class="fm-dn">gubitak ${num(val - paid)}</span>`} 🪙</p>`;
        h += Object.keys(B.s).map(k => {
          const S = B.s[k], p = bz.p[k], hs = bz.h[k] || [p], ago = hs[Math.max(0, hs.length - 13)], ch = ago ? (p - ago) / ago * 100 : 0, H0 = mine[k], up = ch >= 0;
          const buy1 = Math.ceil(p * (1 + B.fee));
          return `<div class="fm-bz"><div class="fm-bzh"><span class="fm-oe">${S.e}</span><span class="fm-ot"><b>${esc(S.n)}</b><small><b>${String(p).replace('.', ',')} 🪙</b> <span class="${up ? 'fm-up' : 'fm-dn'}">${up ? '▲' : '▼'} ${Math.abs(ch).toFixed(1).replace('.', ',')} % / 1 h</span>${H0 ? ` · imaš <b>${H0.n}</b> (plaćeno ${num(H0.c)} 🪙)` : ''}</small></span>${spark(hs, up)}</div>
            <div class="fm-bzb"><button class="small" data-bz="${k}" data-n="1" ${f.c < buy1 ? 'disabled' : ''}>Kupi 1</button><button class="small" data-bz="${k}" data-n="10" ${f.c < buy1 * 10 ? 'disabled' : ''}>Kupi 10</button><button class="small" data-bz="${k}" data-n="100" ${f.c < buy1 * 100 ? 'disabled' : ''}>Kupi 100</button>${H0 ? `<button class="small ghost" data-bz="${k}" data-n="-10">Prodaj 10</button><button class="small ghost" data-bz="${k}" data-n="-${H0.n}">Prodaj sve</button>` : ''}</div></div>`;
        }).join('');
        h += `<p class="muted fm-note">Najviše ${num(B.max)} dionica jedne tvrtke. Ako ih od prije imaš više, možeš ih zadržati ili prodati. Graf pokazuje zadnjih ${Math.round(B.hist * B.step / F.H)} sati.</p>`;
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>📈 Burza dionica</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // 💠 kripto (v2.60): cijene stižu sa servera (farmaKripto); uz svaku trgovinu šaljemo cijenu koju igrač vidi
    let kr = null, krAsk = 0;
    const askKr = () => { krAsk = Date.now(); opts.send({ type: 'farmaKripto' }); };
    const dec = p => p.toLocaleString('hr-HR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const krChart = (h, up) => { if (h.length < 2) return '<p class="muted fm-note">Graf se puni, novo izdanje tek je krenulo.</p>';
      const lo = Math.min(...h), hi = Math.max(...h), w = 300, ht = 70, d = hi - lo || 1, pt = h.map((p, i) => `${(i * w / (h.length - 1)).toFixed(1)},${(ht - 3 - (p - lo) / d * (ht - 6)).toFixed(1)}`).join(' '), c = up ? '#2e8b3e' : '#c0392b';
      return `<div class="fm-krc"><svg viewBox="0 0 ${w} ${ht}" preserveAspectRatio="none" aria-hidden="true"><polygon fill="${c}" opacity=".13" points="0,${ht} ${pt} ${w},${ht}"/><polyline fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" points="${pt}"/></svg><small>${dec(hi)}</small><small>${dec(lo)}</small></div>`; };
    function kriptoSheet() {
      const R = F.KRIPTO, mine = f.kr || {};
      let h = '';
      if (!kr) h = '<p class="muted">Učitavam cijene…</p>';
      else {
        const t = nowS(), ev = kr.ev && t - kr.ev.at < 2 * F.H ? kr.ev : null, left = F.kriptoLeft(f, today);
        h += `<p class="fm-krw">⚠️ <b>Može pasti na nulu!</b> Uloži samo ono što ti nije žao izgubiti. Valute su izmišljene i vrijede samo u Stanciji, bez pravog novca.</p>
          <p class="muted fm-note">Cijene su iste za sve i mijenjaju se svakih ${Math.round(R.step / F.MIN)} min (sljedeća promjena za <b class="fm-cd" data-e="${kr.next}">${fmtLeft(kr.next - t)}</b>). Provizija je ${Math.round(R.fee * 100)} % pri kupnji i pri prodaji.</p>
          <p class="fm-left">Danas možeš uložiti još <b>${num(left)} 🪙</b> <small class="muted">od ${num(F.kriptoDay(f))}</small></p>`;
        if (ev) h += `<p class="fm-left">📰 <b>${esc(R.s[ev.k].e + ' ' + R.s[ev.k].n + ': ' + ev.t)}</b> ${ev.d > 0 ? '🚀' : ev.d < 0 ? '📉' : '💥'}</p>`;
        h += Object.keys(R.s).filter(k => kr.c[k]).map(k => {
          const S = R.s[k], C = kr.c[k], H0 = mine[k], dead = H0 && (H0.g !== C.g || !C.p), hs = C.h, ago = hs[Math.max(0, hs.length - 13)], ch = ago ? (C.p - ago) / ago * 100 : 0, up = ch >= 0;
          const can = F.kriptoCan(f, k, C, today), qs = [1, 10, 100].filter(n => n < can), at = `data-kr="${k}" data-p="${C.p}"`;
          let b = '', own = '';
          if (dead) { own = `<p class="fm-dn fm-kro">💥 Propalo: izgubljeno ${num(H0.c)} 🪙 (${num(H0.n)} kom)</p>`; b += `<button class="small ghost" ${at} data-n="-1">Otpiši</button>`; }
          else if (H0) { const v = F.kriptoVal(H0.n, C.p), pl = v - H0.c, half = Math.floor(H0.n / 2);
            own = `<p class="fm-kro">💼 Imaš <b>${num(H0.n)}</b>, vrijedi <b>${num(v)} 🪙</b> · <span class="${pl >= 0 ? 'fm-up' : 'fm-dn'}">${pl >= 0 ? 'zarada +' : 'gubitak '}${num(pl)}</span></p>`;
            b += `${half ? `<button class="small ghost" ${at} data-n="-${half}">Prodaj pola</button>` : ''}<button class="small ghost" ${at} data-n="-${H0.n}">Prodaj sve</button>`; }
          const buy = !C.p ? '' : can ? qs.concat(can).map(n => `<button class="small" ${at} data-n="${n}">Kupi ${num(n)} · ${num(F.kriptoCost(n, C.p))} 🪙</button>`).join('') : `<button class="small" disabled>Kupi 1 · ${num(F.kriptoCost(1, C.p))} 🪙</button>`;
          return `<div class="fm-bz"><div class="fm-bzh"><span class="fm-oe">${S.e}</span><span class="fm-ot"><b>${esc(S.n)} <small class="muted">${esc(S.t)}</small></b><small>${C.p ? `<b>${dec(C.p)} 🪙</b> <span class="${up ? 'fm-up' : 'fm-dn'}">${up ? '▲' : '▼'} ${Math.abs(ch).toFixed(1).replace('.', ',')} % / 1 h</span>` : `<b class="fm-dn">💥 PROPAO</b> · novo izdanje za <b class="fm-cd" data-e="${C.up}">${fmtLeft(Math.max(0, C.up - t))}</b>`} · rizik ${S.r}</small></span></div>
            ${C.p ? krChart(hs, C.p >= hs[0]) : ''}${own}<div class="fm-bzb">${buy}${b}</div></div>`;
        }).join('');
        h += `<p class="muted fm-note">Graf pokazuje zadnja ${Math.round(R.hist * R.step / F.H)} sata. Kad valuta propadne, svi ulozi u nju nestaju, a nakon ${Math.round(R.off / F.H)} h kreće novo izdanje od početne cijene.</p>`;
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>💠 Kripto</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    // 🛡️ klan (v2.48): stanje stiže sa servera (farmaKlan); razgovor se osvježava kad netko piše
    let kl = null;
    const hhmm = t => new Date(t - off).toLocaleTimeString('hr-HR', { hour: '2-digit', minute: '2-digit' });
    function klanSheet() {
      const KL = F.KLAN; let h = '', ttl = '🛡️ Klanovi';
      if (!kl) h = '<p class="muted">Učitavam…</p>';
      else if (!kl.my) {
        const tab = sheet.tab || 'list';
        h += `<div class="fm-cats"><button class="small ${tab === 'list' ? '' : 'ghost'}" data-kt="list">🏆 Klanovi</button><button class="small ${tab === 'new' ? '' : 'ghost'}" data-kt="new">➕ Osnuj klan</button></div>`;
        if (tab === 'list') {
          h += '<p class="muted fm-note">Udružite se! Članovi klana ne mogu napasti jedni druge, imaju svoj razgovor i zajedničku blagajnu. Klanovi su poredani po zbroju ugleda 🏅 svojih članova.</p>';
          h += kl.list && kl.list.length ? kl.list.map((x, i) => `<div class="fm-opt fm-kl"><span class="fm-oe">${x.e}</span><span class="fm-ot"><b>${i + 1}. ${esc(x.n)}</b><small>👥 ${x.nm}/${KL.max} · 🏅 ${num(x.score)}</small></span><button class="small" data-kj="${x.id}" ${x.nm >= KL.max ? 'disabled' : ''}>${x.nm >= KL.max ? 'Pun' : 'Pridruži se'}</button></div>`).join('') : '<p class="muted">Još nema klanova. Osnuj prvi!</p>';
        } else {
          const e0 = sheet.e || KL.e[0];
          h += `<p class="muted fm-note">Osnivanje košta ${num(KL.c)} 🪙. Ti si vođa: možeš izbaciti člana i dijeliti novčiće iz blagajne.</p><input class="fm-nmi fm-kn" maxlength="${KL.nameMax}" placeholder="Ime klana" value="${esc(sheet.n || '')}" style="width:100%;box-sizing:border-box"><div class="fm-kle">${KL.e.map(e => `<button class="small ${e === e0 ? '' : 'ghost'}" data-ke="${e}">${e}</button>`).join('')}</div><button data-a="klanNew" style="width:100%" ${f.c < KL.c ? 'disabled' : ''}>${e0} Osnuj klan · ${num(KL.c)} 🪙</button>`;
        }
      } else {
        const K = kl.my, lead = K.o === K.me, tab = sheet.tab || 'chat';
        ttl = `${K.e} ${esc(K.n)}`;
        h += `<div class="fm-house"><div class="fm-hst"><span>👥 <b>${K.m.length}/${KL.max}</b><small>članova</small></span><span>🏅 <b>${num(K.score)}</b><small>ugled</small></span><span>💰 <b>${num(K.kasa)}</b><small>blagajna</small></span></div></div>`;
        h += `<div class="fm-cats">${[['chat', '💬 Razgovor'], ['m', '👥 Članovi'], ['kasa', '💰 Blagajna']].map(([k, n]) => `<button class="small ${tab === k ? '' : 'ghost'}" data-kt="${k}">${n}</button>`).join('')}</div>`;
        if (tab === 'chat') {
          h += `<div class="fm-kch">${K.ch.length ? K.ch.map(c => `<p class="${c.u === K.me ? 'me' : ''}"><b>${esc(c.n)}</b> <small class="muted">${hhmm(c.t)}</small><br>${esc(c.x)}</p>`).join('') : '<p class="muted">Još nitko nije ništa napisao. Pozdravi klan!</p>'}</div>`;
          h += `<div class="fm-row"><input class="fm-nmi fm-kx" maxlength="${KL.txtMax}" placeholder="Poruka klanu…" style="flex:1;min-width:0"><button class="small" data-a="klanSay">Pošalji</button></div>`;
        } else if (tab === 'm') {
          h += K.m.map(x => `<div class="fm-opt fm-kl"><span class="fm-oe">${x.o ? '👑' : '🧑‍🌾'}</span><span class="fm-ot"><b>${esc(x.name)}</b><small>Razina ${x.lv}${x.tv ? ` · 🏯 ${x.tv}` : ''} · 🏅 ${num(x.u)}</small></span>${lead && !x.o ? `<button class="small ghost" data-kk="${x.id}">Izbaci</button>` : ''}</div>`).join('');
          h += `<div class="fm-row"><button class="ghost" data-a="klanLeave" style="flex:1">🚪 Izađi iz klana</button></div>`;
        } else {
          h += `<p class="muted fm-note">Svatko može uplatiti novčiće u blagajnu, a vođa ih dijeli članovima kojima trebaju (npr. za obranu ili nadogradnju). Svaki član može dobiti najviše ${num(KL.payDay)} 🪙 na dan.</p><div class="fm-row"><input class="fm-nmi fm-kc" type="number" min="1" max="${f.c}" placeholder="Iznos" style="flex:1;min-width:0"><button class="small" data-a="klanGive">💰 Uplati</button></div>`;
          if (lead && K.kasa) h += `<p class="fm-left">👑 Podijeli iz blagajne:</p>` + K.m.map(x => `<div class="fm-row"><span style="flex:1">${esc(x.name)}</span>${[100, 500, 1000, 5000].filter(c => c <= K.kasa && c <= x.pl).map(c => `<button class="small ghost" data-kp="${x.id}" data-c="${c}">${c} 🪙</button>`).join('')}${x.pl ? '' : '<small class="muted">danas je dobio/la najviše</small>'}</div>`).join('');
          h += K.log.length ? `<ul class="fm-log">${K.log.slice(0, 15).map(l => `<li>${esc(l.x)} <small class="muted">${new Date(l.t - off).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></li>`).join('')}</ul>` : '';
        }
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${ttl}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }
    function bitkaSheet() {
      const B = battle; if (!B) return '';
      const R = B.res, lt = lootLine(B.coins, B.items);
      const ttl = R.z === 3 ? '🏆 Potpuna pobjeda!' : R.z ? '⚔️ Pobjeda!' : '😞 Poraz';
      const h = `<div class="fm-bres"><div class="fm-zv">${zvj(R.z)}</div>${R.nk ? `<p class="fm-left">☢️ Nuklearka je pogodila bazu prije bitke: sve je ostalo na ${Math.round(F.NUKE.left * 100)} % snage.</p>` : ''}<p class="fm-left">Srušeno <b>${R.pct} %</b>${R.tv ? ' · 🏯 tvrđava je pala' : ''}</p>
        <p>${lt ? `💰 Oteto: <b>${lt}</b>${Object.keys(B.items || {}).length ? ' (stvari čekaju u darovima 🎁)' : ''}` : 'Ništa nije oteto.'}</p>
        <p class="muted">🪖 Poslano: ${armyTxt(R.sent)}<br>💀 Palo: ${armyTxt(R.lost)}<br>🏠 Vratilo se: ${armyTxt(R.back)}</p>
        ${B.du ? `<p>🏅 Ugled ${B.du > 0 ? '+' : ''}${B.du}</p>` : ''}${B.xp ? `<p class="muted">+${B.xp} ⭐ iskustva</p>` : ''}</div>
        <div class="fm-row"><button data-a="scoutEnd" style="flex:1">🏡 Natrag kući</button><button class="ghost" data-a="vagain" style="flex:1">🔎 Novi napad</button></div>`;
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${ttl} · ${esc(B.name)}</b><button class="fm-ib" data-a="scoutEnd" aria-label="Zatvori">✕</button></div><div class="fm-spl">${h}</div></div>`;
    }

    let shownK = null;
    function render(keepScroll) {
      if (closed) return;
      renderTop(); renderTabs();
      const onWorld = !!f && (tab === 'imanje' || !!visit);
      $('.fm-world').classList.toggle('hid', !onWorld);
      body.classList.toggle('hid', onWorld);
      if (onWorld) {
        world.set(wFarm(), nowS, visit ? { left: visit.left, scout: !!visit.scout } : null);
        renderWorldBar();
      } else if (f) {
        const sc = body.scrollTop, se = body.querySelector('.fm-iseek'), seF = se && se === document.activeElement ? [se.selectionStart, se.selectionEnd] : null;
        body.innerHTML = tab === 'spremiste' ? spremisteHtml() : tab === 'narudzbe' ? narudzbeHtml() : susjediHtml();
        if (seF) { const e2 = body.querySelector('.fm-iseek'); if (e2) { e2.focus({ preventScroll: true }); try { e2.setSelectionRange(seF[0], seF[1]); } catch (_) {} } }
        if (keepScroll) body.scrollTop = sc;
      }
      const sh = $('.fm-sheet');
      if (sheet && sh.classList.contains('hid')) sheetAt = Date.now();
      // isti prozor je već otvoren: novi sadržaj bez ponovnog ulijetanja odozdo
      const still = !!sheet && !sh.classList.contains('hid') && shownK === sheet.k;
      // polja za pisanje (tražilica sjemena, poruka klanu…) ne gube tekst ni fokus kad stigne novo stanje imanja
      const KEEP = ['fm-seek', 'fm-kx', 'fm-kn', 'fm-kc'], ae = document.activeElement, kept = {};
      if (still) for (const c of KEEP) { const e = sh.querySelector('.' + c); if (e) kept[c] = { v: e.value, sel: e === ae ? [e.selectionStart, e.selectionEnd] : null }; }
      const spl0 = sh.querySelector('.fm-spl'), spY = still && spl0 ? spl0.scrollTop : 0;
      sh.innerHTML = f ? sheetHtml() : '';
      if (still) {
        for (const c in kept) { const e = sh.querySelector('.' + c); if (!e) continue; e.value = kept[c].v; if (kept[c].sel) { e.focus(); try { e.setSelectionRange(kept[c].sel[0], kept[c].sel[1]); } catch (_) {} } }
        const sp2 = sh.querySelector('.fm-spl'); if (sp2 && spY) sp2.scrollTop = spY;
      }
      { const ch = sh.querySelector('.fm-kch'); if (ch) ch.scrollTop = ch.scrollHeight; }
      if (still) { const sp = sh.querySelector('.fm-sp'); if (sp) sp.classList.add('fm-keep'); }
      shownK = sheet ? sheet.k : null;
      sh.classList.toggle('hid', !sheet || !sh.innerHTML);
    }

    // ---------- klikovi ----------
    wrap.addEventListener('click', e => {
      const b = e.target.closest('button, .fm-sbg');
      if (!b || !wrap.contains(b) || b.disabled) return;
      const d = b.dataset;
      if (d.a === 'exit') return close();
      if (d.a === 'zin') return world.zoomBy(1.25);
      if (d.a === 'zout') return world.zoomBy(0.8);
      if (d.a === 'zc') return world.center();
      if (d.a === 'mus') { const v = G.cycle(); const b = wrap.querySelector('.fm-mus'); if (b) { b.textContent = G.icon(v); b.title = G.label(v); b.setAttribute('aria-label', G.label(v)); } return opts.toast(G.label(v)); }
      if (d.a === 'chat') { sheet = sheet && sheet.k === 'chat' ? null : { k: 'chat' }; return render(true); }
      if (d.a === 'lobby') { sheet = null; render(true); opts.chat(); return; }
      if (d.dm) { if (sheet && sheet.k === 'chat') { sheet = null; render(true); } opts.dm(+d.dm); return; }
      if (d.a === 'home') { visit = null; tab = 'susjedi'; world.set(f, nowS, { recenter: true }); opts.send({ type: 'farmaFriends' }); return render(); }
      if (d.tab) { if (battle && battle.live) battleOver(); if (battle) { clearInterval(battle.iv); battle = null; } if (visit) { visit = null; world.set(f, nowS, { recenter: true }); } tab = d.tab; sheet = null; if (place) endPlace(); if (tab === 'susjedi') { opts.send({ type: 'farmaFriends' }); opts.send({ type: 'farmaTop' }); } body.scrollTop = 0; return render(); }
      if (!f) return;
      // na mobitelu dodir koji otvori izbornik pošalje i 'click' na pozadinu koja se upravo pojavila: to ne zatvara
      if (d.a === 'closeSheet') { if (b.classList.contains('fm-sbg') && Date.now() - sheetAt < 450) return; sheet = null; return render(true); }
      // ⚔️ izviđanje, bitka i rezultat
      if (d.a === 'klan') { sheet = { k: 'klan' }; opts.send({ type: 'farmaKlan', k: 'my' }); return render(true); }
      if (sheet && sheet.k === 'klan') {
        const val = c => { const e = wrap.querySelector(c); return e ? e.value : ''; }, K = (k, x) => { busy = Date.now(); opts.send(Object.assign({ type: 'farmaKlan', k }, x || {})); };
        if (d.kt) { sheet.n = val('.fm-kn') || sheet.n; sheet.tab = d.kt; return render(true); }
        if (d.ke) { sheet.n = val('.fm-kn'); sheet.e = d.ke; return render(true); }
        if (d.kj) { b.disabled = true; return K('join', { id: +d.kj }); }
        if (d.a === 'klanNew') { b.disabled = true; return K('create', { n: val('.fm-kn'), e: sheet.e || F.KLAN.e[0] }); }
        if (d.a === 'klanSay') { const x = val('.fm-kx').trim(); if (!x) return; const e = wrap.querySelector('.fm-kx'); if (e) e.value = ''; return K('chat', { x }); }
        if (d.a === 'klanGive') { const c = Math.floor(+val('.fm-kc')); if (!(c > 0)) return opts.toast('Upiši iznos.'); return K('give', { c }); }
        if (d.kp) return K('pay', { id: +d.kp, c: +d.c });
        if (d.kk) { const x = kl && kl.my && kl.my.m.find(q => q.id === +d.kk); if (x && !window.confirm(`Izbaciti ${x.name} iz klana?`)) return; return K('kick', { id: +d.kk }); }
        if (d.a === 'klanLeave') { if (!window.confirm('Sigurno želiš izaći iz klana?')) return; return K('leave'); }
      }
      if (d.a === 'burza') { sheet = { k: 'burza' }; bzAsk = Date.now(); opts.send({ type: 'farmaBurza' }); return render(true); }
      if (d.a === 'kripto') { sheet = { k: 'kripto' }; askKr(); return render(true); }
      if (d.kr && sheet && sheet.k === 'kripto') { b.disabled = true; busy = Date.now(); opts.send({ type: 'farmaKriptoTrade', k: d.kr, n: +d.n, p: +d.p }); return; }
      if (d.bz && sheet && sheet.k === 'burza') { b.disabled = true; busy = Date.now(); opts.send({ type: 'farmaBurzaTrade', k: d.bz, n: +d.n }); return; }
      if (d.a === 'nukeBuy') { b.disabled = true; return send({ type: 'nuklearka' }); }
      if (d.a === 'attack' && visit && visit.scout && !battle) { b.disabled = true; busy = Date.now(); opts.send(d.nk ? { type: 'farmaAttack', nuke: 1 } : { type: 'farmaAttack' }); return; }
      if (d.a === 'vnext' && visit && visit.scout) { b.disabled = true; opts.send({ type: 'farmaVb', k: 'trazi' }); return; }
      if (d.a === 'bsel' && battle && battle.live) { battle.sel = d.k; world.battleSel(d.k); renderWorldBar(); return; }
      if (d.a === 'bend' && battle && battle.live) { const B = world.battleNow(); if (B) B.over = true; return; }
      if (d.a === 'bres' && battle) { sheet = { k: 'bitka' }; return render(true); }
      if (d.a === 'scoutEnd') { if (battle && battle.live) battleOver(); if (battle) clearInterval(battle.iv); const was = !!battle; visit = null; battle = null; sheet = was ? { k: 'vojska', tab: 'rp' } : null; world.set(f, nowS, { recenter: true }); if (f.vb) world.lookAt(f.vb.p[0] + 1, f.vb.p[1] + 1); return render(); }
      if (d.a === 'vagain') { if (battle) clearInterval(battle.iv); visit = null; battle = null; world.set(f, nowS, { recenter: true }); sheet = { k: 'vojska', tab: 'napad' }; return render(); }
      if (d.a === 'vfriend' && visit && !visit.scout) { opts.send({ type: 'farmaVb', k: 'susjed', id: visit.id }); return; }
      if (visit) {
        if (d.a === 'waterAll') { opts.send({ type: 'farmaWater', id: visit.id, i: F.waterable(visit.f, nowS()) }); return; }
        if (d.a === 'varena') { const [x, y] = F.ARENA_AT; world.lookAt(x + 1, y + 1); opts.send({ type: 'farmaArena', id: visit.id }); return; }
        if (d.a === 'raidSheet') { sheet = { k: 'raid' }; return render(true); }
        if (d.raid) { sheet = null; render(true); opts.send({ type: 'farmaRaid', id: visit.id, k: d.raid }); return; }
        return;
      }
      if (d.cat) { sheet.cat = d.cat; return render(true); }
      if (d.shop) {
        const [w, k] = d.shop.split(':');
        const meta = w === 'gc' ? ['🛣️', 'Cesta', F.GR.road] : w === 'gb' ? [F.GRAD[k].e, F.GRAD[k].n, F.GRAD[k].c] : w === 'x' ? [F.BRG[k].e, F.BRG[k].n, F.BRG[k].c] : w === 'n' ? [F.SAFARI[k].e, F.SAFARI[k].n, F.SAFARI[k].c] : w === 'k' ? [F.VOJARNE[k].e, F.VOJARNE[k].n, F.VOJARNE[k].c] : w === 'v' ? ['🏯', 'Tvrđava', F.TVR[1].c] : w === 'o' ? [F.DEF[k].e, F.DEF[k].n, F.DEF[k].c] : w === 's' ? ['📦', 'Skladište', F.SKL[1].c] : w === 'p' ? ['🟫', 'Novo polje', (f.fp || 0) > 0 ? 0 : F.plotCost(f.plots.length)] : w === 't' ? [F.TREES[k].e, F.TREES[k].n, F.TREES[k].c] : w === 'a' ? [F.ANIMALS[k].e, F.ANIMALS[k].n, F.ANIMALS[k].c] : w === 'b' ? [F.BUILDINGS[k].e, F.BUILDINGS[k].n, F.BUILDINGS[k].c] : [F.DECOS[k].e, F.DECOS[k].n, F.DECOS[k].c];
        const sz = w === 'n' || w === 'x' ? 3 : w === 'gb' || w === 'b' || w === 's' || w === 'v' || w === 'k' ? 2 : 1;
        if ((w === 'v' || w === 'o' || w === 'k') && f.i2) world.lookAt(F.ISLE.x + f.i2 / 2, F.ISLE.y + f.i2 / 2);
        if (w === 'n' || w === 'x') world.lookAt(F.BRIJUN.x + f.i3 / 2, F.BRIJUN.y + f.i3 / 2);
        if (w === 'gc' || w === 'gb') world.lookAt(F.NOVI.x + f.i4 / 2, F.NOVI.y + f.i4 / 2);
        return startPlace({ w, k, sw: sz, sh: sz, emoji: meta[0], label: meta[1], cost: meta[2], keep: w === 'p' || w === 'd' || w === 'o' || w === 'gc' });
      }
      if (d.a === 'throw') return throwNet();
      if (d.a === 'fishSheet') { sheet = { k: 'fish' }; return render(true); }
      if (d.a === 'rename') { if (visit) return; sheet = sheet && sheet.k === 'name' ? null : { k: 'name' }; render(true); const i = wrap.querySelector('.fm-nmi'); if (i) { i.focus(); i.select(); } return; }
      if (d.a === 'nmSave' || d.a === 'nmReset') { const i = wrap.querySelector('.fm-nmi'), n = d.a === 'nmReset' ? '' : F.farmName(i ? i.value : ''); sheet = null; render(true); if (n !== (f.nm || '')) send({ type: 'name', n }); return; }
      if (d.a === 'weather') { sheet = sheet && sheet.k === 'weather' ? null : { k: 'weather' }; return render(true); }
      if (d.a === 'cast') { fg = null; return send({ type: 'cast' }); }
      if (d.a === 'fhold') return;
      if (d.a === 'repair') { send({ type: 'repair', b: d.b }); return; }
      if (d.a === 'house') { send({ type: 'house' }); return; }
      if (d.up) { send({ type: 'up', k: d.up }); return; }
      if (d.a === 'hire') return send({ type: 'majstor' });
      if (d.a === 'majstor') { sheet = { k: 'majstor' }; if (place) endPlace(); return render(true); }
      if (d.a === 'selo') { sheet = { k: 'selo' }; if (place) endPlace(); return render(true); }
      if (d.a === 'vojska') { sheet = { k: 'vojska', tab: (sheet && sheet.k === 'vojska' && sheet.tab) || 'vojska' }; if (place) endPlace(); return render(true); }
      if (d.vt && sheet && sheet.k === 'vojska') { sheet.tab = d.vt; return render(true); }
      if (d.a === 'vshop') { sheet = { k: 'shop', cat: 'vojska' }; return render(true); }
      if (d.train) return send({ type: 'vojnik', k: d.train, n: +d.n || 1 });
      if (d.trainx) return send({ type: 'vojnikX', k: d.trainx });
      if (d.vo && f.vb && f.vb.b && f.vb.b[d.vo]) { const p = f.vb.b[d.vo].p; sheet = { k: 'vojarna', t: d.vo, o: { w: 'k', i: d.vo, x: p[0], y: p[1], sw: 2, sh: 2 } }; return render(true); }
      if (d.oup != null) return send(d.row ? { type: 'obranaUp', i: +d.oup, row: d.row } : { type: 'obranaUp', i: +d.oup });
      if (d.a === 'vtrazi') { b.disabled = true; opts.send({ type: 'farmaVb', k: 'trazi' }); return; }
      if (d.a === 'vgusari') { b.disabled = true; opts.send({ type: 'farmaVb', k: 'gusari' }); return; }
      if (d.osveta) { b.disabled = true; opts.send({ type: 'farmaVb', k: 'osveta', id: +d.osveta }); return; }
      if (d.a === 'porez') return send({ type: 'porez' });
      if (d.tax) return send({ type: 'tax', k: d.tax });
      if (d.law != null) return send({ type: 'law', k: d.law || null });
      if (d.opskrba) return send({ type: 'opskrba', it: d.opskrba, n: +d.n || 1 });
      if (d.a === 'move' && d.mv === 'v' && f.vb) { return startPlace({ move: { w: 'v', i: 0 }, sw: 2, sh: 2, emoji: '🏯', label: 'Tvrđava' }); }
      if (d.a === 'move' && sheet && sheet.o) { const o = sheet.o, [e2, n] = objLabel(o); return startPlace({ move: { w: o.w, i: o.i }, sw: o.sw, sh: o.sh, emoji: e2, label: n }); }
      if (d.a === 'placeEnd') return endPlace();
      if (d.a === 'tipOk') { tipSeen = true; try { localStorage.setItem('brk_fmTip', '1'); } catch { } return render(true); }
      if (d.a === 'shop') { sheet = { k: 'shop', cat: sheet && sheet.cat }; if (place) endPlace(); return render(true); }
      if (d.a === 'edit') { edit = !edit; if (place) { place = null; world.setMode(null); } return render(true); }
      if (d.a === 'expand') { send({ type: 'expand' }); sheet = null; return render(true); }
      if (d.a === 'isle') { send({ type: 'isle' }); sheet = null; return render(true); }
      if (d.a === 'brijun') { send({ type: 'brijun' }); sheet = null; if (!f.i3) world.lookAt(F.BRIJUN.x + 5, F.BRIJUN.y + 5); return render(true); }
      if (d.a === 'goBrijun') { const n = f.i3 || F.BRIJUN.start; world.lookAt(F.BRIJUN.x + n / 2, F.BRIJUN.y + n / 2); sheet = null; return render(true); }
      if (d.a === 'arena' || d.a === 'luka') { const [x, y] = d.a === 'arena' ? F.ARENA_AT : F.PORT_AT; world.lookAt(x + 1, y + 1); sheet = { k: d.a }; if (place) endPlace(); return render(true); }
      if (d.arc) return send({ type: 'arena', c: +d.arc });
      if (d.ari) return send({ type: 'arena', it: d.ari, n: +d.n });
      if (d.ev) return send({ type: 'priredba', k: d.ev });
      if (d.a === 'evEnd') return send({ type: 'priredbaKraj' });
      if (d.a === 'istovar') return send({ type: 'istovar' });
      if (d.a === 'novigrad') { send({ type: 'novigrad' }); sheet = null; if (!f.i4) world.lookAt(F.NOVI.x + 5, F.NOVI.y + 5); return render(true); }
      if (d.a === 'goNovi') { const n = f.i4 || F.NOVI.start; world.lookAt(F.NOVI.x + n / 2, F.NOVI.y + n / 2); sheet = null; return render(true); }
      if (d.a === 'grad') { if (place) endPlace(); const id = Object.keys(f.gr.b).find(q => f.gr.b[q].k === 'vijecnica'), p = f.gr.b[id].p; world.lookAt(p[0] + 1, p[1] + 1); sheet = { k: 'grad', id, o: { w: 'g', i: id, k: 'vijecnica', x: p[0], y: p[1], sw: 2, sh: 2 } }; opts.send({ type: 'farmaOpen' }); return render(true); }
      if (d.a === 'gradShop') { sheet = { k: 'shop', cat: 'grad' }; return render(true); }
      if (d.a === 'grUzmi') return send({ type: 'grUzmi' });
      if (d.grb && f.gr.b[d.grb]) { const q = f.gr.b[d.grb]; world.lookAt(q.p[0] + 1, q.p[1] + 1); sheet = { k: 'grb', id: d.grb, o: { w: 'g', i: d.grb, k: q.k, x: q.p[0], y: q.p[1], sw: 2, sh: 2 } }; return render(true); }
      if (d.grup) return send({ type: 'grUp', id: d.grup });
      if (d.grpuni) return send({ type: 'grPuni', id: sheet.id, it: d.grpuni, n: +d.n });
      if (d.a === 'grRusi') { if (!sheet.sure) { sheet.sure = 1; return render(true); } send({ type: 'remove', what: 'g', i: sheet.id }); sheet = null; return render(true); }
      if (d.a === 'turisti') { if (place) endPlace(); sheet = { k: 'turisti' }; return render(true); }
      if (d.tu) return send({ type: d.tu, id: +d.id });
      if (d.a === 'otok') { if (place) endPlace(); sheet = { k: 'otok' }; return render(true); }
      if (d.brg && f[d.brg]) { const B = F.BRG[d.brg], p = f[d.brg].p; world.lookAt(p[0] + 1.5, p[1] + 1.5); sheet = { k: d.brg, o: { w: B.w, i: 0, x: p[0], y: p[1], sw: 3, sh: 3 } }; return render(true); }
      if (d.smj) return send({ type: 'smjena', k: d.smj });
      if (d.kop != null) return send({ type: 'kopaj', i: +d.kop });
      if (['kamUzmi', 'kamUp', 'muzUp', 'nalaziste', 'lopatice', 'artProdaj', 'muzBlagajna'].includes(d.a)) return send({ type: d.a });
      if (d.a === 'safari') { if (place) endPlace(); const ks = Object.keys(f.sf ? f.sf.z : {}); if (ks.length) { const p = f.sf.z[ks[0]].p; world.lookAt(p[0] + 1.5, p[1] + 1.5); } sheet = { k: 'safari' }; return render(true); }
      if (d.saf && f.sf && f.sf.z[d.saf]) { const p = f.sf.z[d.saf].p; world.lookAt(p[0] + 1.5, p[1] + 1.5); sheet = { k: 'safari', z: d.saf, o: { w: 'n', i: d.saf, x: p[0], y: p[1], sw: 3, sh: 3 } }; return render(true); }
      if (d.sfh != null) return send(d.sfh ? { type: 'safHrani', k: d.sfh } : { type: 'safHrani' });
      if (d.sfb) return send({ type: 'safKupi', k: d.sfb });
      if (d.sfp) return send({ type: 'safPar', k: d.sfp });
      if (d.sfm) return send({ type: 'safMlado', k: d.sfm, keep: d.keep ? 1 : 0 });
      if (d.a === 'safBlag') return send({ type: 'safBlagajna' });
      if (d.a === 'safShop') { sheet = { k: 'shop', cat: 'safari' }; return render(true); }
      if (d.a === 'kupiBrod') return send({ type: 'kupiBrod' });
      if (d.luka) { sheet = { k: 'luka', to: d.luka, cg: {} }; return render(); }
      if (d.a === 'lukaBack') { sheet = { k: 'luka' }; return render(); }
      if (d.a === 'isplovi' && sheet && sheet.to) { send({ type: 'brod', to: sheet.to, cargo: sheet.cg }); sheet = { k: 'luka' }; return render(); }
      if (d.a === 'goIsle') { const n = f.i2 || 0; world.lookAt(F.ISLE.x + n / 2, F.ISLE.y + n / 2); sheet = null; return render(true); }
      if (d.sq && sheet && sheet.k === 'seed') {
        const q = sheet.q || (sheet.q = {}), empty = f.plots.filter(p => !p.c && !p.r).length, other = Object.keys(q).reduce((a, k) => a + (k === d.sq ? 0 : q[k]), 0);
        q[d.sq] = Math.max(0, Math.min(empty - other, (q[d.sq] || 0) + +d.d)); if (!q[d.sq]) delete q[d.sq];
        const sp = wrap.querySelector('.fm-spl'), y = sp ? sp.scrollTop : 0; render(true); const s2 = wrap.querySelector('.fm-spl'); if (s2) s2.scrollTop = y; return;
      }
      if (d.a === 'plantSel' && sheet && sheet.k === 'seed') {
        const q = sheet.q || {}, free = f.plots.map((p, i) => !p.c && !p.r ? i : -1).filter(i => i >= 0);
        for (const k of Object.keys(q)) { const part = free.splice(0, q[k]); if (part.length) send({ type: 'plant', i: part, c: k }); }
        sheet = null; return render(true);
      }
      if (d.pick) { seed = d.pick; try { localStorage.setItem(LS_SEED, seed); } catch { } sheet = null; return render(true); }
      if (d.a === 'remove' && sheet && sheet.o) { const o = sheet.o; send({ type: 'remove', what: o.w, i: o.i }); sheet = null; return; }
      if (d.a === 'clear') { send({ type: 'clear', i: sheet.i }); sheet = null; return; }
      if (d.a === 'fert' && sheet && sheet.k === 'grow') { send({ type: 'fert', i: [sheet.i] }); sheet = null; return render(true); }
      if (d.a === 'fertAll') { const t = nowS(); send({ type: 'fert', i: f.plots.map((q, i) => q.c && !q.g && F.plotState(q, t) === 'grow' ? i : -1).filter(i => i >= 0) }); sheet = null; return render(true); }
      if (d.a === 'seeds') { sheet = { k: 'seed' }; return render(true); }
      if (d.a === 'plantAll') return send({ type: 'plant', i: f.plots.map((p, i) => p.c ? -1 : i).filter(i => i >= 0), c: seedOf() });
      if (d.a === 'takeAll') {
        const t = nowS(), c = counts(t);
        if (c.ready) send({ type: 'harvest', i: f.plots.map((p, i) => i) });
        if (c.trees) send({ type: 'pick', i: 'all' });
        if (c.pens) send({ type: 'collect', i: 'all' });
        if (c.bld) send({ type: 'takeOut', b: 'all' });
        if (c.br) send({ type: 'istovar' });
        return;
      }
      if (d.a === 'feedAll') return send({ type: 'feed', i: 'all' });
      if (['upCap', 'openBox', 'orderSlot'].includes(d.a)) return send({ type: d.a });
      if (d.make) return send({ type: 'make', r: d.make });
      // dvostruki dodir potvrđuje otkazivanje prerade (da se ne otkaže slučajno)
      const confirm2 = key => { const ok = arm && arm.k === key && Date.now() - arm.t < 4000; arm = ok ? null : { k: key, t: Date.now() }; if (!ok) opts.toast('Dodirni još jednom za otkazivanje. Sirovine se vraćaju.'); return ok; };
      if (d.unmake) { const J = f.bld[d.unmake] && f.bld[d.unmake].q[+d.j]; if (J && confirm2(d.unmake + ':' + d.j)) return send({ type: 'unmake', b: d.unmake, j: +d.j }); return; }
      if (d.take) return send({ type: 'takeOut', b: d.take });
      if (d.ssa) { const r = b.closest('.fm-it'), sl = r && r.querySelector('[data-ss]'); if (sl) { sl.value = sl.max; sl.dispatchEvent(new Event('input', { bubbles: true })); } return; }
      if (d.sell) { const n = Math.min(+d.n, f.inv[d.sell] || 0); if (n >= (f.inv[d.sell] || 0)) delete sellQ[d.sell]; return n > 0 && send({ type: 'sell', it: d.sell, n }); }
      if (d.deliver) return send({ type: 'deliver', id: +d.deliver });
      if (d.skip) return send({ type: 'skip', id: +d.skip });
      if (d.spdeliver) return send({ type: 'spDeliver', id: +d.spdeliver });
      if (d.spskip) return send({ type: 'spSkip', id: +d.spskip });
      if (d.visit) { opts.send({ type: 'farmaVisit', id: +d.visit }); return; }
      if (d.gift) { b.disabled = true; opts.send({ type: 'farmaGift', id: +d.gift }); return; }
      if (d.trade) { const x = opts.friends().find(q => q.id === +d.trade); sheet = { k: 'trade', id: +d.trade, name: x ? x.name : '', tab: 'give', give: {}, want: {}, gc: 0, wc: 0 }; return render(true); }
      if (d.ttab && sheet && sheet.k === 'trade') { sheet.tab = d.ttab; return render(true); }
      if (d.tadd && sheet && sheet.k === 'trade') { const bag = sheet.tab === 'give' ? sheet.give : sheet.want, it = d.tadd; bag[it] = Math.max(0, (bag[it] || 0) + +d.d); if (!bag[it]) delete bag[it]; if (Object.keys(bag).length > F.TRADE.kinds) { delete bag[it]; opts.toast(`Najviše ${F.TRADE.kinds} vrste stvari.`); } const sp = wrap.querySelector('.fm-spl'), y = sp ? sp.scrollTop : 0; render(true); const s2 = wrap.querySelector('.fm-spl'); if (s2) s2.scrollTop = y; return; }
      if (d.a === 'tradeSend' && sheet && sheet.k === 'trade') { const T = sheet; sheet = null; render(true); opts.send({ type: 'farmaTrade', id: T.id, give: T.give, gc: T.gc, want: T.want, wc: T.wc }); busy = Date.now(); return; }
      if (d.tyes || d.tno) { busy = Date.now(); opts.send({ type: 'farmaTradeAns', tid: d.tyes || d.tno, from: +d.from, yes: !!d.tyes }); return; }
      if (d.tcancel) { busy = Date.now(); opts.send({ type: 'farmaTradeCancel', tid: d.tcancel }); return; }
    });

    wrap.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.classList) return;
      const b = e.target.classList.contains('fm-kx') ? wrap.querySelector('[data-a=klanSay]') : e.target.classList.contains('fm-kn') ? wrap.querySelector('[data-a=klanNew]') : e.target.classList.contains('fm-kc') ? wrap.querySelector('[data-a=klanGive]') : null;
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    });
    wrap.addEventListener('input', e => {
      const el = e.target;
      if (el.classList && el.classList.contains('fm-iseek')) {
        invQ = el.value.slice(0, 40); const qs = seekNorm(invQ); let any = false;
        body.querySelectorAll('.fm-it[data-nm]').forEach(r => { const ok = !qs || r.dataset.nm.includes(qs); r.hidden = !ok; any = any || ok; });
        const no = body.querySelector('.fm-iseek0'); if (no) no.hidden = any;
        return;
      }
      if (el.classList && el.classList.contains('fm-seek') && sheet && sheet.k === 'seed') {
        sheet.s = el.value.slice(0, 40); const qs = seekNorm(sheet.s); let any = false;
        wrap.querySelectorAll('.fm-seedr').forEach(r => { const ok = !qs || r.dataset.nm.includes(qs); r.hidden = !ok; any = any || ok; });
        const no = wrap.querySelector('.fm-seek0'); if (no) no.hidden = any;
        return;
      }
      // v2.36.2 (Ivan): klizač umjesto − / + u izborniku sjemena; svi klizači dijele prazna polja
      if (el.dataset && el.dataset.sr && sheet && sheet.k === 'seed' && f) {
        const q = sheet.q || (sheet.q = {}), k = el.dataset.sr, empty = f.plots.filter(p => !p.c && !p.r).length, other = Object.keys(q).reduce((a, x) => a + (x === k ? 0 : q[x]), 0);
        const v = Math.max(0, Math.min(empty - other, Math.floor(+el.value) || 0)); if (+el.value !== v) el.value = v;
        if (v) q[k] = v; else delete q[k];
        const box = el.closest('.fm-qty'); if (box) { box.classList.toggle('on', !!v); const b = box.querySelector('b'); if (b) b.textContent = v; }
        const tot = Object.values(q).reduce((a, b) => a + b, 0), cost = Object.keys(q).reduce((a, x) => a + q[x] * F.CROPS[x].c, 0);
        const qt = wrap.querySelector('.fm-qt'); if (qt) qt.textContent = tot;
        const pb = wrap.querySelector('.fm-plsel'); if (pb) { pb.textContent = `🌱 Posadi odabrano (${tot}) · ${num(cost)} 🪙`; pb.disabled = !(tot && f.c >= cost); }
        return;
      }
      if (el.dataset && el.dataset.cs && sheet && sheet.k === 'luka' && f) { // utovar broda: svi klizači dijele mjesta na brodu
        const q = sheet.cg || (sheet.cg = {}), it = el.dataset.cs, v = Math.max(0, Math.min(f.inv[it] || 0, F.brodHold(f) - (cargoN(q) - (q[it] || 0)), Math.floor(+el.value) || 0)); if (+el.value !== v) el.value = v;
        if (v) q[it] = v; else delete q[it];
        const bx = el.closest('.fm-qty'); bx.classList.toggle('on', !!v); bx.querySelector('b').textContent = v;
        wrap.querySelector('.fm-deal').innerHTML = dealTxt(sheet.to, q); wrap.querySelector('[data-a="isplovi"]').disabled = !dealOk(sheet.to, q);
        $('.fm-sheet').__h = null;
        return;
      }
      if (el.dataset && el.dataset.ss && f) {
        const it = el.dataset.ss, n = Math.max(1, Math.min(f.inv[it] || 0, Math.floor(+el.value) || 1)); sellQ[it] = n;
        const b = el.closest('.fm-it') && el.closest('.fm-it').querySelector('[data-sell]'); if (b) { b.dataset.n = n; b.textContent = sellLbl(it, n, nowS()); }
        return;
      }
      if (!el.dataset || !el.dataset.tcoin || !sheet || sheet.k !== 'trade') return;
      const v = Math.max(0, Math.min(F.TRADE.coins, Math.floor(+el.value) || 0));
      if (el.dataset.tcoin === 'give') sheet.gc = v; else sheet.wc = v;
      const sm = wrap.querySelector('.fm-tfoot .fm-left'); if (sm) sm.innerHTML = `Daješ: <b>${esc(F.tradeTxt(sheet.give, sheet.gc))}</b><br>Tražiš: <b>${esc(F.tradeTxt(sheet.want, sheet.wc))}</b>`;
    });
    // ---------- odbrojavanje: osvježi brojke, a kad nešto sazrije, nacrtaj ponovno ----------
    const timer = setInterval(() => {
      if (closed || !f || document.hidden) return;
      const t = nowS();
      // burza uživo: nove cijene čim prođe korak (ili barem svake minute)
      if (sheet && sheet.k === 'burza' && Date.now() - bzAsk > 5000 && (!bz || t >= bz.next + 1500 || Date.now() - bzAsk > 60000)) { bzAsk = Date.now(); opts.send({ type: 'farmaBurza' }); }
      if (sheet && sheet.k === 'kripto' && Date.now() - krAsk > 5000 && (!kr || t >= kr.next + 1500 || Date.now() - krAsk > 60000)) askKr();
      let cross = false;
      wrap.querySelectorAll('[data-e]').forEach(el => {
        const e = +el.dataset.e, s = +el.dataset.s;
        if (t >= e) { cross = true; return; }
        const tm = el.matches('.fm-tm, .fm-cd') ? el : el.querySelector('.fm-tm, .fm-cd'); if (tm) tm.textContent = (el.closest('.fm-ord') ? 'za ' : '') + fmtLeft(e - t);
        const pb = el.querySelector('.fm-pb i'); if (pb && s) pb.style.width = Math.round(100 * (t - s) / (e - s)) + '%';
        const cr = el.querySelector('.fm-crop'); if (cr && s && el.matches('.fm-plot')) { const pr = (t - s) / (e - s); cr.style.setProperty('--g', (0.35 + 0.65 * pr).toFixed(2)); }
      });
      if (cross) render(true);
      // narudžbe (i sve ostalo što ovisi o vremenu) zna samo server: kad nova narudžba treba stići, pitaj ga
      const wildDue = f.lv >= F.HUNT.lv && (f.wild ? t >= f.wild.u : !f.wn || t >= f.wn);
      if (f.ar && f.ar.e && f.ar.e <= t && Date.now() - syncAt > 4000) { syncAt = Date.now(); opts.send({ type: 'farmaOpen' }); }
      if (F.upsOf(f).some(u => u.e <= t) && Date.now() - syncAt > 4000) { syncAt = Date.now(); opts.send({ type: 'farmaOpen' }); }
      if (F.upsOf(f).length && tab === 'imanje' && !visit) { const c = wrap.querySelector('.fm-mj'); if (c) c.textContent = '👷 ' + fmtLeft(Math.min(...F.upsOf(f).map(u => u.e)) - t); }
      if ((wildDue || (f.gr && (Object.values(f.gr.b).some(b => b.e && b.e <= t) || (sheet && (sheet.k === 'grad' || sheet.k === 'grb') && Date.now() - syncAt > 30000))) || (f.i3 && (!f.tu || (f.tu.g.length < F.tuMax(f) && f.tu.t <= t))) || (f.vb && ((f.vb.q || []).some(j => j.e <= t) || Object.values(f.vb.b || {}).some(B => (B.q || []).some(e => e <= t)))) || f.ord.some(o => !o.need && o.wait <= t) || (f.sp || []).some(o => o.wait != null && o.wait <= t)) && Date.now() - syncAt > 4000) { syncAt = Date.now(); opts.send({ type: 'farmaOpen' }); }
      if (tab === 'imanje' && !visit && f && !place) { const k = JSON.stringify(counts(t)) + F.weatherAt(t).k + (f.lv >= F.FISHING.lv ? F.baitOf(f, t).n : ''); if (k !== lastCnt) { lastCnt = k; renderWorldBar(); renderTabs(); } }
    }, 1000);

    function msg(m) {
      if (closed) return;
      if (m.type === 'farma') {
        const first = !f, pw = f && f.wild, phx = f && f.hx, plv = f && f.lv;
        f = m.f; off = m.now - Date.now(); if (m.day) today = m.day;
        // nova divlja životinja na imanju
        if (!first && f.wild && (!pw || pw.t !== f.wild.t)) { const W = F.WILD[f.wild.k]; opts.toast(`${W.e} Na imanju se pojavio/la: ${W.n}! Brzo, dodirni je.`); if (opts.sound) { opts.beep(1200, 0.05); setTimeout(() => opts.beep(1500, 0.05), 90); } }
        if (!first && f.hx && (!phx || phx.t !== f.hx.t)) opts.toast(f.hx.m ? `❄️ Mećava je smrznula ${f.hx.n} ${f.hx.n === 1 ? 'polje' : 'polja'}. Očisti ih i posadi ponovno.` : f.hx.g ? '🥅 Pala je tuča, ali mreža je obranila usjeve!' : f.hx.n ? `🧊 Pala je tuča i uništila ${f.hx.n} ${f.hx.n === 1 ? 'polje' : 'polja'}. Očisti ih i posadi ponovno.` : '🧊 Pala je tuča, ali nije ništa raslo.');
        const pu = prevUpd; prevUpd = Math.max(0, ...(f.upd || []).map(x => x.t)); // najveći t, ne zadnji (stari zapisi nisu poredani)
        if (!first) for (const u of (f.upd || []).filter(x => x.t > pu)) { opts.toast(u.k === 'r' ? `🏛️ Arena: gotova je faza ${u.l} (${F.ARENA[u.l].n})! Bonus: ${F.ARENA[u.l].b}.` : `👷 Gotovo: ${F.upName(u.k)} je sad na razini ${u.l}!`); fx('⬆️ ' + F.upName(u.k) + ' ' + u.l); }
        if (sheet && sheet.k === 'catch' && (!f.wild || f.wild.t !== sheet.t)) sheet = null;
        if (m.got && Object.keys(m.got).length) { const xy = lastXY && Date.now() - busy < 3000 ? lastXY : null; fx(gotTxt(m.got), xy && xy[0], xy && xy[1]); if (opts.sound) opts.beep(880, 0.06); }
        if (m.err && Date.now() - busy < 5000) opts.toast(m.err);
        if (m.msg) opts.toast(m.msg);
        if (m.note) opts.toast(m.note);
        if (!first && plv && f.lv > plv) {
          fx('⭐ Razina ' + f.lv + '!'); if (opts.sound) { opts.beep(660, 0.1); setTimeout(() => opts.beep(990, 0.15), 120); }
          // prozor s nagradom i popisom otključanog; ne prekida hvatanje, pecanje ni razmjenu
          if (!sheet || !['catch', 'fish', 'trade'].includes(sheet.k)) { sheet = { k: 'lvup', from: sheet && sheet.k === 'lvup' ? sheet.from : plv, to: f.lv }; if (place) { place = null; world.setMode(null); } }
        }
        if (first) { opts.send({ type: 'farmaFriends' }); if (f.kl || f.lv >= F.KLAN.lv) opts.send({ type: 'farmaKlan', k: 'my' }); }
        busy = 0;
        render(!first);
      } else if (m.type === 'farmaFriends') {
        fr = m; if (m.msg) opts.toast(m.msg); body.__h = null; render(true); // npr. gumb za dar se opet omogući
      } else if (m.type === 'farmaTop') {
        top = m; if (tab === 'susjedi' && !visit) render(true);
      } else if (m.type === 'farmaVisit') {
        const first = !visit || visit.id !== m.id;
        visit = m; off = m.now - Date.now();
        if (m.err) opts.toast(m.err);
        if (m.msg) { const xy = lastXY; if (/^💧/.test(m.msg)) fx('💧 +' + F.HELP_PAY.c + ' 🪙', xy && xy[0], xy && xy[1]); opts.toast(m.msg); }
        sheet = null;
        if (place) { place = null; world.setMode(null); }
        world.set(m.f, nowS, { left: m.left, recenter: first });
        render(!first);
      } else if (m.type === 'farmaScout') {
        // ⚔️ izviđanje: protivnikov otok na karti, s gumbima za napad
        visit = { scout: true, id: m.id, name: m.name, kind: m.kind, f: m.f, loot: m.loot, left: 0 };
        off = m.now - Date.now(); battle = null; sheet = null;
        if (place) { place = null; world.setMode(null); }
        world.set(m.f, nowS, { left: 0, scout: true, recenter: true });
        const n = m.f.i2 || 10; world.lookAt(F.ISLE.x + n / 2, F.ISLE.y + n / 2);
        render();
      } else if (m.type === 'farmaBattleGo') {
        // ⚔️ v2.50: bitka počinje – server je poslao bazu kakva je sad, posadu i moju vojsku
        if (!visit || !visit.scout) { opts.send({ type: 'farmaAttackEnd', T: 0 }); return; }
        visit.f = Object.assign({}, visit.f, { vb: m.vb, i2: m.n });
        const B = F.bkInit(Object.assign({}, m.vb, { tr: m.g || {} }), m.army || {}, !!m.nk, m.n);
        battle = { live: true, name: m.name, pend: [], sel: Object.keys(B.left).find(k => B.left[k] > 0) || null, nk: m.nk };
        sheet = null;
        world.set(visit.f, nowS, { left: 0, scout: true });
        world.battleLive(B, battleOver);
        world.battleSel(battle.sel);
        battle.iv = setInterval(() => { if (closed) return; flushDeploy(); renderWorldBar(); }, 300);
        if (opts.sound) { opts.beep(330, 0.12); setTimeout(() => opts.beep(440, 0.12), 140); }
        render(true);
      } else if (m.type === 'farmaBattle') {
        if (!visit || !visit.scout) return;
        if (battle) clearInterval(battle.iv);
        battle = Object.assign({}, m, { done: true });
        sheet = { k: 'bitka' };
        if (opts.sound && m.res.z >= 2) setTimeout(() => opts.beep(1100, 0.18), 260);
        render(true);
      } else if (m.type === 'farmaKlan') {
        const was = kl && kl.my ? kl.my.id : 0; kl = m;
        if (m.err) opts.toast(m.err);
        if (sheet && sheet.k === 'klan') {
          if ((m.my ? m.my.id : 0) !== was) sheet = { k: 'klan' };
          render(true);
        } else if (tab === 'susjedi' && !visit) render(true);
      } else if (m.type === 'farmaBurza') {
        bz = m; off = m.now - Date.now();
        if (sheet && sheet.k === 'burza') { const sp = wrap.querySelector('.fm-spl'), y = sp ? sp.scrollTop : 0; render(true); const s2 = wrap.querySelector('.fm-spl'); if (s2) s2.scrollTop = y; }
      } else if (m.type === 'farmaKripto') {
        kr = m; off = m.now - Date.now();
        if (sheet && sheet.k === 'kripto') render(true); // render sam čuva pomak popisa
      } else if (m.type === 'farmaErr') {
        opts.toast(m.msg);
        if (sheet && (sheet.k === 'burza' || sheet.k === 'kripto')) { $('.fm-sheet').__h = null; render(true); }
        if (sheet && sheet.k === 'vojska') { $('.fm-sheet').__h = null; render(true); } // gumbi se opet omoguće
      }
    }
    function close() {
      if (closed) return;
      if (battle && battle.live) battleOver(); // izlaz usred bitke: bitka se završi s onim što je spušteno
      if (battle) clearInterval(battle.iv);
      closed = true; clearInterval(timer); world.destroy(); if (G) G.stop();
      wrap.remove(); document.body.classList.remove('fm-on');
      opts.onExit();
    }
    render();
    // brojka nepročitanih poruka na 💬 (zove je aplikacija kad stigne poruka)
    function chatBadge() {
      const i = wrap.querySelector('.fm-cb'); if (!i || !opts.unread) return;
      const n = opts.unread(); i.hidden = !n; i.textContent = n > 9 ? '9+' : n || '';
      if (sheet && sheet.k === 'chat') { const sp = wrap.querySelector('.fm-spl'), y = sp ? sp.scrollTop : 0; render(true); const s2 = wrap.querySelector('.fm-spl'); if (s2) s2.scrollTop = y; }
    }
    const api = { msg, close, world, chatBadge, state: () => f };
    window.FarmaUI.last = api; // za snimke zaslona i testove u pregledniku
    return api;
  }

  window.FarmaUI = { open };
})();
