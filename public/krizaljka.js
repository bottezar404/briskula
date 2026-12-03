/* Križaljka – sučelje za dnevnu križaljku (rješenje je samo na serveru).
 * Krizaljka.open(host, data, opts) nacrta križaljku preko cijelog ekrana i vrati { msg(m), close() }.
 *  data  – poruka 'kriz' sa servera: { p: { d, w, h, cells, across, down }, el, pen, rev, done, sol, rules }
 *  opts  – { send(msg), onExit(), toast(t), beep(f, d), sound, extraHtml(done) }
 */
(function () {
  'use strict';
  const LETTERS = 'ABCČĆDĐEFGHIJKLMNOPRSŠTUVZŽ';
  // hrvatska tipkovnica bez Q, W, X i Y (ne trebaju u križaljci)
  const KB = [['E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P', 'Š', 'Đ'], ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Č', 'Ć'], ['Ž', 'C', 'V', 'B', 'N', 'M', '⌫']];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIR = { 1: 'vodoravno', 2: 'okomito' };
  const fmt = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const dateHr = d => { const [y, m, x] = String(d).split('-'); return `${+x}. ${+m}. ${y}.`; };
  const lsKey = d => 'brk_kz_' + d;

  function open(host, data, opts) {
    const p = data.p, W = p.w, H = p.h, N = W * H;
    const rules = data.rules || { chk: 20, hint: 30 };
    const isCell = i => i >= 0 && i < N && p.cells[i] === '1';
    // riječi i njihova polja
    const words = [];
    for (const [dir, list] of [[1, p.across], [2, p.down]]) for (const e of list) {
      const cells = []; for (let k = 0; k < e.len; k++) cells.push((e.r + (dir === 2 ? k : 0)) * W + e.c + (dir === 1 ? k : 0));
      words.push({ n: e.n, dir, q: e.q, len: e.len, cells });
    }
    const wordAt = (i, dir) => words.find(w => w.dir === dir && w.cells.includes(i));
    // stanje
    let g = new Array(N).fill('');
    try { const s = JSON.parse(localStorage.getItem(lsKey(p.d)) || 'null'); if (Array.isArray(s) && s.length === N) g = s.map(x => (typeof x === 'string' && LETTERS.includes(x) && x.length === 1 ? x : '')); } catch { }
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('brk_kz_') && k !== lsKey(p.d)) localStorage.removeItem(k); } catch { }
    const rev = {}; // otkrivena slova (zaključana)
    for (const k in data.rev || {}) { rev[k] = data.rev[k]; g[k] = data.rev[k]; }
    let done = data.done || null;
    if (done && data.sol) g = data.sol.map(x => x || '');
    let pen = data.pen || 0;
    const t0 = Date.now() - (data.el || 0);
    let bad = new Set();
    let sel = words.length ? words.find(w => w.dir === 1) || words[0] : null;
    let cur = sel ? sel.cells[0] : 0, dir = sel ? sel.dir : 1;
    let solving = false, listOpen = false, closed = false;
    const save = () => { try { localStorage.setItem(lsKey(p.d), JSON.stringify(g)); } catch { } };

    document.body.classList.add('kz-on');
    const wrap = document.createElement('div');
    wrap.className = 'kz';
    wrap.innerHTML = `
      <div class="kz-top">
        <button class="kz-ib" data-a="exit" aria-label="Natrag">←</button>
        <div class="kz-ttl"><b>✏️ Križaljka</b><small>${dateHr(p.d)}</small></div>
        <div class="kz-time"><b class="kz-t">0:00</b><small class="kz-pen"></small></div>
      </div>
      <div class="kz-main">
        <div class="kz-left">
          <div class="kz-gw"><div class="kz-grid" style="grid-template-columns:repeat(${W},var(--kc));grid-template-rows:repeat(${H},var(--kc))"></div></div>
          <div class="kz-clue"><button class="kz-ib" data-a="prev" aria-label="Prethodni pojam">‹</button><div class="kz-q"></div><button class="kz-ib" data-a="next" aria-label="Sljedeći pojam">›</button></div>
          <div class="kz-tools">
            <button class="ghost small" data-a="check">✔ Provjeri <small>+${rules.chk} s</small></button>
            <button class="ghost small" data-a="hint">💡 Otkrij slovo <small>+${rules.hint} s</small></button>
            <button class="ghost small kz-lb" data-a="list">☰ Pojmovi</button>
          </div>
          <div class="kz-kb">${KB.map(r => `<div>${r.map(k => `<button data-k="${k}"${k === '⌫' ? ' class="del" aria-label="Obriši"' : ''}>${k}</button>`).join('')}</div>`).join('')}</div>
          <div class="kz-sp"><span class="muted">Slova:</span>${['Č', 'Ć', 'Đ', 'Š', 'Ž'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
        </div>
        <div class="kz-list"></div>
      </div>
      <div class="kz-ov hid"></div>`;
    host.appendChild(wrap);
    const $ = s => wrap.querySelector(s);
    const gridEl = $('.kz-grid');
    // polja
    const num = {};
    for (const e of p.across.concat(p.down)) num[e.r * W + e.c] = e.n;
    const cellEls = [];
    let html = '';
    for (let i = 0; i < N; i++) html += isCell(i) ? `<div class="kz-c" data-i="${i}">${num[i] ? `<small>${num[i]}</small>` : ''}<b></b></div>` : '<div class="kz-e"></div>';
    gridEl.innerHTML = html;
    gridEl.querySelectorAll('.kz-c').forEach(el => { cellEls[+el.dataset.i] = el; });
    // popis pojmova
    const listHtml = () => [1, 2].map(d => `<div class="kz-lh">${d === 1 ? 'Vodoravno →' : 'Okomito ↓'}</div><ol>${words.filter(w => w.dir === d).map(w => `<li data-w="${words.indexOf(w)}"><b>${w.n}.</b> ${esc(w.q)} <span class="muted">(${w.len})</span></li>`).join('')}</ol>`).join('');
    $('.kz-list').innerHTML = `<button class="ghost small kz-lclose" data-a="list">✕ Zatvori</button>` + listHtml();

    function fit() {
      const gw = $('.kz-gw'), r = gw.getBoundingClientRect();
      const c = Math.floor(Math.max(16, Math.min((r.width - 4) / W, (r.height - 4) / H, 52)));
      gridEl.style.setProperty('--kc', c + 'px');
    }
    function paint() {
      const w = wordAt(cur, dir) || wordAt(cur, 3 - dir);
      if (w) dir = w.dir;
      const inW = new Set(w ? w.cells : []);
      for (let i = 0; i < N; i++) {
        const el = cellEls[i]; if (!el) continue;
        el.querySelector('b').textContent = g[i] || '';
        el.className = 'kz-c' + (i === cur && !done ? ' cur' : inW.has(i) && !done ? ' hl' : '') + (bad.has(i) ? ' bad' : '') + (rev[i] ? ' rev' : '') + (done ? ' ok' : '');
      }
      $('.kz-q').innerHTML = done ? '<b>Riješeno!</b> Sutra te čeka nova križaljka.' : w ? `<b>${w.n} ${DIR[w.dir]}</b> ${esc(w.q)} <span class="muted">(${w.len})</span>` : '';
      wrap.querySelectorAll('.kz-list li').forEach(li => li.classList.toggle('on', words[+li.dataset.w] === w));
      wrap.querySelectorAll('.kz-list li').forEach(li => { const x = words[+li.dataset.w]; li.classList.toggle('full', x.cells.every(i => g[i])); });
      wrap.classList.toggle('done', !!done);
      if (done && !wrap.dataset.fit) { wrap.dataset.fit = 1; requestAnimationFrame(fit); }
      wrap.classList.toggle('list', listOpen);
    }
    function tick() {
      if (closed) return;
      const s = done ? done.ms / 1000 : (Date.now() - t0) / 1000;
      $('.kz-t').textContent = fmt(s);
      const pp = done ? done.pen : pen;
      $('.kz-pen').textContent = pp ? '+' + pp + ' s' : '';
    }
    const timer = setInterval(tick, 500);

    const select = (i, d) => { if (!isCell(i)) return; if (d && wordAt(i, d)) dir = d; else if (!wordAt(i, dir)) dir = 3 - dir; cur = i; paint(); };
    function step(delta) {
      const w = wordAt(cur, dir); if (!w) return;
      const k = w.cells.indexOf(cur) + delta;
      if (k >= 0 && k < w.cells.length) cur = w.cells[k];
    }
    function jumpWord(delta) {
      const w = wordAt(cur, dir); let k = Math.max(0, words.indexOf(w));
      k = (k + delta + words.length) % words.length;
      const nw = words[k]; dir = nw.dir; cur = nw.cells.find(i => !g[i]) ?? nw.cells[0]; paint();
    }
    function move(dy, dx) { // strelice: sljedeće polje sa slovom u tom smjeru
      let y = Math.floor(cur / W), x = cur % W;
      for (;;) { y += dy; x += dx; if (y < 0 || x < 0 || y >= H || x >= W) return; const i = y * W + x; if (isCell(i)) { select(i, dx ? 1 : 2); return; } }
    }
    function type(ch) {
      if (done) return;
      if (!rev[cur]) { g[cur] = ch; bad.delete(cur); save(); }
      const w = wordAt(cur, dir);
      if (w) { // na sljedeće prazno polje u riječi, inače samo jedno dalje
        const k = w.cells.indexOf(cur), next = w.cells.slice(k + 1).find(i => !g[i]);
        cur = next != null ? next : w.cells[Math.min(k + 1, w.cells.length - 1)];
      }
      if (opts.sound && opts.beep) opts.beep(660, 0.03);
      paint(); maybeSolve();
    }
    function del() {
      if (done) return;
      if (g[cur] && !rev[cur]) g[cur] = '';
      else { step(-1); if (!rev[cur]) g[cur] = ''; }
      bad.delete(cur); save(); paint();
    }
    function maybeSolve() {
      if (done || solving) return;
      for (let i = 0; i < N; i++) if (isCell(i) && !g[i]) return;
      solving = true;
      opts.send({ type: 'krizSolve', g });
    }
    function showDone(m) {
      const ov = $('.kz-ov');
      ov.innerHTML = `<div class="kz-card">
        <h2>🎉 Riješeno!</h2>
        <div class="sk-res"><div><b>${fmt(m.ms / 1000)}</b><small>vrijeme</small></div><div><b>${m.pen ? '+' + m.pen + ' s' : '0'}</b><small>kazne</small></div><div><b>${m.pts}</b><small>bodova</small></div></div>
        ${m.duk ? `<p class="sk-duk">+${m.duk} ${m.duk % 10 === 1 && m.duk % 100 !== 11 ? 'dukat' : 'dukata'}</p>` : ''}
        <p class="muted">${m.streak > 1 ? `🔥 Niz: ${m.streak} dana zaredom` : 'Vrati se sutra po novu križaljku i počni niz dana!'}${m.rec ? ' · 🏆 tvoje najbolje vrijeme' : ''}</p>
        <div class="row"><button class="ghost" data-a="ovclose">Pogledaj križaljku</button><button data-a="exit">Izbornik</button></div>
      </div>`;
      ov.classList.remove('hid');
    }

    wrap.addEventListener('click', e => {
      const c = e.target.closest('.kz-c');
      if (c) { const i = +c.dataset.i; if (i === cur && wordAt(i, 3 - dir)) dir = 3 - dir; select(i, i === cur ? dir : null); return; }
      const k = e.target.closest('[data-k]');
      if (k) { k.dataset.k === '⌫' ? del() : type(k.dataset.k); return; }
      const li = e.target.closest('.kz-list li');
      if (li) { const w = words[+li.dataset.w]; dir = w.dir; cur = w.cells.find(i => !g[i]) ?? w.cells[0]; listOpen = false; paint(); return; }
      const a = e.target.closest('[data-a]');
      if (!a) { if (e.target.closest('.kz-q')) { if (wordAt(cur, 3 - dir)) { dir = 3 - dir; paint(); } } return; }
      const act = a.dataset.a;
      if (act === 'exit') close();
      else if (act === 'prev') jumpWord(-1);
      else if (act === 'next') jumpWord(1);
      else if (act === 'list') { listOpen = !listOpen; paint(); }
      else if (act === 'ovclose') $('.kz-ov').classList.add('hid');
      else if (act === 'check' && !done) {
        if (!g.some(Boolean)) return opts.toast('Prvo upiši koje slovo.');
        opts.send({ type: 'krizCheck', g });
      } else if (act === 'hint' && !done) {
        if (rev[cur]) return opts.toast('To slovo je već otkriveno.');
        opts.send({ type: 'krizHint', i: cur });
      }
    });
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = document.activeElement;
      if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      const k = e.key;
      if (k === 'Escape') { if (listOpen) { listOpen = false; paint(); } else close(); }
      else if (k === 'Backspace' || k === 'Delete') del();
      else if (k === 'ArrowLeft') move(0, -1);
      else if (k === 'ArrowRight') move(0, 1);
      else if (k === 'ArrowUp') move(-1, 0);
      else if (k === 'ArrowDown') move(1, 0);
      else if (k === 'Tab' || k === 'Enter') jumpWord(e.shiftKey ? -1 : 1);
      else if (k === ' ') { if (wordAt(cur, 3 - dir)) { dir = 3 - dir; paint(); } }
      else if (k.length === 1 && LETTERS.includes(k.toUpperCase())) type(k.toUpperCase());
      else return;
      e.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', fit);

    function close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', fit);
      wrap.remove();
      document.body.classList.remove('kz-on');
      opts.onExit();
    }
    fit(); paint(); tick();
    requestAnimationFrame(fit);

    const api = {
      close,
      get state() { return { g, cur, dir, done, pen, bad: [...bad] }; },
      msg(m) {
        if (m.type === 'krizChk') {
          pen = m.pen; bad = new Set(m.bad); paint(); tick();
          opts.toast(m.bad.length ? `Pogrešnih slova: ${m.bad.length} (označena crveno)` : 'Sve upisano je točno 👍');
        } else if (m.type === 'krizHint') {
          pen = m.pen; rev[m.i] = m.ch; g[m.i] = m.ch; bad.delete(m.i); save(); paint(); tick(); maybeSolve();
        } else if (m.type === 'krizWrong') {
          solving = false;
          opts.toast(`Križaljka je popunjena, ali ${m.wrong === 1 ? 'jedno slovo nije točno' : 'neka slova nisu točna'}. Probaj ✔ Provjeri.`, 4000);
        } else if (m.type === 'krizDone') {
          solving = false;
          done = { ms: m.ms, pen: m.pen, pts: m.pts, tot: m.tot };
          if (m.sol) g = m.sol.map(x => x || '');
          bad.clear(); save(); paint(); tick(); fit(); showDone(m);
          if (opts.sound && opts.beep) { opts.beep(523, 0.12); setTimeout(() => opts.beep(784, 0.18), 130); }
        }
      },
    };
    open.last = api;
    return api;
  }

  const api = { open, LETTERS, fmt };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Krizaljka = api;
})();
