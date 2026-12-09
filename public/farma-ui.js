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
  const fmtDur = min => min < 60 ? min + ' min' : (min % 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min / 60 + ' h');
  const num = n => Math.round(+n || 0).toLocaleString('hr-HR');
  const gotTxt = got => Object.keys(got || {}).map(it => `+${got[it]} ${I[it] ? I[it].e : ''}`).join('  ');

  // ---------- slika imanja (SVG, bez vanjskih datoteka) ----------
  function bannerSvg(lv) {
    return `<svg class="fm-ban" viewBox="0 0 400 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="fmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4ec"/><stop offset="1" stop-color="#d8eef7"/></linearGradient>
      <linearGradient id="fmSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b8fc0"/><stop offset="1" stop-color="#1c6f9c"/></linearGradient></defs>
      <rect width="400" height="110" fill="url(#fmSky)"/>
      <circle cx="350" cy="24" r="13" fill="#ffe27a"/><circle cx="350" cy="24" r="19" fill="#ffe27a" opacity=".25"/>
      <path d="M0 58 Q40 40 90 52 T190 50 L190 62 L0 62Z" fill="#8fa6a8" opacity=".7"/>
      <rect y="58" width="400" height="12" fill="url(#fmSea)"/>
      <path d="M0 70 L400 70 L400 110 L0 110Z" fill="#7fb04a"/>
      <path d="M0 72 Q100 64 200 72 T400 70 L400 78 L0 80Z" fill="#94c259"/>
      <g fill="#cfc6b4" stroke="#a69d8a" stroke-width=".6">${Array.from({ length: 27 }, (_, i) => `<rect x="${i * 15}" y="${96 + (i % 2) * 2}" width="14" height="8" rx="2"/>`).join('')}</g>
      <g transform="translate(232 44)"><rect x="0" y="14" width="44" height="28" fill="#efe6d2" stroke="#b8ab8e"/><path d="M-4 15 L22 0 L48 15Z" fill="#c8553b"/><rect x="18" y="26" width="9" height="16" fill="#6b4a2c"/><rect x="5" y="20" width="8" height="7" fill="#5b8db0"/><rect x="32" y="20" width="8" height="7" fill="#5b8db0"/></g>
      <g fill="#2f5d2a"><path d="M300 92 Q296 60 303 38 Q310 60 306 92Z"/><path d="M318 92 Q315 66 320 50 Q326 66 323 92Z"/><path d="M200 92 Q197 70 202 56 Q207 70 204 92Z"/></g>
      <g fill="#6f8f3a"><circle cx="60" cy="84" r="10"/><circle cx="72" cy="80" r="9"/><circle cx="140" cy="86" r="8"/></g>
      <rect x="64" y="86" width="3" height="10" fill="#6b4a2c"/><rect x="139" y="88" width="3" height="8" fill="#6b4a2c"/>
      ${lv >= 3 ? '<g transform="translate(355 60)"><rect x="-5" y="0" width="10" height="32" fill="#d9cdb2" stroke="#a69d8a"/><g stroke="#8a5a32" stroke-width="2.5"><line x1="0" y1="2" x2="0" y2="-14"/><line x1="0" y1="2" x2="14" y2="6"/><line x1="0" y1="2" x2="-12" y2="10"/><line x1="0" y1="2" x2="-4" y2="-12" opacity="0"/></g></g>' : ''}
    </svg>`;
  }

  function open(host, opts) {
    let f = null, off = 0, closed = false, tab = 'imanje', sheet = null, visit = null, fr = null, top = null, busy = 0;
    let seed = (() => { try { return localStorage.getItem(LS_SEED) || 'psenica'; } catch { return 'psenica'; } })();
    const nowS = () => Date.now() + off;
    document.body.classList.add('fm-on');
    const wrap = document.createElement('div');
    wrap.className = 'fm';
    wrap.innerHTML = `<div class="fm-top"></div><div class="fm-body"><p class="muted fm-load">Učitavanje imanja…</p></div><nav class="fm-tabs"></nav><div class="fm-sheet hid"></div><div class="fm-fx"></div>`;
    host.appendChild(wrap);
    const $ = s => wrap.querySelector(s);
    const body = $('.fm-body');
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

    // ---------- vrh: razina, iskustvo, novčići, spremište ----------
    function renderTop() {
      const el = $('.fm-top');
      if (!f) { el.innerHTML = `<button class="fm-ib" data-a="exit" aria-label="Natrag">←</button><div class="fm-ttl"><b>🌾 ${F.NAME}</b></div>`; return; }
      const a = F.xpAt(f.lv), b = F.xpAt(f.lv + 1), pct = f.lv >= F.LV_MAX ? 100 : Math.round(100 * (f.xp - a) / (b - a));
      el.innerHTML = `<button class="fm-ib" data-a="${visit ? 'home' : 'exit'}" aria-label="Natrag">←</button>
        <div class="fm-ttl"><b>${visit ? '🏡 ' + esc(visit.name) : '🌾 ' + F.NAME}</b>
          <div class="fm-lv"><span class="fm-lvb">${visit ? visit.f.lv : f.lv}</span><span class="fm-xp"><i style="width:${visit ? 100 : pct}%"></i></span>${visit ? '' : `<small>${num(f.xp)} / ${f.lv >= F.LV_MAX ? 'max' : num(b)}</small>`}</div></div>
        <div class="fm-res"><span title="Novčići">🪙 <b>${num(f.c)}</b></span><span title="Spremište" class="${F.invCount(f) >= f.cap ? 'full' : ''}">📦 <b>${F.invCount(f)}</b>/${f.cap}</span></div>`;
    }
    function renderTabs() {
      const t = nowS();
      const ready = f ? f.plots.filter(p => F.plotState(p, t) === 'ready').length + f.trees.filter(x => x && t >= F.treeReady(x)).length + f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length + Object.values(f.bld).reduce((a, b) => a + b.q.filter(j => t >= j.e).length, 0) : 0;
      const ordOk = f ? f.ord.filter(o => o.need && F.has(f, o.need)).length : 0;
      const tabs = [['imanje', '🌱', 'Imanje', ready], ['spremiste', '📦', 'Spremište', f && f.box.length ? '🎁' : 0], ['narudzbe', '📋', 'Narudžbe', ordOk], ['susjedi', '👥', 'Susjedi', fr ? fr.list.filter(x => x.w > 0 || x.gift).length : 0]];
      $('.fm-tabs').innerHTML = tabs.map(([k, ic, n, badge]) => `<button data-tab="${k}" class="${tab === k && !visit ? 'on' : ''}"><span class="fm-tic">${ic}</span><span>${n}</span>${badge ? `<i class="fm-badge">${badge}</i>` : ''}</button>`).join('');
    }

    // ---------- polja ----------
    function plotHtml(p, i, t, ro) {
      const s = F.plotState(p, t);
      if (s === 'empty') return `<button class="fm-plot empty" data-plot="${i}" ${ro ? 'disabled' : ''}><span class="fm-plus">${ro ? '' : '+'}</span></button>`;
      const it = I[p.c], st = p.t, end = F.readyAt(p);
      if (s === 'grow') {
        const pr = Math.max(0, Math.min(1, (t - st) / (end - st)));
        const can = ro && ro.left > 0 && !p.w;
        return `<button class="fm-plot grow${p.w ? ' wet' : ''}${can ? ' can' : ''}" data-plot="${i}" data-s="${st}" data-e="${end}">
          <span class="fm-crop" style="--g:${(0.35 + 0.65 * pr).toFixed(2)}">${pr < 0.25 ? '🌱' : it.e}</span>
          ${p.w ? '<span class="fm-drop" title="Zalio susjed">💧</span>' : can ? '<span class="fm-drop fm-can">🚿</span>' : ''}
          <span class="fm-tm">${fmtLeft(end - t)}</span><span class="fm-pb"><i style="width:${Math.round(pr * 100)}%"></i></span></button>`;
      }
      if (s === 'ready') return `<button class="fm-plot ready" data-plot="${i}" ${ro ? 'disabled' : ''}><span class="fm-crop">${it.e}</span><span class="fm-spark">✨</span></button>`;
      return `<button class="fm-plot wilt" data-plot="${i}" ${ro ? 'disabled' : ''} title="Uvenulo"><span class="fm-crop">🥀</span></button>`;
    }
    function fieldHtml(farm, t, ro) {
      const L = farm.lv, n = farm.plots.length;
      let extra = '';
      if (!ro) {
        if (n < F.plotsMax(L)) extra = `<button class="fm-plot buy" data-a="buyPlot"><b>＋</b><small>Novo polje</small><small>${num(F.plotCost(n))} 🪙</small></button>`;
        else if (n < F.MAX.plots) extra = `<div class="fm-plot lock"><b>🔒</b><small>Razina ${L + 1}</small></div>`;
      }
      return `<div class="fm-field">${farm.plots.map((p, i) => plotHtml(p, i, t, ro)).join('')}${extra}</div>`;
    }
    function seedChip() {
      const c = F.CROPS[seed] ? seed : 'psenica';
      return `<button class="fm-seed" data-a="seeds">${I[c].e} <span>${I[c].n}</span> <small>${F.CROPS[c].c} 🪙 · ${fmtDur(F.CROPS[c].m)}</small> ▾</button>`;
    }

    // ---------- voćnjak, štala ----------
    function treeHtml(tr, i, t, ro) {
      if (!tr) return `<button class="fm-slot empty" data-tree="${i}" ${ro ? 'disabled' : ''}><span class="fm-plus">${ro ? '' : '+'}</span><small>${ro ? '' : 'Posadi stablo'}</small></button>`;
      const T = F.TREES[tr.k], end = F.treeReady(tr), ok = t >= end;
      return `<button class="fm-slot tree${ok ? ' ready' : ''}" data-tree="${i}" ${ok ? '' : `data-s="${tr.t}" data-e="${end}"`} ${ro ? 'disabled' : ''}>
        <span class="fm-big">🌳</span><span class="fm-fruit">${ok ? I[T.it].e.repeat(Math.min(3, T.y)) : ''}</span><small>${T.n}</small>
        ${ok ? '<span class="fm-spark">✨</span>' : `<span class="fm-tm">${fmtLeft(end - t)}</span><span class="fm-pb"><i style="width:${Math.round(100 * (t - tr.t) / (end - tr.t))}%"></i></span>`}</button>`;
    }
    function penHtml(pn, i, t, ro) {
      if (!pn) return `<button class="fm-slot pen empty" data-pen="${i}" ${ro ? 'disabled' : ''}><span class="fm-plus">${ro ? '' : '+'}</span><small>${ro ? '' : 'Kupi životinju'}</small></button>`;
      const A = F.ANIMALS[pn.k], end = F.penReady(pn);
      if (!end) return `<button class="fm-slot pen hungry" data-pen="${i}" ${ro ? 'disabled' : ''}><span class="fm-big">${A.e}</span><small>${A.n}</small><span class="fm-need">Nahrani: ${F.fmtNeed(A.f)}</span></button>`;
      const ok = t >= end;
      return `<button class="fm-slot pen${ok ? ' ready' : ''}" data-pen="${i}" ${ok ? '' : `data-s="${end - A.m * F.MIN}" data-e="${end}"`} ${ro ? 'disabled' : ''}>
        <span class="fm-big">${A.e}</span>${ok ? `<span class="fm-fruit">${I[A.it].e}</span><span class="fm-spark">✨</span>` : `<span class="fm-tm">${fmtLeft(end - t)}</span><span class="fm-pb"><i style="width:${Math.round(100 * (1 - (end - t) / (A.m * F.MIN)))}%"></i></span>`}<small>${A.n}</small></button>`;
    }
    function slotsHtml(kind, farm, t, ro) {
      const isT = kind === 'tree', arr = isT ? farm.trees : farm.pens, L = farm.lv;
      const max = (isT ? F.treesMax : F.pensMax)(L), cap = isT ? F.MAX.trees : F.MAX.pens;
      let extra = '';
      if (!ro) {
        if (arr.length < max) extra = `<button class="fm-slot buy" data-a="${isT ? 'buyTreeSlot' : 'buyPen'}"><b>＋</b><small>Novo mjesto</small><small>${num((isT ? F.treeSlotCost : F.penCost)(arr.length))} 🪙</small></button>`;
        else if (arr.length < cap) extra = `<div class="fm-slot lock"><b>🔒</b><small>Više mjesta na višoj razini</small></div>`;
      }
      return `<div class="fm-slots ${isT ? 'orchard' : 'barn'}">${arr.map((x, i) => (isT ? treeHtml : penHtml)(x, i, t, ro)).join('')}${extra}</div>`;
    }

    // ---------- radionice ----------
    function bldHtml(t) {
      return `<div class="fm-blds">${Object.keys(F.BUILDINGS).map(k => {
        const B = F.BUILDINGS[k], b = f.bld[k];
        if (!b) {
          const lock = B.lv > f.lv;
          return `<div class="fm-bld off"><div class="fm-bh"><span class="fm-bi">${B.e}</span><b>${B.n}</b></div>
            <p class="muted">${Object.keys(F.RECIPES).filter(r => F.RECIPES[r].b === k).map(r => I[r].e + ' ' + I[r].n).join(', ')}</p>
            ${lock ? `<div class="fm-lockline">🔒 Razina ${B.lv}</div>` : `<button class="small" data-build="${k}" ${f.c < B.c ? 'disabled' : ''}>Izgradi · ${num(B.c)} 🪙</button>`}</div>`;
        }
        const jobs = F.bldJobs(b, t), done = jobs.filter(j => j.done).length;
        const recs = Object.keys(F.RECIPES).filter(r => F.RECIPES[r].b === k);
        return `<div class="fm-bld"><div class="fm-bh"><span class="fm-bi">${B.e}</span><b>${B.n}</b>${done ? `<button class="small fm-take" data-take="${k}">Izvadi ${done} ✨</button>` : ''}</div>
          <div class="fm-q">${jobs.map((j, x) => { const R = F.RECIPES[j.r], s = x === 0 ? j.e - R.m * F.MIN : Math.max(jobs[x - 1].e, j.e - R.m * F.MIN); return `<span class="fm-job${j.done ? ' done' : ''}" ${j.done ? '' : `data-s="${s}" data-e="${j.e}"`}>${I[j.r].e}${j.done ? '' : `<small class="fm-tm">${fmtLeft(j.e - t)}</small>`}</span>`; }).join('')}${Array.from({ length: F.QMAX - jobs.length }, () => '<span class="fm-job free"></span>').join('')}</div>
          <div class="fm-recs">${recs.map(r => { const R = F.RECIPES[r], lock = R.lv > f.lv, ok = !lock && F.has(f, R.in) && b.q.length < F.QMAX;
            return `<button class="fm-rec${ok ? '' : ' no'}" data-make="${r}" ${lock ? 'disabled' : ''}><span class="fm-ri">${I[r].e}</span><span><b>${I[r].n}</b><small>${lock ? '🔒 razina ' + R.lv : Object.keys(R.in).map(it => `<span class="${(f.inv[it] || 0) >= R.in[it] ? '' : 'miss'}">${R.in[it]}${I[it].e}</span>`).join(' ') + ' · ' + fmtDur(R.m)}</small></span></button>`; }).join('')}</div></div>`;
      }).join('')}</div>`;
    }

    function secH(t, right) { return `<div class="fm-sh"><h3>${t}</h3>${right || ''}</div>`; }
    function imanjeHtml() {
      const t = nowS();
      const ready = f.plots.filter(p => F.plotState(p, t) !== 'grow' && F.plotState(p, t) !== 'empty').length;
      const empty = f.plots.filter(p => !p.c).length;
      const tReady = f.trees.filter(x => x && t >= F.treeReady(x)).length;
      const pHungry = f.pens.filter(x => x && !F.penReady(x)).length, pReady = f.pens.filter(x => x && F.penReady(x) && t >= F.penReady(x)).length;
      let h = `<div class="fm-hero">${bannerSvg(f.lv)}<div class="fm-hero-t"><b>Stancija ${esc(opts.myName || '')}</b><small>Razina ${f.lv} · ${f.st.h} berbi · ${f.st.o} narudžbi</small></div></div>`;
      if (f.st.h < 3 && f.lv < 2) h += `<div class="fm-tip">👋 Dobro došao/la na svoju stanciju! Klikni zrelu pšenicu ✨ da je ubereš, a na prazno polje posadi novo sjeme. Prodaj urod ili ispuni narudžbe 📋 za novčiće i iskustvo.</div>`;
      h += `<section class="fm-sec">${secH('🌱 Polja', `<div class="fm-acts">${seedChip()}${empty ? `<button class="small ghost" data-a="plantAll">Posadi sve (${empty})</button>` : ''}${ready ? `<button class="small" data-a="harvestAll">Poberi sve (${ready})</button>` : ''}</div>`)}${fieldHtml(f, t)}</section>`;
      h += `<section class="fm-sec">${secH('🌳 Voćnjak', tReady ? `<button class="small" data-a="pickAll">Uberi sve (${tReady})</button>` : '')}${f.lv < 4 && !f.trees.some(Boolean) ? '<p class="fm-lockline">🔒 Voćnjak se otvara na razini 4 (vinova loza, masline, limun, naranče).</p>' : slotsHtml('tree', f, t)}</section>`;
      h += `<section class="fm-sec">${secH('🐓 Štala', `<div class="fm-acts">${pHungry ? `<button class="small ghost" data-a="feedAll">Nahrani sve</button>` : ''}${pReady ? `<button class="small" data-a="collectAll">Skupi sve (${pReady})</button>` : ''}</div>`)}${f.lv < 2 && !f.pens.some(Boolean) ? '<p class="fm-lockline">🔒 Štala se otvara na razini 2 (kokoši, koze, ovce, krave, pčele).</p>' : slotsHtml('pen', f, t)}</section>`;
      h += `<section class="fm-sec">${secH('🏭 Radionice')}${bldHtml(t)}</section>`;
      return h;
    }

    function spremisteHtml() {
      const n = F.invCount(f), its = Object.keys(I).filter(it => f.inv[it]);
      let h = `<section class="fm-sec">${secH('📦 Spremište', `<span class="muted">${n} / ${f.cap}</span>`)}
        <div class="fm-capbar"><i style="width:${Math.min(100, Math.round(100 * n / f.cap))}%"></i></div>
        <div class="fm-row"><span class="muted">${f.capLv >= F.MAX.capLv ? 'Spremište je najveće.' : `Proširenje: +${F.CAP_STEP} mjesta`}</span>${f.capLv >= F.MAX.capLv ? '' : `<button class="small" data-a="upCap" ${f.c < F.capCost(f.capLv) ? 'disabled' : ''}>Proširi · ${num(F.capCost(f.capLv))} 🪙</button>`}</div></section>`;
      if (f.box.length) h += `<section class="fm-sec fm-gifts">${secH('🎁 Darovi od susjeda')}<p>${f.box.slice(0, 6).map(b => esc(b.f)).filter((x, i, a) => a.indexOf(x) === i).join(', ')} ${f.box.length === 1 ? 'ti je poslao/la dar' : `ti šalju darove (${f.box.length})`}.</p><button data-a="openBox" style="width:100%">Otvori ${f.box.length === 1 ? 'dar' : 'sve darove'} 🎁</button></section>`;
      h += `<section class="fm-sec">${its.length ? `<div class="fm-inv">${its.map(it => `<div class="fm-it"><span class="fm-ie">${I[it].e}</span><span class="fm-in"><b>${I[it].n}</b><small>${I[it].p} 🪙 / kom</small></span><b class="fm-ic">${f.inv[it]}</b>
          <button class="small ghost" data-sell="${it}" data-n="1">Prodaj 1</button>${f.inv[it] > 1 ? `<button class="small ghost" data-sell="${it}" data-n="${f.inv[it]}">Sve · ${num(I[it].p * f.inv[it])}</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">Spremište je prazno. Uberi nešto na poljima!</p>'}</section>`;
      return h;
    }

    function narudzbeHtml() {
      const t = nowS();
      return `<section class="fm-sec">${secH('📋 Narudžbe', '<span class="muted">isplati se više nego prodaja</span>')}<div class="fm-ords">${f.ord.map(o => {
        if (!o.need) return `<div class="fm-ord wait"><span class="fm-oi">🚚</span><div><b>Nova narudžba stiže</b><small class="fm-tm" data-e="${o.wait}">${fmtLeft(o.wait - t)}</small></div></div>`;
        const [who, ic] = BUYERS[o.id % BUYERS.length], ok = F.has(f, o.need);
        return `<div class="fm-ord${ok ? ' ok' : ''}"><div class="fm-oh"><span class="fm-oi">${ic}</span><b>${who}</b></div>
          <div class="fm-oneed">${Object.keys(o.need).map(it => { const have = f.inv[it] || 0; return `<span class="${have >= o.need[it] ? 'have' : ''}"><i>${I[it].e}</i><small>${Math.min(have, o.need[it])}/${o.need[it]}</small></span>`; }).join('')}</div>
          <div class="fm-or">Nagrada: <b>${num(o.c)} 🪙</b> · <b>${o.xp} ⭐</b></div>
          <div class="fm-row"><button class="small ghost" data-skip="${o.id}">Preskoči</button><button class="small" data-deliver="${o.id}" ${ok ? '' : 'disabled'}>Isporuči</button></div></div>`;
      }).join('')}</div></section>`;
    }

    function susjediHtml() {
      const friends = opts.friends();
      const d = fr ? Object.fromEntries(fr.list.map(x => [x.id, x])) : {};
      let h = `<section class="fm-sec">${secH('👥 Susjedi', '<span class="muted">tvoji prijatelji</span>')}`;
      if (!friends.length) h += '<p class="muted">Još nemaš prijatelja. Dodaj ih u izborniku (Prijatelji) pa im posjeti imanja: zalij im usjeve i pošalji dar.</p>';
      else h += `<div class="fm-nb">${friends.map(x => { const k = d[x.id];
        return `<div class="fm-nbr">${opts.avatar(x, 'sm')}<span class="fm-nn"><b>${esc(x.name)}</b><small>${!k ? '…' : k.lv ? `Razina ${k.lv}${k.w ? ` · 💧 može ${k.w}` : k.left <= 0 ? ' · danas si pomogao/la' : ''}` : 'Još nema stanciju'}</small></span>
          <button class="small ghost" data-gift="${x.id}" ${k && k.gift ? '' : 'disabled'} title="Pošalji dar (jednom na dan)">🎁</button>
          <button class="small${k && k.w ? '' : ' ghost'}" data-visit="${x.id}">Posjeti</button></div>`; }).join('')}</div>`;
      h += `<p class="muted fm-note">Kod susjeda zalij usjeve koji rastu (💧 rastu ${Math.round(F.WATER * 100)} % brže): za svako polje dobiješ ${F.HELP_PAY.c} 🪙 i ${F.HELP_PAY.xp} ⭐, najviše ${F.HELP_DAY} polja po susjedu na dan. Svakom susjedu možeš jednom na dan poslati dar.</p></section>`;
      if (f.log.length) h += `<section class="fm-sec">${secH('📜 Tko je bio na tvojoj stanciji')}<ul class="fm-log">${f.log.slice().reverse().map(e => `<li>${e.a === 'w' ? '💧' : '🎁'} <b>${esc(e.n)}</b> ${e.a === 'w' ? `je zalio/la ${e.k} ${e.k === 1 ? 'polje' : 'polja'}` : 'ti je poslao/la dar'} <small class="muted">${new Date(e.t - off).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></li>`).join('')}</ul></section>`;
      h += `<section class="fm-sec">${secH('🏆 Najveće stancije')}${!top ? '<p class="muted">Učitavanje…</p>' : top.top.length ? `<ol class="kv-board">${top.top.concat(top.me ? [top.me] : []).map(x => `<li class="${x.me ? 'mine' : ''}"><span class="kv-tr">${['🥇', '🥈', '🥉'][x.rank - 1] || x.rank + '.'}</span>${opts.avatar({ av: x.av, name: x.name }, 'xs')}<span class="kv-tn">${esc(x.name)}</span><span class="muted sk-fl">${num(x.xp)} ⭐</span><b>Lv ${x.lv}</b></li>`).join('')}</ol>` : '<p class="muted">Još nitko.</p>'}</section>`;
      return h;
    }

    function visitHtml() {
      const v = visit, t = nowS(), w = F.waterable(v.f, t).length;
      let h = `<div class="fm-hero">${bannerSvg(v.f.lv)}<div class="fm-hero-t"><b>Stancija ${esc(v.name)}</b><small>Razina ${v.f.lv}</small></div></div>`;
      h += `<div class="fm-tip">${v.left > 0 ? (w ? `💧 Zalij susjedu usjeve koji rastu: klikni polje s kanticom 🚿. Danas još možeš zaliti <b>${Math.min(v.left, w)}</b>.` : 'Ovdje sad nema ništa za zalijevanje. Svrati kasnije!') : 'Danas si ovom susjedu već pomogao/la. Hvala! 🙏'}</div>`;
      h += `<section class="fm-sec">${secH('🌱 Polja', v.left > 0 && w ? `<button class="small" data-a="waterAll">Zalij sve (${Math.min(v.left, w)})</button>` : '')}${fieldHtml(v.f, t, { left: v.left })}</section>`;
      if (v.f.trees.length) h += `<section class="fm-sec">${secH('🌳 Voćnjak')}${slotsHtml('tree', v.f, t, true)}</section>`;
      if (v.f.pens.length) h += `<section class="fm-sec">${secH('🐓 Štala')}${slotsHtml('pen', v.f, t, true)}</section>`;
      const bl = Object.keys(v.f.bld);
      if (bl.length) h += `<section class="fm-sec">${secH('🏭 Radionice')}<div class="fm-chips">${bl.map(k => `<span>${F.BUILDINGS[k].e} ${F.BUILDINGS[k].n}</span>`).join('')}</div></section>`;
      return h;
    }

    // ---------- donji izbornik (sheet) za odabir sjemena, stabla, životinje ----------
    function sheetHtml() {
      if (!sheet) return '';
      const L = f.lv;
      const row = (k, e, n, lv, sub, cost, on) => `<button class="fm-opt${on ? ' on' : ''}" data-pick="${k}" ${lv > L ? 'disabled' : ''}><span class="fm-oe">${e}</span><span class="fm-ot"><b>${n}</b><small>${lv > L ? '🔒 razina ' + lv : sub}</small></span><span class="fm-oc">${num(cost)} 🪙</span></button>`;
      let title = '', list = '';
      if (sheet.k === 'seed') {
        title = 'Odaberi sjeme';
        list = Object.keys(F.CROPS).map(k => { const C = F.CROPS[k]; return row(k, I[k].e, I[k].n, C.lv, `${fmtDur(C.m)} · urod ${C.y} × ${I[k].p} 🪙 · ${C.xp} ⭐`, C.c, k === seed); }).join('');
      } else if (sheet.k === 'tree') {
        title = 'Posadi stablo';
        list = Object.keys(F.TREES).map(k => { const T = F.TREES[k]; return row(k, T.e, T.n, T.lv, `svakih ${T.h} h · ${T.y} × ${I[T.it].e} ${I[T.it].p} 🪙`, T.c); }).join('');
      } else if (sheet.k === 'pen') {
        title = 'Kupi životinju';
        list = Object.keys(F.ANIMALS).map(k => { const A = F.ANIMALS[k]; return row(k, A.e, A.n, A.lv, `${A.f ? 'jede ' + F.fmtNeed(A.f) + ' · ' : 'ne treba hranu · '}${fmtDur(A.m)} → ${A.y} × ${I[A.it].e}`, A.c); }).join('');
      } else if (sheet.k === 'info') {
        const x = sheet.what === 'tree' ? f.trees[sheet.i] : f.pens[sheet.i];
        if (!x) return '';
        const D = sheet.what === 'tree' ? F.TREES[x.k] : F.ANIMALS[x.k];
        title = D.e + ' ' + D.n;
        list = `<p class="muted">${sheet.what === 'tree' ? `Daje ${D.y} × ${I[D.it].e} ${I[D.it].n} svakih ${D.h} h. Plodovi ne propadaju.` : `${D.f ? 'Jede ' + F.fmtNeed(D.f) + ', a nakon ' : 'Svakih '}${fmtDur(D.m)} daje ${D.y} × ${I[D.it].e} ${I[D.it].n}.`}</p>
          <button class="ghost" data-a="remove" style="width:100%">${sheet.what === 'tree' ? 'Iskrči stablo' : 'Prodaj ' + D.n.toLowerCase() + ' susjedu'} (oslobodi mjesto, bez povrata novca)</button>`;
      } else if (sheet.k === 'grow') {
        const p = f.plots[sheet.i];
        if (!p || !p.c) return '';
        title = I[p.c].e + ' ' + I[p.c].n;
        list = `<p class="muted">Zrelo za ${fmtLeft(F.readyAt(p) - nowS())}.${p.w ? ' 💧 Susjed je zalio ovo polje.' : ' Susjedi ga mogu zaliti da brže raste.'}</p><button class="ghost" data-a="clear" style="width:100%">Iskopaj (bez povrata sjemena)</button>`;
      }
      return `<div class="fm-sbg" data-a="closeSheet"></div><div class="fm-sp"><div class="fm-sph"><b>${title}</b><button class="fm-ib" data-a="closeSheet" aria-label="Zatvori">✕</button></div><div class="fm-spl">${list}</div></div>`;
    }

    function render(keepScroll) {
      if (closed) return;
      renderTop(); renderTabs();
      const sc = body.scrollTop;
      if (f) body.innerHTML = visit ? visitHtml() : tab === 'imanje' ? imanjeHtml() : tab === 'spremiste' ? spremisteHtml() : tab === 'narudzbe' ? narudzbeHtml() : susjediHtml();
      if (keepScroll) body.scrollTop = sc;
      const sh = $('.fm-sheet');
      sh.innerHTML = f ? sheetHtml() : '';
      sh.classList.toggle('hid', !sheet || !sh.innerHTML);
    }

    // ---------- klikovi ----------
    wrap.addEventListener('click', e => {
      const b = e.target.closest('button, .fm-sbg');
      if (!b || !wrap.contains(b) || b.disabled) return;
      const d = b.dataset;
      if (d.a === 'exit') return close();
      if (d.a === 'home') { visit = null; tab = 'susjedi'; opts.send({ type: 'farmaFriends' }); return render(); }
      if (d.tab) { visit = null; tab = d.tab; sheet = null; if (tab === 'susjedi') { opts.send({ type: 'farmaFriends' }); opts.send({ type: 'farmaTop' }); } body.scrollTop = 0; return render(); }
      if (!f) return;
      if (d.a === 'closeSheet') { sheet = null; return render(true); }
      if (visit) {
        if (d.plot != null) { opts.send({ type: 'farmaWater', id: visit.id, i: [+d.plot] }); return; }
        if (d.a === 'waterAll') { opts.send({ type: 'farmaWater', id: visit.id, i: F.waterable(visit.f, nowS()) }); return; }
        return;
      }
      const t = nowS();
      if (d.plot != null) {
        const i = +d.plot, p = f.plots[i], s = F.plotState(p, t);
        if (s === 'empty') return send({ type: 'plant', i: [i], c: seed });
        if (s === 'ready' || s === 'wilt') return send({ type: 'harvest', i: [i] });
        sheet = { k: 'grow', i }; return render(true);
      }
      if (d.tree != null) {
        const i = +d.tree, tr = f.trees[i];
        if (!tr) { sheet = { k: 'tree', i }; return render(true); }
        if (t >= F.treeReady(tr)) return send({ type: 'pick', i: [i] });
        sheet = { k: 'info', what: 'tree', i }; return render(true);
      }
      if (d.pen != null) {
        const i = +d.pen, pn = f.pens[i];
        if (!pn) { sheet = { k: 'pen', i }; return render(true); }
        const r = F.penReady(pn);
        if (!r) return send({ type: 'feed', i: [i] });
        if (t >= r) return send({ type: 'collect', i: [i] });
        sheet = { k: 'info', what: 'pen', i }; return render(true);
      }
      if (d.pick) {
        if (sheet.k === 'seed') { seed = d.pick; try { localStorage.setItem(LS_SEED, seed); } catch { } sheet = null; return render(true); }
        if (sheet.k === 'tree') { send({ type: 'tree', i: sheet.i, k: d.pick }); sheet = null; return; }
        if (sheet.k === 'pen') { send({ type: 'animal', i: sheet.i, k: d.pick }); sheet = null; return; }
      }
      if (d.a === 'remove') { send({ type: 'remove', what: sheet.what, i: sheet.i }); sheet = null; return; }
      if (d.a === 'clear') { send({ type: 'clear', i: sheet.i }); sheet = null; return; }
      if (d.a === 'seeds') { sheet = { k: 'seed' }; return render(true); }
      if (d.a === 'plantAll') return send({ type: 'plant', i: f.plots.map((p, i) => p.c ? -1 : i).filter(i => i >= 0), c: seed });
      if (d.a === 'harvestAll') return send({ type: 'harvest', i: f.plots.map((p, i) => i) });
      if (d.a === 'pickAll') return send({ type: 'pick', i: 'all' });
      if (d.a === 'feedAll') return send({ type: 'feed', i: 'all' });
      if (d.a === 'collectAll') return send({ type: 'collect', i: 'all' });
      if (['buyPlot', 'buyTreeSlot', 'buyPen', 'upCap', 'openBox'].includes(d.a)) return send({ type: d.a });
      if (d.build) return send({ type: 'build', b: d.build });
      if (d.make) return send({ type: 'make', r: d.make });
      if (d.take) return send({ type: 'takeOut', b: d.take });
      if (d.sell) return send({ type: 'sell', it: d.sell, n: +d.n });
      if (d.deliver) return send({ type: 'deliver', id: +d.deliver });
      if (d.skip) return send({ type: 'skip', id: +d.skip });
      if (d.visit) { opts.send({ type: 'farmaVisit', id: +d.visit }); return; }
      if (d.gift) { b.disabled = true; opts.send({ type: 'farmaGift', id: +d.gift }); return; }
    });

    // ---------- odbrojavanje: osvježi brojke, a kad nešto sazrije, nacrtaj ponovno ----------
    const timer = setInterval(() => {
      if (closed || !f || document.hidden) return;
      const t = nowS();
      let cross = false;
      wrap.querySelectorAll('[data-e]').forEach(el => {
        const e = +el.dataset.e, s = +el.dataset.s;
        if (t >= e) { cross = true; return; }
        const tm = el.matches('.fm-tm') ? el : el.querySelector('.fm-tm'); if (tm) tm.textContent = fmtLeft(e - t);
        const pb = el.querySelector('.fm-pb i'); if (pb && s) pb.style.width = Math.round(100 * (t - s) / (e - s)) + '%';
        const cr = el.querySelector('.fm-crop'); if (cr && s && el.matches('.fm-plot')) { const pr = (t - s) / (e - s); cr.style.setProperty('--g', (0.35 + 0.65 * pr).toFixed(2)); }
      });
      if (cross && !sheet) render(true);
      else if (cross) renderTabs();
    }, 1000);

    function msg(m) {
      if (closed) return;
      if (m.type === 'farma') {
        const first = !f;
        f = m.f; off = m.now - Date.now();
        if (m.got && Object.keys(m.got).length) { const xy = lastXY && Date.now() - busy < 3000 ? lastXY : null; fx(gotTxt(m.got), xy && xy[0], xy && xy[1]); if (opts.sound) opts.beep(880, 0.06); }
        if (m.err && Date.now() - busy < 5000) opts.toast(m.err);
        if (m.msg) opts.toast(m.msg);
        if (m.note) opts.toast(m.note);
        if (m.lvUp) { fx('⭐ Razina ' + f.lv + '!'); if (opts.sound) { opts.beep(660, 0.1); setTimeout(() => opts.beep(990, 0.15), 120); } }
        if (first) { opts.send({ type: 'farmaFriends' }); }
        busy = 0;
        render(!first);
      } else if (m.type === 'farmaFriends') {
        fr = m; if (m.msg) opts.toast(m.msg); render(true);
      } else if (m.type === 'farmaTop') {
        top = m; if (tab === 'susjedi' && !visit) render(true);
      } else if (m.type === 'farmaVisit') {
        const first = !visit || visit.id !== m.id;
        visit = m; off = m.now - Date.now();
        if (m.err) opts.toast(m.err);
        if (m.msg) { const xy = lastXY; fx('💧 +' + F.HELP_PAY.c + ' 🪙', xy && xy[0], xy && xy[1]); opts.toast(m.msg); }
        sheet = null;
        if (first) body.scrollTop = 0;
        render(!first);
      } else if (m.type === 'farmaErr') {
        opts.toast(m.msg);
      }
    }
    function close() {
      if (closed) return;
      closed = true; clearInterval(timer);
      wrap.remove(); document.body.classList.remove('fm-on');
      opts.onExit();
    }
    render();
    return { msg, close };
  }

  window.FarmaUI = { open };
})();
