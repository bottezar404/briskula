/* Stancija – 2D (izometrijski) svijet imanja na canvasu.
 * FarmaWorld.create(host, opts) → { set(farm, now, opts), setMode(m), center(), zoomBy(k), destroy() }
 *  opts.onTap(hit): hit = { o } (komad s karte, vidi Farma.objects) ili { x, y, land (kupljena zemlja?), map (unutar najveće zemlje?) }
 *  mode: null | { place: { sw, sh, emoji, ok(x, y) } }   (duh komada koji se postavlja)
 * Sve se crta kodom (bez slika), emoji se spremaju u mali cache.
 */
(function () {
  'use strict';
  const F = window.Farma;
  const HW = 32, HH = 16;          // pola širine i pola visine pločice
  const SEA = 7;                   // koliko pločica mora oko otoka
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';
  const iso = (u, v) => [(u - v) * HW, (u + v) * HH];
  // stabilni "slučajni" broj po pločici (za nijanse trave)
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  const emoCache = new Map();
  function emo(e) {
    let c = emoCache.get(e);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 72;
    const x = c.getContext('2d');
    x.font = `56px ${EMOJI_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(e, 36, 40);
    emoCache.set(e, c);
    return c;
  }

  function create(host, opts) {
    const cv = document.createElement('canvas');
    cv.className = 'fm-cv';
    host.prepend(cv);
    const ctx = cv.getContext('2d');
    let W = 0, Hh = 0, dpr = 1;
    let farm = null, nowFn = () => Date.now(), ro = null, mode = null;
    let cam = { x: 0, y: 0, z: 1 }, camSet = false;
    let ground = null, groundKey = '';
    let hover = null, dead = false, dirty = true, lastDraw = 0, sel = null;

    const rrect = (x, y, w, h, r) => { if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
    function resize() {
      const r = host.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width); Hh = Math.max(1, r.height);
      cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
      cv.style.width = W + 'px'; cv.style.height = Hh + 'px';
      dirty = true;
    }
    const ro_ = new ResizeObserver(() => { resize(); if (!camSet && farm) center(); });
    ro_.observe(host);
    resize();

    // ---------- tlo (otok, more, trava) – crta se jednom u pozadinski canvas ----------
    function buildGround() {
      const land = farm.land, M = F.LAND.max, I = F.ISLE, i2 = farm.i2 || 0;
      const zl = farm.zid || 0, lk = farm.luk || 0, key = land + ':' + M + ':' + zl + ':' + i2 + ':' + lk;
      if (key === groundKey && ground) return;
      groundKey = key;
      // v2.33: dva otoka – glavni (0, 0, M) i Školjić (I.x, I.y, I.max)
      const isles = [[0, 0, M], [I.x, I.y, I.max]];
      const lo = -SEA, hiU = I.x + I.max + SEA, hiV = Math.max(M, I.y + I.max) + SEA;
      // granice u svjetskim koordinatama
      const minX = (lo - hiV) * HW - HW, maxX = (hiU - lo) * HW + HW, minY = (lo + lo) * HH - HH, maxY = (hiU + hiV) * HH + HH;
      const S = Math.min(2, Math.sqrt(11e6 / ((maxX - minX) * (maxY - minY)))); // oštrina (mobiteli ne daju prevelik canvas)
      const g = document.createElement('canvas');
      g.width = Math.ceil((maxX - minX) * S); g.height = Math.ceil((maxY - minY) * S);
      const x = g.getContext('2d');
      x.setTransform(S, 0, 0, S, -minX * S, -minY * S);
      const dia = (u, v, fill, stroke) => {
        const [cx, cy] = iso(u + 0.5, v + 0.5);
        x.beginPath(); x.moveTo(cx, cy - HH); x.lineTo(cx + HW, cy); x.lineTo(cx, cy + HH); x.lineTo(cx - HW, cy); x.closePath();
        x.fillStyle = fill; x.fill();
        if (stroke) { x.strokeStyle = stroke; x.lineWidth = 0.6; x.stroke(); }
      };
      for (let v = lo; v < hiV; v++) for (let u = lo; u < hiU; u++) {
        const inLand = F.inLand(farm, u, v);
        const d = Math.min(...isles.map(([x0, y0, n]) => Math.max(x0 - u, y0 - v, u - x0 - n + 1, v - y0 - n + 1))); // udaljenost od ruba najbližeg otoka
        const inMap = d <= 0;
        const h = hash(u, v);
        if (inLand) dia(u, v, `hsl(${88 + h * 10}, ${36 + h * 8}%, ${44 + h * 5}%)`, 'rgba(0,0,0,.025)');
        else if (inMap) dia(u, v, `hsl(${80 + h * 8}, ${30 + h * 6}%, ${42 + h * 5}%)`, 'rgba(0,0,0,.06)');
        else if (d === 1) dia(u, v, `hsl(42, ${30 + h * 10}%, ${74 + h * 6}%)`); // šljunčana plaža
        else if (d === 2) dia(u, v, `hsl(190, 55%, ${52 + h * 4}%)`);         // plićak
        else dia(u, v, `hsl(204, ${58 + h * 6}%, ${38 + h * 4 - Math.min(8, d)}%)`);
      }
      // nekupljena zemlja: makija (grmlje) i kamenje
      for (const [x0, y0, n] of isles) for (let v = y0; v < y0 + n; v++) for (let u = x0; u < x0 + n; u++) {
        if (F.inLand(farm, u, v)) continue;
        const h = hash(u + 99, v + 7);
        if (h < 0.35) {
          const [cx, cy] = iso(u + 0.3 + h, v + 0.6 - h / 2);
          x.fillStyle = h < 0.12 ? '#b7ad99' : '#4f6b2c';
          x.beginPath(); x.ellipse(cx, cy - 3, 7 + h * 8, 4 + h * 4, 0, 0, Math.PI * 2); x.fill();
        }
      }
      // suhozid oko kupljene zemlje
      x.lineCap = 'round';
      // v2.32: obrambeni zid (prijedlog #41) – što je viša razina, to je zid viši, deblji i ima zupce i kule
      const zh = zl ? 4 + zl * 2.5 : 0;
      const wall = (u1, v1, u2, v2) => {
        const [a, b] = iso(u1, v1), [c, d] = iso(u2, v2);
        if (zl) { // zid od klesanog kamena: prednja ploha visine zh
          x.fillStyle = zl >= 4 ? '#8d8576' : '#a39a86';
          x.beginPath(); x.moveTo(a, b + 2); x.lineTo(c, d + 2); x.lineTo(c, d + 2 - zh); x.lineTo(a, b + 2 - zh); x.closePath(); x.fill();
          x.strokeStyle = 'rgba(60,50,35,.35)'; x.lineWidth = 0.7;
          for (let r = 1; r < zh / 4; r++) { x.beginPath(); x.moveTo(a, b + 2 - r * 4); x.lineTo(c, d + 2 - r * 4); x.stroke(); }
        }
        x.strokeStyle = '#9d9480'; x.lineWidth = 7 + zl; x.beginPath(); x.moveTo(a, b + 1 - zh); x.lineTo(c, d + 1 - zh); x.stroke();
        x.strokeStyle = zl ? '#e2dac6' : '#d8cfba'; x.lineWidth = 5 + zl; x.beginPath(); x.moveTo(a, b - 2 - zh); x.lineTo(c, d - 2 - zh); x.stroke();
        const n = Math.round(Math.hypot(c - a, d - b) / 9);
        x.strokeStyle = 'rgba(110,100,80,.45)'; x.lineWidth = 0.8;
        for (let i = 1; i < n; i++) { const t = i / n; x.beginPath(); x.moveTo(a + (c - a) * t, b + (d - b) * t - 4 - zh); x.lineTo(a + (c - a) * t, b + (d - b) * t + 1 - zh); x.stroke(); }
        if (zl >= 2) { // zupci
          x.fillStyle = '#cfc6b0';
          for (let i = 1; i < n; i += 2) { const t = i / n, px = a + (c - a) * t, py = b + (d - b) * t - zh - 3; x.fillRect(px - 2.5, py - 5, 5, 5); }
        }
      };
      // 🌉 most do Školjića (kad je kupljen)
      if (i2) {
        const bv = I.y + Math.min(4, i2 / 2 - 1), u1 = M - 0.4, u2 = I.x + 0.4;
        const [p1x, p1y] = iso(u1, bv + 0.2), [p2x, p2y] = iso(u2, bv + 0.2), [p3x, p3y] = iso(u2, bv + 0.8), [p4x, p4y] = iso(u1, bv + 0.8);
        x.fillStyle = '#5b3d22'; x.beginPath(); x.moveTo(p1x, p1y + 4); x.lineTo(p2x, p2y + 4); x.lineTo(p3x, p3y + 4); x.lineTo(p4x, p4y + 4); x.closePath(); x.fill();
        x.fillStyle = '#a77a4b'; x.beginPath(); x.moveTo(p1x, p1y); x.lineTo(p2x, p2y); x.lineTo(p3x, p3y); x.lineTo(p4x, p4y); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(70,45,20,.55)'; x.lineWidth = 0.8;
        for (let u = Math.ceil(u1 * 3) / 3; u < u2; u += 1 / 3) { const [a1, b1] = iso(u, bv + 0.2), [a2, b2] = iso(u, bv + 0.8); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
        x.strokeStyle = '#6e4a28'; x.lineWidth = 1.6; // ograda
        for (const vv of [bv + 0.2, bv + 0.8]) { const [a1, b1] = iso(u1, vv), [a2, b2] = iso(u2, vv); x.beginPath(); x.moveTo(a1, b1 - 7); x.lineTo(a2, b2 - 7); x.stroke(); for (let u = u1; u <= u2; u += 1) { const [a, b] = iso(u, vv); x.beginPath(); x.moveTo(a, b); x.lineTo(a, b - 7); x.stroke(); } }
      }
      // ⚓ lučica (v2.33): kameni mul na južnoj obali, s barkom; s višom razinom dulji
      if (lk) {
        const u0 = 3, len = 1.6 + lk * 0.35, v1 = M - 0.2, v2 = M + len;
        const P = [[u0, v1], [u0 + 1, v1], [u0 + 1, v2], [u0, v2]].map(([u, v]) => iso(u, v));
        x.fillStyle = '#7d7464'; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b + 5) : x.moveTo(a, b + 5)); x.closePath(); x.fill();
        x.fillStyle = '#cbc2ad'; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(90,80,60,.4)'; x.lineWidth = 0.7;
        for (let v = v1 + 0.5; v < v2; v += 0.5) { const [a1, b1] = iso(u0, v), [a2, b2] = iso(u0 + 1, v); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
        const [bx, by] = iso(u0 + 1.7, v2 - 0.6); // barka (pasara)
        x.fillStyle = '#f4efe2'; x.beginPath(); x.ellipse(bx, by, 14, 6, -0.46, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#2f6fa0'; x.beginPath(); x.ellipse(bx, by + 1.5, 14, 4, -0.46, 0, Math.PI); x.fill();
        if (lk >= 3) { const [kx, ky] = iso(u0 + 0.5, v1 + 0.2); x.fillStyle = '#e9e0c9'; x.fillRect(kx - 7, ky - 12, 14, 10); x.fillStyle = '#b5452f'; x.beginPath(); x.moveTo(kx - 9, ky - 12); x.lineTo(kx, ky - 19); x.lineTo(kx + 9, ky - 12); x.fill(); }
      }
      const owned = [[0, 0, land]].concat(i2 ? [[I.x, I.y, i2]] : []);
      for (const [x0, y0, n] of owned) { wall(x0, y0, x0 + n, y0); wall(x0, y0, x0, y0 + n); wall(x0 + n, y0, x0 + n, y0 + n); wall(x0, y0 + n, x0 + n, y0 + n); }
      if (zl >= 3) { // kule na uglovima
        for (const [u, v] of [].concat(...owned.map(([x0, y0, n]) => [[x0, y0], [x0 + n, y0], [x0, y0 + n], [x0 + n, y0 + n]]))) {
          const [cx, cy] = iso(u, v), th = zh + 10 + (zl - 3) * 5, r = 7 + zl;
          x.fillStyle = '#9a917d'; x.fillRect(cx - r, cy - th, r * 2, th);
          x.fillStyle = '#b9b09b'; x.fillRect(cx - r, cy - th, r, th);
          x.fillStyle = '#d8cfba'; x.beginPath(); x.ellipse(cx, cy - th, r, r / 2, 0, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#cfc6b0'; for (let i = -1; i <= 1; i++) x.fillRect(cx + i * r * 0.65 - 2.5, cy - th - 6, 5, 5);
          if (zl >= 5) { x.strokeStyle = '#4a3b28'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, cy - th - 4); x.lineTo(cx, cy - th - 22); x.stroke(); x.fillStyle = '#d6332f'; x.beginPath(); x.moveTo(cx, cy - th - 22); x.lineTo(cx + 12, cy - th - 18); x.lineTo(cx, cy - th - 14); x.fill(); }
        }
      }
      ground = { c: g, minX, minY, S };
    }

    // ---------- kamera ----------
    function center() {
      if (!farm) return;
      if (W < 50 || Hh < 50) { camSet = false; return; } // svijet još nije vidljiv: centrira se kad dobije veličinu
      const L = farm.land, os = F.objects(farm);
      // sredina onoga što je na imanju (a ako je prazno, sredina zemlje)
      const mx = os.length ? os.reduce((a, o) => a + o.x + o.sw / 2, 0) / os.length : L / 2;
      const my = os.length ? os.reduce((a, o) => a + o.y + o.sh / 2, 0) / os.length : L / 2;
      const [cx, cy] = iso((mx + L / 2) / 2, (my + L / 2) / 2);
      const fit = Math.min(W / ((L + 1) * HW * 2), (Hh - 60) / ((L + 1) * HH * 2 + 60));
      cam = { x: cx, y: cy - 10, z: Math.max(W < 600 ? 0.8 : 0.5, Math.min(1.8, fit)) };
      camSet = true; dirty = true;
    }
    const toWorld = (sx, sy) => [(sx - W / 2) / cam.z + cam.x, (sy - Hh / 2) / cam.z + cam.y];
    const toTile = (wx, wy) => [Math.floor((wx / HW + wy / HH) / 2), Math.floor((wy / HH - wx / HW) / 2)];
    function zoomAt(k, sx, sy) {
      const [wx, wy] = toWorld(sx, sy);
      cam.z = Math.max(0.35, Math.min(2.6, cam.z * k));
      cam.x = wx - (sx - W / 2) / cam.z; cam.y = wy - (sy - Hh / 2) / cam.z;
      clampCam(); dirty = true;
    }
    function clampCam() {
      if (!farm) return;
      const M = F.LAND.max, I = F.ISLE, mu = I.x + I.max, mv = Math.max(M, I.y + I.max), [ax] = iso(0, mv), [bx] = iso(mu, 0), [, by] = iso(mu, mv);
      cam.x = Math.max(ax - HW * 2, Math.min(bx + HW * 2, cam.x));
      cam.y = Math.max(-HH * 4, Math.min(by + HH * 2, cam.y));
    }

    // ---------- crtanje komada ----------
    function bubble(x, y, e, t) {
      const b = Math.sin(t / 300) * 2;
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1;
      ctx.beginPath(); rrect(x - 13, y - 30 + b, 26, 24, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 4, y - 7 + b); ctx.lineTo(x, y - 1 + b); ctx.lineTo(x + 4, y - 7 + b); ctx.fill();
      ctx.drawImage(emo(e), x - 10, y - 28 + b, 20, 20);
    }
    function bar(x, y, p, col) {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x - 13, y, 26, 4);
      ctx.fillStyle = col || '#9be15d'; ctx.fillRect(x - 13, y, 26 * Math.max(0, Math.min(1, p)), 4);
    }
    function diamond(cx, cy, k, fill, stroke) {
      ctx.beginPath(); ctx.moveTo(cx, cy - HH * k); ctx.lineTo(cx + HW * k, cy); ctx.lineTo(cx, cy + HH * k); ctx.lineTo(cx - HW * k, cy); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    const shadow = (cx, cy, rx) => { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(cx, cy + 3, rx, rx / 2, 0, 0, Math.PI * 2); ctx.fill(); };

    function drawPlot(o, t) {
      const p = farm.plots[o.i], [cx, cy] = iso(o.x + 0.5, o.y + 0.5), now = nowFn();
      const st = F.plotState(p, now);
      diamond(cx, cy, 0.92, p && p.w ? '#55361c' : '#7a4f2a');
      ctx.strokeStyle = p && p.w ? 'rgba(20,10,0,.35)' : 'rgba(40,20,5,.35)'; ctx.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) { const dx = k * HW * 0.3, dy = k * HH * 0.3; ctx.beginPath(); ctx.moveTo(cx + dx - HW * 0.42 + HW * 0.12, cy - dy - HH * 0.42 + HH * 0.12 - HH * 0.1); ctx.lineTo(cx + dx + HW * 0.32, cy - dy + HH * 0.32 - HH * 0.1); ctx.stroke(); }
      if (st === 'ruin') { // uništeno: rupe i perje (vrane) ili tragovi (vepar)
        ctx.fillStyle = 'rgba(40,22,8,.55)';
        for (const [ox, oy, r] of [[-10, -1, 5], [8, -3, 4], [1, 5, 6]]) { ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r / 2, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.drawImage(emo(p.r === 'v' ? '🐾' : p.r === 't' ? '🧊' : p.r === 's' ? '🦗' : p.r === 'n' ? '🐾' : p.r === 'o' ? '🌪️' : '🪶'), cx - 8, cy - 14, 16, 16);
        return;
      }
      if (st === 'empty') {
        if (sel && sel.w === 'p' && sel.i === o.i) diamond(cx, cy, 0.92, null, '#fff');
        return;
      }
      const it = F.ITEMS[p.c];
      if (st === 'grow') {
        const end = F.readyAt(p), pr = Math.max(0, Math.min(1, (now - p.t) / (end - p.t)));
        const s = 14 + 16 * pr;
        // nekoliko biljčica u redovima
        const e = pr < 0.25 ? '🌱' : it.e;
        for (const [ox, oy] of [[-9, -2], [9, -2], [0, 4]]) ctx.drawImage(emo(e), cx + ox - s / 2, cy + oy - s * 0.85, s, s);
        bar(cx, cy + 6, pr);
        if (p.w) ctx.drawImage(emo('💧'), cx - HW * 0.75, cy - 14, 12, 12);
        if (p.g) ctx.drawImage(emo('🧪'), cx + HW * 0.5, cy - 14, 12, 12);
        if (ro && !p.w && ro.left > 0) bubble(cx, cy - 10, '🚿', t);
      } else if (st === 'ready') {
        const b = Math.sin(t / 260 + o.i) * 1.5;
        for (const [ox, oy] of [[-10, -1], [10, -1], [0, 5]]) ctx.drawImage(emo(it.e), cx + ox - 15, cy + oy - 26 + b, 30, 30);
        if (Math.sin(t / 400 + o.i * 2) > 0.3) ctx.drawImage(emo('✨'), cx + 10, cy - 30, 14, 14);
      } else {
        for (const [ox, oy] of [[-9, -1], [9, -1], [0, 5]]) ctx.drawImage(emo('🥀'), cx + ox - 11, cy + oy - 20, 22, 22);
      }
    }
    function drawTree(o, t) {
      const tr = farm.trees[o.i], [cx, cy] = iso(o.x + 0.5, o.y + 0.5), now = nowFn();
      const T = F.TREES[tr.k], end = F.treeReady(tr), ok = now >= end;
      shadow(cx, cy, 20);
      const sway = Math.sin(t / 900 + o.x) * 1.2;
      if (tr.k === 'loza') {
        // loza na drvenoj odrini
        ctx.fillStyle = '#7a5532';
        ctx.fillRect(cx - 17, cy - 30, 3, 32); ctx.fillRect(cx + 14, cy - 30, 3, 32); ctx.fillRect(cx - 17, cy - 31, 34, 3);
        for (const [ox, oy, r] of [[-11, -30, 8], [-1, -33, 9], [10, -30, 8], [-6, -24, 7], [6, -24, 7]]) { ctx.fillStyle = '#4f8a2c'; ctx.beginPath(); ctx.arc(cx + ox + sway, cy + oy, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.arc(cx + ox - 2 + sway, cy + oy - 2, r / 2, 0, Math.PI * 2); ctx.fill(); }
      } else {
        ctx.fillStyle = tr.k === 'maslina' ? '#6e5a44' : '#6b4a2c';
        ctx.beginPath(); ctx.moveTo(cx - 3, cy + 2); ctx.quadraticCurveTo(cx - 5, cy - 14, cx - 1, cy - 24); ctx.lineTo(cx + 3, cy - 24); ctx.quadraticCurveTo(cx + 1, cy - 12, cx + 4, cy + 2); ctx.fill();
        const col = { maslina: ['#8b9b62', '#a4b27c'], limun: ['#3f7a35', '#5b9a46'], breskva: ['#4c7f36', '#6f9f4b'], tresnja: ['#2f6a35', '#4f8f47'], jabuka: ['#3a7a2e', '#5ba347'], kruska: ['#56802e', '#78a24a'] }[tr.k] || ['#356f31', '#4f8c3e'];
        const blobs = tr.k === 'maslina' ? [[-10, -30, 11], [8, -32, 12], [0, -40, 11], [-3, -27, 10]] : [[-9, -32, 12], [9, -32, 12], [0, -42, 13], [0, -28, 11]];
        for (const [ox, oy, r] of blobs) { ctx.fillStyle = col[0]; ctx.beginPath(); ctx.arc(cx + ox + sway, cy + oy, r, 0, Math.PI * 2); ctx.fill(); }
        for (const [ox, oy, r] of blobs) { ctx.fillStyle = col[1]; ctx.beginPath(); ctx.arc(cx + ox - 3 + sway, cy + oy - 3, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
      }
      const it = F.ITEMS[T.it].e;
      if (ok) {
        const b = Math.sin(t / 300 + o.i) * 1.5;
        for (const [ox, oy] of [[-10, -34], [8, -38], [0, -26]]) ctx.drawImage(emo(it), cx + ox - 8 + sway, cy + oy - 8 + b, 16, 16);
        if (Math.sin(t / 400 + o.i * 2) > 0.3) ctx.drawImage(emo('✨'), cx + 12, cy - 54, 14, 14);
      } else bar(cx, cy + 8, 1 - (end - now) / (T.h * F.H), '#ffd65a');
    }
    function fence(cx, cy) {
      const k = 0.86, pts = [[cx, cy - HH * k], [cx + HW * k, cy], [cx, cy + HH * k], [cx - HW * k, cy]];
      ctx.strokeStyle = '#8a6136'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % 4]; ctx.beginPath(); ctx.moveTo(a, b - 6); ctx.lineTo(c, d - 6); ctx.stroke(); }
      ctx.fillStyle = '#6f4b27';
      for (const [a, b] of pts) ctx.fillRect(a - 1.5, b - 10, 3, 10);
    }
    function drawPen(o, t) {
      const pn = farm.pens[o.i], [cx, cy] = iso(o.x + 0.5, o.y + 0.5), now = nowFn();
      const A = F.ANIMALS[pn.k];
      diamond(cx, cy, 0.86, pn.k === 'kosnica' ? '#a7c46a' : '#cfae6e');
      if (pn.k !== 'kosnica') {
        // malo sijena
        ctx.fillStyle = '#e8cf7a'; ctx.beginPath(); ctx.ellipse(cx + 12, cy + 3, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
        // stražnji dio ograde, životinja, prednji dio
        fence(cx, cy);
      }
      const walk = pn.k === 'kosnica' ? 0 : Math.sin(t / 1200 + o.i * 3) * 5;
      const hop = Math.abs(Math.sin(t / 220 + o.i)) * (pn.k === 'kokos' ? 2 : 1);
      if (pn.k === 'kosnica') {
        // drvena košnica i pčele
        ctx.fillStyle = '#c99a4f'; ctx.fillRect(cx - 9, cy - 22, 18, 20); ctx.fillStyle = '#a77a35'; ctx.fillRect(cx - 11, cy - 25, 22, 5); ctx.fillRect(cx - 9, cy - 12, 18, 2);
        ctx.fillStyle = '#3d2a14'; ctx.fillRect(cx - 2, cy - 6, 4, 3);
        for (let k = 0; k < 3; k++) { const a = t / 500 + k * 2.1; ctx.drawImage(emo('🐝'), cx + Math.cos(a) * 14 - 5, cy - 26 + Math.sin(a * 1.3) * 6 - 5, 10, 10); }
      } else {
        ctx.save(); ctx.translate(cx + walk, cy - 4 - hop); if (Math.cos(t / 1200 + o.i * 3) < 0) ctx.scale(-1, 1);
        const s = pn.k === 'kokos' ? 26 : 32;
        ctx.drawImage(emo(A.e), -s / 2, -s + 4, s, s); ctx.restore();
      }
      const end = F.penReady(pn);
      if (!end) bubble(cx, cy - 26, F.ITEMS[Object.keys(A.f)[0]].e, t);
      else if (now >= end) bubble(cx, cy - 26, F.ITEMS[A.it].e, t);
      else bar(cx, cy + 8, 1 - (end - now) / (A.m * F.MIN), '#ffd65a');
    }
    // izometrijska kućica: zidovi, krov, ikona
    function box(x, y, sw, sh, wall, roof, hgt, rh) {
      const [cx, cy] = iso(x + sw / 2, y + sh / 2), k = 0.84;
      const Lp = [cx - HW * sw * k, cy], Rp = [cx + HW * sw * k, cy], Bp = [cx, cy + HH * sh * k], Tp = [cx, cy - HH * sh * k];
      shadow(cx, cy + 4, HW * sw * 0.9);
      const up = p => [p[0], p[1] - hgt];
      const poly = (pts, c) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
      poly([Lp, Bp, up(Bp), up(Lp)], wall[0]);
      poly([Bp, Rp, up(Rp), up(Bp)], wall[1]);
      // kamenje u zidu
      ctx.strokeStyle = 'rgba(90,75,55,.18)'; ctx.lineWidth = 1;
      for (let r = 1; r < hgt / 7; r++) { ctx.beginPath(); ctx.moveTo(Lp[0], Lp[1] - r * 7); ctx.lineTo(Bp[0], Bp[1] - r * 7); ctx.lineTo(Rp[0], Rp[1] - r * 7); ctx.stroke(); }
      const apex = [cx, cy - hgt - rh];
      const o = 4; // strehe
      const L2 = [Lp[0] - o, Lp[1] - hgt + 1], R2 = [Rp[0] + o, Rp[1] - hgt + 1], B2 = [Bp[0], Bp[1] - hgt + o], T2 = [Tp[0], Tp[1] - hgt - o];
      poly([L2, T2, apex], roof[1]); poly([T2, R2, apex], roof[1]);
      poly([L2, B2, apex], roof[0]); poly([B2, R2, apex], roof[1]);
      ctx.strokeStyle = 'rgba(80,25,10,.25)';
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(L2[0] + (apex[0] - L2[0]) * i / 4, L2[1] + (apex[1] - L2[1]) * i / 4); ctx.lineTo(B2[0] + (apex[0] - B2[0]) * i / 4, B2[1] + (apex[1] - B2[1]) * i / 4); ctx.stroke(); }
      return { cx, cy, Lp, Rp, Bp, apex, hgt };
    }
    // v2.25.9 (Ivan): svaka radionica ima svoj oblik, boje, krov i znak da se lako raspoznaju
    const BLD_LOOK = {
      mlin:   { f: [0.45, 0.45, 1.1, 1.1], wall: ['#f6f1e6', '#dcd4c2'], roof: ['#5d5047', '#463b33'], h: 52, rh: 20 },  // visoka bijela kula, tamni šiljasti krov
      pekara: { f: [0, 0.1, 2, 1.8], wall: ['#f2c98a', '#d8a862'], roof: ['#e3793a', '#bd5b22'], h: 22, rh: 12 },        // niska oker kuća s krušnom peći i dimnjakom
      sirana: { f: [0.15, 0.15, 1.7, 1.7], wall: ['#ffffff', '#e1e7ee'], roof: ['#4b80b8', '#36649a'], h: 30, rh: 20 },   // bijela s plavim krovom, kante mlijeka
      konoba: { f: [0, 0, 2, 2], wall: ['#a8977a', '#8c7b60'], roof: ['#6e4229', '#55311d'], h: 20, rh: 8 },              // niska tamna kamena, plosnat krov, bačve
      uljara:  { f: [0.25, 0, 1.75, 2], wall: ['#e6dec8', '#cbc1a7'], roof: ['#7f8c48', '#636e35'], h: 28, rh: 15 },      // maslinasto zeleni krov, kameni žrvanj
      tkalja: { f: [0.1, 0.1, 1.8, 1.8], wall: ['#f4d4da', '#dbb3bb'], roof: ['#8e5cad', '#704392'], h: 32, rh: 22 },     // ružičasta s ljubičastim krovom, tkanine na konopu
      // v2.26: nove radionice za više razine
      slasticarna: { f: [0.15, 0.15, 1.7, 1.7], wall: ['#d9f2e6', '#b5dcc8'], roof: ['#f08aa8', '#d0678a'], h: 26, rh: 16 }, // metvica i ružičasti krov
      kuzina: { f: [0, 0, 2, 2], wall: ['#f5e2b0', '#dcc48c'], roof: ['#b0402c', '#8e2f1f'], h: 24, rh: 18 },             // žuta s tamnocrvenim krovom
      pecara: { f: [0.2, 0.2, 1.6, 1.6], wall: ['#bdb6a8', '#9f9789'], roof: ['#b87333', '#955a24'], h: 34, rh: 10 },      // kamena s bakrenim krovom
      sapunara: { f: [0.1, 0.1, 1.8, 1.8], wall: ['#e7e3f7', '#c9c2e6'], roof: ['#4aa3a0', '#357f7d'], h: 28, rh: 18 },    // lavanda zidovi, tirkizni krov
    };
    function barrel(x, y, s) {
      ctx.fillStyle = '#8a5530'; ctx.beginPath(); ctx.ellipse(x, y, 6 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a86a3d'; ctx.beginPath(); ctx.ellipse(x - 1.5 * s, y - 1 * s, 3 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3e2a18'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 3.5 * s); ctx.lineTo(x + 6 * s, y - 3.5 * s); ctx.moveTo(x - 6 * s, y + 3.5 * s); ctx.lineTo(x + 6 * s, y + 3.5 * s); ctx.stroke();
    }
    function drawBld(o, t) {
      const k = o.i, B = F.BUILDINGS[k], b = farm.bld[k], now = nowFn();
      const L = BLD_LOOK[k] || { f: [0, 0, 2, 2], wall: ['#eadfc6', '#cfc2a3'], roof: ['#c8553b', '#a3402b'], h: 30, rh: 22 };
      const busy = b && !b.br && b.q.length && now < b.q[b.q.length - 1].e;
      const [bcx, bcy] = iso(o.x + 1, o.y + 1);
      // stvari iza zgrade (crtaju se prije)
      const g = box(o.x + L.f[0], o.y + L.f[1], L.f[2], L.f[3], L.wall, L.roof, L.h, L.rh);
      // vrata (na desnom zidu); konoba ima velika lučna vrata
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2;
      const doorCol = k === 'sirana' ? '#36649a' : k === 'tkalja' ? '#704392' : k === 'uljara' ? '#55602c' : '#6b4a2c';
      ctx.fillStyle = doorCol;
      if (k === 'konoba') { ctx.beginPath(); ctx.moveTo(dx - 9, dy + 4.5); ctx.lineTo(dx + 9, dy - 4.5); ctx.lineTo(dx + 9, dy - 14); ctx.quadraticCurveTo(dx, dy - 24, dx - 9, dy - 5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#2a1a0e'; ctx.fillRect(dx - 0.6, dy - 18, 1.2, 18); }
      else { ctx.beginPath(); ctx.moveTo(dx - 5, dy + 2.5); ctx.lineTo(dx + 5, dy - 2.5); ctx.lineTo(dx + 5, dy - 18); ctx.lineTo(dx - 5, dy - 13); ctx.fill(); }
      // prozor sa škurama na lijevom zidu (osim konobe – ona je ukopana)
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      if (k !== 'konoba' && k !== 'pekara') {
        const wy = ly - g.hgt * 0.45;
        ctx.fillStyle = '#3d6f97'; ctx.beginPath(); ctx.moveTo(lx - 4, wy - 2); ctx.lineTo(lx + 4, wy + 2); ctx.lineTo(lx + 4, wy - 7); ctx.lineTo(lx - 4, wy - 11); ctx.fill();
        if (k !== 'mlin') { ctx.fillStyle = doorCol; ctx.fillRect(lx - 8, wy - 12, 3.5, 11); ctx.fillRect(lx + 4.5, wy - 8, 3.5, 11); }
      }
      // znak: obojena ploča s ikonom koja visi s nosača iznad vrata
      const sx = dx + 15, sy = dy - 22 - (k === 'mlin' ? 16 : 0);
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx - 8, sy - 10); ctx.lineTo(sx + 6, sy - 17); ctx.moveTo(sx - 1, sy - 13.5); ctx.lineTo(sx - 1, sy - 9); ctx.stroke();
      ctx.fillStyle = L.roof[0]; ctx.beginPath(); rrect(sx - 12, sy - 9, 22, 20, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,235,.95)'; ctx.beginPath(); rrect(sx - 10, sy - 7, 18, 16, 4); ctx.fill();
      ctx.drawImage(emo(B.e), sx - 9, sy - 7, 16, 16);
      const ix = lx, iy = ly - g.hgt / 2;
      // posebni dijelovi
      if (k === 'mlin') {
        const spin = busy ? t / 600 : 0.3;
        ctx.save(); ctx.translate(g.apex[0] - 2, g.apex[1] + 22); ctx.rotate(spin);
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#7a5532'; ctx.fillRect(0, -1.5, 32, 3); ctx.fillStyle = 'rgba(250,245,230,.95)'; ctx.fillRect(10, 1.5, 22, 8); ctx.strokeStyle = 'rgba(120,90,60,.5)'; ctx.lineWidth = 0.8; ctx.strokeRect(10, 1.5, 22, 8); }
        ctx.restore();
        ctx.fillStyle = '#5a3f22'; ctx.beginPath(); ctx.arc(g.apex[0] - 2, g.apex[1] + 22, 3.5, 0, Math.PI * 2); ctx.fill();
        // vreće brašna
        for (const [ox, oy] of [[-34, 6], [-26, 10]]) { ctx.fillStyle = '#efe4c8'; ctx.beginPath(); ctx.ellipse(bcx + ox, bcy + oy - 5, 6, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c9b88f'; ctx.fillRect(bcx + ox - 3, bcy + oy - 13, 6, 2); }
      } else if (k === 'pekara') {
        // dimnjak od cigle
        const cx0 = g.apex[0] + 12, cy0 = g.apex[1] + 6;
        ctx.fillStyle = '#9c4a2e'; ctx.fillRect(cx0, cy0 - 14, 9, 22); ctx.fillStyle = '#7a3620'; ctx.fillRect(cx0 - 1.5, cy0 - 16, 12, 4);
        // krušna peć (kupola) ispred lijevo
        const px = bcx - 30, py = bcy + 6;
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(px, py + 2, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c47a4e'; ctx.beginPath(); ctx.ellipse(px, py, 15, 6, 0, 0, Math.PI); ctx.ellipse(px, py, 15, 17, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.ellipse(px - 5, py - 9, 5, 6, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = busy ? `rgba(255,${140 + Math.round(Math.sin(t / 150) * 30)},40,1)` : '#3a2214';
        ctx.beginPath(); ctx.ellipse(px + 3, py - 2, 6, 3, 0, Math.PI, 0); ctx.lineTo(px + 9, py + 1); ctx.lineTo(px - 3, py + 1); ctx.fill();
        if (busy) for (let i = 0; i < 3; i++) { const p = ((t / 1600) + i / 3) % 1; ctx.fillStyle = `rgba(235,235,235,${0.55 * (1 - p)})`; ctx.beginPath(); ctx.arc(cx0 + 4 + p * 6, cy0 - 18 - p * 22, 4 + p * 5, 0, Math.PI * 2); ctx.fill(); }
      } else if (k === 'sirana') {
        // kante za mlijeko lijevo
        for (const [ox, oy] of [[-36, 6], [-28, 11]]) { const x = bcx + ox, y = bcy + oy; ctx.fillStyle = '#b9c2cc'; ctx.fillRect(x - 5, y - 14, 10, 14); ctx.beginPath(); ctx.ellipse(x, y, 5, 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#d9e0e7'; ctx.fillRect(x - 3, y - 18, 6, 5); ctx.fillStyle = '#8e99a5'; ctx.beginPath(); ctx.ellipse(x, y - 18, 3.5, 1.4, 0, 0, Math.PI * 2); ctx.fill(); }
        // kolut sira na stolčiću
        ctx.fillStyle = '#e8b92f'; ctx.beginPath(); ctx.ellipse(bcx + 30, bcy + 8, 7, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(bcx + 23, bcy + 3, 14, 5); ctx.fillStyle = '#f7d75a'; ctx.beginPath(); ctx.ellipse(bcx + 30, bcy + 3, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
      } else if (k === 'konoba') {
        // bačve ispred lijevo i fenjer
        barrel(bcx - 32, bcy + 4, 1); barrel(bcx - 20, bcy + 10, 1); barrel(bcx - 26, bcy - 6, 0.9);
        ctx.fillStyle = '#2b2b2b'; ctx.fillRect(dx - 15, dy - 17, 4, 6);
        ctx.fillStyle = 'rgba(255,200,90,.9)'; ctx.fillRect(dx - 14, dy - 16, 2, 4);
      } else if (k === 'uljara') {
        // kameni žrvanj (mlinski kamen) lijevo, okreće se dok radi
        const mx = bcx - 36, my = bcy + 4;
        ctx.fillStyle = '#8f8a80'; ctx.beginPath(); ctx.ellipse(mx, my + 2, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a7a297'; ctx.beginPath(); ctx.ellipse(mx, my - 1, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
        const a = busy ? t / 900 : 0.6;
        ctx.save(); ctx.translate(mx, my - 2); ctx.fillStyle = '#c8c3b8'; ctx.strokeStyle = '#6f6a60'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * 6, -8 + Math.sin(a) * 1.5, 5, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 12, -6 - Math.sin(a) * 3); ctx.lineTo(Math.cos(a) * 12, -10 + Math.sin(a) * 3); ctx.stroke(); ctx.restore();
        // amfora
        ctx.fillStyle = '#b5683e'; ctx.beginPath(); ctx.ellipse(bcx + 30, bcy + 4, 5, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(bcx + 28, bcy - 8, 4, 6);
      } else if (k === 'tkalja') {
        // klupka vune ispred
        for (const [ox, oy, c] of [[24, 24, '#e64b6b'], [32, 20, '#3fa7d6'], [27, 17, '#f5c542']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bcx + ox, bcy + oy - 4, 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(bcx + ox, bcy + oy - 4, 3, 0.3, 2.6); ctx.stroke(); }
        { // konop s tkaninama ispred lijevo
          const x0 = bcx - 56, y0 = bcy - 18, x1 = bcx - 22, y1 = bcy + 2;
          ctx.fillStyle = '#7a5532'; ctx.fillRect(x0 - 1, y0, 2.5, 30); ctx.fillRect(x1 - 1, y1, 2.5, 26);
          ctx.strokeStyle = '#eee'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y0 + 2); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 8, x1, y1 + 2); ctx.stroke();
          const cols = ['#e64b6b', '#3fa7d6', '#f5c542', '#62b357'];
          for (let i = 0; i < 4; i++) { const u = (i + 0.7) / 4.6, px = x0 + (x1 - x0) * u, py = y0 + 2 + (y1 - y0) * u + Math.sin(u * Math.PI) * 6, fl = Math.sin(t / 500 + i) * 1.5; ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py); ctx.lineTo(px + 4 + fl, py + 12); ctx.lineTo(px - 4 + fl, py + 12); ctx.fill(); }
        }
      }
      if (k === 'pecara') {
        // bakreni kotao za pečenje rakije, lijevo
        const px = bcx - 34, py = bcy + 6;
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(px, py + 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c47a3a'; ctx.beginPath(); ctx.ellipse(px, py - 8, 10, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e09a55'; ctx.beginPath(); ctx.ellipse(px - 3, py - 11, 3.5, 4, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#a5612b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px, py - 18); ctx.quadraticCurveTo(px + 4, py - 28, px + 16, py - 20); ctx.stroke();
        if (busy) ctx.fillStyle = `rgba(255,${130 + Math.round(Math.sin(t / 150) * 30)},40,.9)`, ctx.fillRect(px - 6, py - 1, 12, 3);
      } else if (k === 'sapunara') {
        // složeni sapuni, desno naprijed
        for (const [ox, oy, c] of [[24, 20, '#b9a6e3'], [32, 16, '#9fd6c8'], [28, 12, '#f2e3a0']]) { ctx.fillStyle = c; ctx.fillRect(bcx + ox - 5, bcy + oy - 4, 10, 5); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(bcx + ox - 5, bcy + oy - 4, 10, 1.5); }
      } else if (k === 'slasticarna') {
        // tenda na pruge iznad vrata
        for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#f08aa8'; ctx.beginPath(); ctx.moveTo(dx - 10 + i * 5, dy - 20 + i * -2.5 + 5); ctx.lineTo(dx - 5 + i * 5, dy - 22.5 + i * -2.5 + 5); ctx.lineTo(dx - 5 + i * 5, dy - 16.5 + i * -2.5 + 5); ctx.lineTo(dx - 10 + i * 5, dy - 14 + i * -2.5 + 5); ctx.fill(); }
      } else if (k === 'kuzina') {
        // stol s loncem ispred
        ctx.fillStyle = '#7a5532'; ctx.fillRect(bcx - 38, bcy + 2, 18, 3); ctx.fillRect(bcx - 36, bcy + 5, 2, 7); ctx.fillRect(bcx - 24, bcy + 5, 2, 7);
        ctx.fillStyle = '#3d3d3d'; ctx.beginPath(); ctx.ellipse(bcx - 29, bcy - 2, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
        if (busy) for (let i = 0; i < 2; i++) { const p = ((t / 1400) + i / 2) % 1; ctx.fillStyle = `rgba(245,245,245,${0.5 * (1 - p)})`; ctx.beginPath(); ctx.arc(bcx - 29 + p * 4, bcy - 8 - p * 14, 2.5 + p * 3, 0, Math.PI * 2); ctx.fill(); }
      }
      if (busy && k !== 'mlin' && k !== 'pekara') {
        // dim iz dimnjaka dok radi
        for (let i = 0; i < 3; i++) { const p = ((t / 1600) + i / 3) % 1; ctx.fillStyle = `rgba(240,240,240,${0.55 * (1 - p)})`; ctx.beginPath(); ctx.arc(g.apex[0] + 8 + p * 6, g.apex[1] - 4 - p * 22, 4 + p * 5, 0, Math.PI * 2); ctx.fill(); }
      }
      const upg = (farm.ups || []).find(x => x.k === 'b:' + k);
      if (upg) { // 👷 nadogradnja: skela uz zid i majstor
        ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(g.Lp[0] - 4, g.Lp[1] + 2); ctx.lineTo(g.Lp[0] - 4, g.Lp[1] - g.hgt - 6); ctx.moveTo(g.Lp[0] + 10, g.Lp[1] + 9); ctx.lineTo(g.Lp[0] + 10, g.Lp[1] - g.hgt); ctx.moveTo(g.Lp[0] - 4, g.Lp[1] - g.hgt / 2); ctx.lineTo(g.Lp[0] + 10, g.Lp[1] - g.hgt / 2 + 7); ctx.stroke();
        ctx.drawImage(emo('👷'), g.Lp[0] - 6, g.Lp[1] - g.hgt / 2 - 18, 16, 16);
      }
      if (b && b.l > 1) { ctx.fillStyle = 'rgba(40,30,10,.7)'; ctx.beginPath(); rrect(g.cx - 14, g.cy + 18, 28, 12, 6); ctx.fill(); ctx.fillStyle = '#ffd65a'; ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★' + b.l, g.cx, g.cy + 27); }
      if (b && b.br) { // oštećeno u oluji: pukotine, razbijen crijep i čekić
        ctx.strokeStyle = 'rgba(50,30,15,.75)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ix + 14, iy - 10); ctx.lineTo(ix + 19, iy - 2); ctx.lineTo(ix + 15, iy + 5); ctx.lineTo(ix + 21, iy + 13); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(dx + 12, dy - 26); ctx.lineTo(dx + 16, dy - 18); ctx.lineTo(dx + 12, dy - 12); ctx.stroke();
        ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.moveTo(g.apex[0] - 6, g.apex[1] + 10); ctx.lineTo(g.apex[0] + 6, g.apex[1] + 13); ctx.lineTo(g.apex[0] + 1, g.apex[1] + 22); ctx.closePath(); ctx.fill();
        if (!ro) bubble(g.cx, g.apex[1] + 4, '🔨', t);
      } else if (b) {
        const done = b.q.filter(j => now >= j.e);
        if (done.length && !ro) bubble(g.cx, g.apex[1] + 4, F.ITEMS[done[0].r].e, t);
        else if (b.q.length) { const j = b.q[0], R = F.RECIPES[j.r]; bar(g.cx, g.cy + 14, 1 - (j.e - now) / (R.m * F.MIN * F.bSpeed(b)), '#ffd65a'); }
      }
    }
    // kuća raste s nadogradnjom (prijedlog #37): 0 kamena kuća, 1 + konoba i cvijeće, 2 kat više, 3 kaštel s kulom i zastavom
    function drawHouse(o, t) {
      const hl = (farm && farm.hl) || 0;
      const hgt = hl >= 2 ? 54 : 34;
      let tower = null;
      if (hl >= 3) tower = box(o.x - 0.1, o.y - 0.1, 0.8, 0.8, ['#d9cba8', '#c1b28c'], ['#8f8169', '#7a6d57'], hgt + 34, 4); // kula iza kuće
      const g = box(o.x, o.y, 2, 2, hl >= 3 ? ['#efe2c2', '#d6c7a2'] : ['#f1e8d4', '#d9ccb0'], ['#c8553b', '#a3402b'], hgt, 24);
      const win = (px, py) => { ctx.fillStyle = '#3d6f97'; ctx.beginPath(); ctx.moveTo(px - 4, py + 2); ctx.lineTo(px + 4, py - 2); ctx.lineTo(px + 4, py - 11); ctx.lineTo(px - 4, py - 7); ctx.fill(); };
      const shut = (lx, ly) => { ctx.fillStyle = '#4e86b0'; ctx.beginPath(); ctx.moveTo(lx - 12, ly - 16); ctx.lineTo(lx - 4, ly - 12); ctx.lineTo(lx - 4, ly - 22); ctx.lineTo(lx - 12, ly - 26); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx + 4, ly - 12); ctx.lineTo(lx + 12, ly - 8); ctx.lineTo(lx + 12, ly - 18); ctx.lineTo(lx + 4, ly - 22); ctx.fill(); };
      const flowers = (lx, ly) => { const cols = ['#ff6b8a', '#ffd34e', '#ff8c42']; ctx.fillStyle = '#8a5a35'; ctx.fillRect(lx - 13, ly - 12, 26, 4); for (let i = 0; i < 6; i++) { ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.arc(lx - 11 + i * 4.4, ly - 13 + (i % 2), 2, 0, Math.PI * 2); ctx.fill(); } };
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      shut(lx, ly); if (hl >= 1) flowers(lx, ly + 2);
      if (hl >= 2) { shut(lx, ly - 22); if (hl >= 1) flowers(lx, ly - 20); }
      const rx = (g.Bp[0] + g.Rp[0]) / 2, ry = (g.Bp[1] + g.Rp[1]) / 2;
      ctx.fillStyle = '#6b4a2c'; ctx.beginPath(); ctx.moveTo(rx - 5, ry + 2.5); ctx.lineTo(rx + 5, ry - 2.5); ctx.lineTo(rx + 5, ry - 20); ctx.lineTo(rx - 5, ry - 15); ctx.fill();
      win(rx + 15, ry - 9); win(rx - 15, ry - 1);
      if (hl >= 2) { win(rx + 15, ry - 31); win(rx - 15, ry - 23); win(rx, ry - 27); }
      ctx.fillStyle = '#b8aa8c'; ctx.fillRect(g.apex[0] + 10, g.apex[1] + 6, 7, 14);
      if (hl >= 1) { // konoba: niži kameni dodatak sprijeda lijevo, s vratima i bačvom
        const kb = box(o.x - 0.1, o.y + 1.15, 0.85, 0.85, ['#d8cdb3', '#c2b597'], ['#b9533a', '#97402b'], 16, 9);
        const dx = (kb.Lp[0] + kb.Bp[0]) / 2, dy = (kb.Lp[1] + kb.Bp[1]) / 2;
        ctx.fillStyle = '#5a3d22'; ctx.beginPath(); ctx.moveTo(dx - 5, dy - 2); ctx.lineTo(dx + 3, dy + 2); ctx.lineTo(dx + 3, dy - 11); ctx.lineTo(dx - 5, dy - 15); ctx.fill();
        ctx.fillStyle = '#8a5a35'; ctx.beginPath(); ctx.ellipse(kb.Lp[0] - 2, kb.Lp[1] - 4, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(kb.Lp[0] - 7, kb.Lp[1] - 6); ctx.lineTo(kb.Lp[0] + 3, kb.Lp[1] - 6); ctx.moveTo(kb.Lp[0] - 7, kb.Lp[1] - 2); ctx.lineTo(kb.Lp[0] + 3, kb.Lp[1] - 2); ctx.stroke();
      }
      if (hl >= 3) { // kula na stražnjem kutu i zastava koja se vije
        const k = tower;
        const fx = k.apex[0], fy = k.apex[1];
        ctx.strokeStyle = '#4a3b28'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 26); ctx.stroke();
        const wv = Math.sin((t || 0) / 300) * 2;
        ctx.fillStyle = '#d6332f'; ctx.beginPath(); ctx.moveTo(fx, fy - 26); ctx.quadraticCurveTo(fx + 9, fy - 24 + wv, fx + 18, fy - 22); ctx.lineTo(fx, fy - 16); ctx.fill();
        ctx.fillStyle = '#3d6f97'; ctx.fillRect(k.Lp[0] + 8, k.Lp[1] - hgt - 20, 4, 8);
      }
    }
    // 📦 skladište (v2.32): kamena zgrada s velikim vratima i sanducima; raste s razinom
    function drawSkl(o, t) {
      const l = farm.skl || 0, u = (farm.ups || []).find(x => x.k === 's'), now = nowFn();
      if (!l) { // gradi se: temelji i skela
        const [cx, cy] = iso(o.x + 1, o.y + 1);
        diamond(cx, cy, 2, 'rgba(160,140,110,.8)', 'rgba(90,70,40,.6)');
        ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 2;
        for (const dx of [-30, 0, 30]) { ctx.beginPath(); ctx.moveTo(cx + dx, cy + 8 - Math.abs(dx) / 3); ctx.lineTo(cx + dx, cy - 34 - Math.abs(dx) / 3); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(cx - 30, cy - 20); ctx.lineTo(cx + 30, cy - 20); ctx.moveTo(cx - 30, cy - 4); ctx.lineTo(cx + 30, cy - 4); ctx.stroke();
        if (u) bar(cx, cy + 14, 1 - (u.e - now) / Math.max(1, u.e - (u.s || u.e - 60e3)), '#7fb04a');
        if (!ro) bubble(cx, cy - 46, '👷', t);
        return;
      }
      const g = box(o.x + 0.05, o.y + 0.05, 1.9, 1.9, ['#cbbf9f', '#b1a380'], ['#6f7d86', '#57636b'], 22 + l * 5, 10 + l * 2);
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2;
      ctx.fillStyle = '#5e3f22'; ctx.beginPath(); ctx.moveTo(dx - 11, dy + 5.5); ctx.lineTo(dx + 11, dy - 5.5); ctx.lineTo(dx + 11, dy - 24); ctx.lineTo(dx - 11, dy - 13); ctx.fill();
      ctx.strokeStyle = '#3e2a18'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx, dy - 18.5); ctx.stroke();
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      ctx.drawImage(emo('📦'), lx - 9, ly - g.hgt * 0.6, 18, 18);
      const [bcx, bcy] = iso(o.x + 1, o.y + 1);
      for (let i = 0; i < Math.min(4, l); i++) { const x0 = bcx + 26 + (i % 2) * 9, y0 = bcy + 10 - Math.floor(i / 2) * 8 + (i % 2) * 4; ctx.fillStyle = '#b07a43'; ctx.fillRect(x0 - 5, y0 - 8, 10, 8); ctx.strokeStyle = '#7a5230'; ctx.strokeRect(x0 - 5, y0 - 8, 10, 8); }
      if (u) { bar(g.cx, g.cy + 14, 1 - (u.e - now) / Math.max(1, u.e - (u.s || u.e - 60e3)), '#7fb04a'); if (!ro) bubble(g.cx, g.apex[1] + 4, '👷', t); }
    }
    // ---------- ⚔️ v2.40: tvrđava, obrane i bitka ----------
    let bat = null; // { res, t0, onEnd, idx: { 'x,y': i }, ended }
    const RT = 800;  // trajanje jednog kruga bitke (ms)
    const batR = () => bat ? Math.min(bat.res.rounds.length - 1, (performance.now() - bat.t0) / RT) : 0;
    /** koliko je ostalo od zgrade (1 = cijela, 0 = srušena) ili null ako nema bitke */
    function batHp(x, y) {
      if (!bat) return null;
      const i = bat.idx[x + ',' + y]; if (i == null) return null;
      const R = bat.res.rounds, r = batR(), k = Math.floor(r), p = r - k, a = R[k].d[i], b = (R[k + 1] || R[k]).d[i];
      return a + (b - a) * Math.min(1, p * 1.4);
    }
    function rubble(o, t) {
      const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2);
      diamond(cx, cy, o.sw * 0.8, 'rgba(110,100,85,.75)', 'rgba(60,50,40,.5)');
      ctx.fillStyle = '#8d8576';
      for (let i = 0; i < 5 * o.sw; i++) { const h = hash(o.x * 7 + i, o.y * 3 + i); ctx.beginPath(); ctx.ellipse(cx + (h - 0.5) * 30 * o.sw, cy + (hash(i, o.x) - 0.5) * 12 * o.sw, 3 + h * 4, 2 + h * 2, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t / 400 + o.x); ctx.drawImage(emo('💨'), cx - 10, cy - 30 - (t / 60 % 10), 20, 20); ctx.globalAlpha = 1;
    }
    function hpBar(o, v) { if (v == null || v >= 1) return; const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2); bar(cx, cy - (o.sw > 1 ? 70 : 46), v, v > 0.5 ? '#7fd14a' : v > 0.25 ? '#ffc93c' : '#ff5a3c'); }
    // 🏯 tvrđava: kamena utvrda sa zupcima; viša razina = viša, kule na uglovima, zastava
    function drawTvr(o, t) {
      const V = farm.vb || { l: 1 }, l = V.l || 1, v = batHp(o.x, o.y);
      if (v === 0) return rubble(o, t);
      const hgt = 26 + l * 6;
      const g = box(o.x + 0.15, o.y + 0.15, 1.7, 1.7, ['#b9ae95', '#9d927a'], ['#6d665a', '#5a544a'], hgt, 2);
      // zupci po gornjem rubu
      ctx.fillStyle = '#cfc5ad';
      const edge = (A, B) => { for (let i = 0; i <= 6; i++) { if (i % 2) continue; const px = A[0] + (B[0] - A[0]) * i / 6, py = A[1] + (B[1] - A[1]) * i / 6 - hgt; ctx.fillRect(px - 3, py - 7, 6, 7); } };
      edge(g.Lp, g.Bp); edge(g.Bp, g.Rp);
      // vrata
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2;
      ctx.fillStyle = '#4a321c'; ctx.beginPath(); ctx.moveTo(dx - 7, dy + 3.5); ctx.lineTo(dx + 7, dy - 3.5); ctx.lineTo(dx + 7, dy - 18); ctx.quadraticCurveTo(dx, dy - 26, dx - 7, dy - 11); ctx.closePath(); ctx.fill();
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      ctx.fillStyle = '#2e2a24'; ctx.fillRect(lx - 2, ly - hgt * 0.7, 4, 9); ctx.fillRect(lx - 12, ly - hgt * 0.6, 3, 7); ctx.fillRect(lx + 9, ly - hgt * 0.75, 3, 7);
      // kule na uglovima (od razine 2), središnja kula (od 4)
      if (l >= 2) for (const [ux, uy] of [[o.x - 0.05, o.y + 1.45], [o.x + 1.45, o.y - 0.05]]) {
        const k = box(ux, uy, 0.6, 0.6, ['#c4b99f', '#a89d84'], ['#7a3f2c', '#5e2f20'], hgt + 12, 12);
        void k;
      }
      let top = g.apex;
      if (l >= 4) { const k = box(o.x + 0.65, o.y + 0.65, 0.7, 0.7, ['#d0c6ad', '#b3a88f'], ['#7a3f2c', '#5e2f20'], hgt + 26 + (l - 4) * 10, 14); top = k.apex; }
      // zastava
      const fx = top[0], fy = top[1];
      ctx.strokeStyle = '#3d2f1e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 24); ctx.stroke();
      const wv = Math.sin((t || 0) / 280) * 2.5;
      ctx.fillStyle = ro && ro.scout ? '#222' : '#c62f2b'; ctx.beginPath(); ctx.moveTo(fx, fy - 24); ctx.quadraticCurveTo(fx + 9, fy - 22 + wv, fx + 18, fy - 20); ctx.lineTo(fx, fy - 13); ctx.fill();
      if (ro && ro.scout) ctx.drawImage(emo('☠️'), fx + 3, fy - 24, 10, 10);
      if (!ro && V.sh > nowFn() && !bat) { ctx.globalAlpha = 0.18 + 0.06 * Math.sin(t / 500); ctx.fillStyle = '#7fc8ff'; ctx.beginPath(); ctx.ellipse(g.cx, g.cy - hgt / 2, HW * 2, hgt + 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      if (!ro && (V.q || []).length && !bat) bubble(g.cx, top[1] - 18, '🪖', t);
      hpBar(o, v);
    }
    function drawDef(o, t) {
      const q = farm.vb && farm.vb.o[o.i]; if (!q) return;
      const k = q[0], D = F.DEF[k], l = q[3] || 1, v = batHp(o.x, o.y);
      if (!D) return;
      if (D.trap) { if (ro && !bat) return; if (v === 0) { const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.drawImage(emo('💥'), cx - 10, cy - 18, 20, 20); return; } const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.fillStyle = 'rgba(40,30,20,.55)'; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx - 10, cy + i * 3); ctx.lineTo(cx + 10, cy - i * 3); ctx.stroke(); } return; }
      if (v === 0) return rubble(o, t);
      if (D.wall) {
        drawWall(o, l, t);
      } else if (k === 'kula' || k === 'ulje') {
        const g = box(o.x + 0.2, o.y + 0.2, 0.6, 0.6, k === 'ulje' ? ['#bfae94', '#a39276'] : ['#d6ccb4', '#bab097'], ['#7a3f2c', '#5e2f20'], 34 + l * 4, 12);
        ctx.fillStyle = '#2e2a24'; ctx.fillRect(g.cx - 2, g.cy - g.hgt * 0.7, 4, 7);
        if (k === 'ulje') ctx.drawImage(emo('🔥'), g.apex[0] - 8, g.apex[1] - 12 + Math.sin(t / 200) * 1.5, 16, 16);
        else ctx.drawImage(emo('🏹'), g.apex[0] + 2, g.apex[1] + 6, 11, 11);
      } else {
        // top i katapult: kamena platforma i oružje na njoj
        const g = box(o.x + 0.1, o.y + 0.1, 0.8, 0.8, ['#b0a68f', '#958b75'], ['#c9bfa8', '#b8ae97'], 8, 1);
        if (k === 'top') {
          ctx.fillStyle = '#2b2b2f'; ctx.save(); ctx.translate(g.cx, g.cy - 14); ctx.rotate(-0.35); ctx.fillRect(-4, -4, 20, 8); ctx.restore();
          ctx.fillStyle = '#5a3d22'; ctx.beginPath(); ctx.arc(g.cx - 3, g.cy - 9, 5, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.strokeStyle = '#6e4a28'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.cx - 10, g.cy - 8); ctx.lineTo(g.cx + 10, g.cy - 8); ctx.stroke();
          const sw = Math.sin(t / 600) * 0.2; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(g.cx, g.cy - 8); ctx.lineTo(g.cx - 14 + sw * 10, g.cy - 30); ctx.stroke();
          ctx.drawImage(emo('🪨'), g.cx - 20 + sw * 10, g.cy - 38, 12, 12);
        }
      }
      if (l > 1 && !bat && !D.wall) { const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); rrect(cx + 8, cy - 4, 14, 11, 4); ctx.fill(); ctx.fillStyle = '#ffd65a'; ctx.font = 'bold 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★' + l, cx + 15, cy + 4); }
      hpBar(o, v);
    }
    // 🧱 v2.42: zidine se spajaju sa susjednim zidinama u neprekinut zid
    let wallSet = null, wallKey = '';
    function wallsOf() {
      const o = (farm.vb && farm.vb.o) || [], key = o.length + ':' + o.map(q => q[0] === 'zid' ? q[1] + ',' + q[2] : '').join(';');
      if (key !== wallKey) { wallKey = key; wallSet = new Set(o.filter(q => q[0] === 'zid').map(q => q[1] + ',' + q[2])); }
      return wallSet;
    }
    // 🧱 v2.48.2 (Ivan): svaka razina zidina izgleda drukčije, da se vidi koje su jače
    //   1 drvena palisada · 2 suhozid · 3 klesani kamen sa zupcima · 4 tamni bedem s puškarnicama · 5 utvrda sa zlatnim rubom i zastavicama
    const WALL_LOOK = [null,
      { face: '#8a6238', side: '#a87b4a', top: '#c79a63', line: 'rgba(50,30,10,.45)', wood: 1 },
      { face: '#b3a88f', side: '#c8bea6', top: '#ddd4bf', line: 'rgba(70,60,40,.4)', rough: 1 },
      { face: '#8f8674', side: '#a9a08c', top: '#d8cfba', line: 'rgba(60,50,35,.35)', cren: 1 },
      { face: '#5f5a52', side: '#777166', top: '#a59e90', line: 'rgba(25,22,18,.45)', cren: 1, slit: 1 },
      { face: '#4c5466', side: '#636c80', top: '#c9a646', line: 'rgba(20,22,30,.5)', cren: 1, slit: 1, flag: 1 },
    ];
    function wallSeg(u1, v1, u2, v2, h, l) {
      const L = WALL_LOOK[Math.max(1, Math.min(5, l))], [a, b] = iso(u1, v1), [c, d] = iso(u2, v2);
      ctx.fillStyle = L.face;
      ctx.beginPath(); ctx.moveTo(a, b + 2); ctx.lineTo(c, d + 2); ctx.lineTo(c, d + 2 - h); ctx.lineTo(a, b + 2 - h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = L.line; ctx.lineWidth = 0.8;
      if (L.wood) { // okomiti kolci sa šiljcima
        for (let i = 0; i <= 4; i++) { const x = a + (c - a) * i / 4, y = b + (d - b) * i / 4; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y + 2 - h); ctx.stroke(); }
        ctx.fillStyle = L.top;
        for (let i = 0; i < 4; i++) { const x0 = a + (c - a) * i / 4, y0 = b + (d - b) * i / 4 - h + 2, x1 = a + (c - a) * (i + 1) / 4, y1 = b + (d - b) * (i + 1) / 4 - h + 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo((x0 + x1) / 2, (y0 + y1) / 2 - 5); ctx.lineTo(x1, y1); ctx.closePath(); ctx.fill(); }
        return;
      }
      for (let r = 1; r < h / 4; r++) { ctx.beginPath(); ctx.moveTo(a, b + 2 - r * 4); ctx.lineTo(c, d + 2 - r * 4); ctx.stroke(); }
      if (L.rough) { ctx.fillStyle = 'rgba(80,70,50,.25)'; for (let i = 1; i < 4; i++) { const x = a + (c - a) * i / 4, y = b + (d - b) * i / 4; ctx.beginPath(); ctx.ellipse(x, y - h / 2 + (i % 2) * 3, 2.5, 1.6, 0, 0, Math.PI * 2); ctx.fill(); } }
      if (L.slit) { ctx.fillStyle = '#1d1a16'; const x = (a + c) / 2, y = (b + d) / 2; ctx.fillRect(x - 1, y - h * 0.65, 2, 5); }
      ctx.strokeStyle = L.top; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a, b - h); ctx.lineTo(c, d - h); ctx.stroke(); ctx.lineCap = 'butt';
      if (L.cren) { ctx.fillStyle = L.top; for (const k of [0.25, 0.75]) { const x = a + (c - a) * k, y = b + (d - b) * k - h; ctx.fillRect(x - 2.5, y - 6, 5, 5); } }
    }
    function drawWall(o, l, t) {
      l = Math.max(1, Math.min(5, l));
      const W = wallsOf(), L = WALL_LOOK[l], h = 10 + l * 3, cx = o.x + 0.5, cy = o.y + 0.5;
      const alive = (x, y) => W.has(x + ',' + y) && batHp(x, y) !== 0;
      // spojevi prema susjedima straga (lijevo i gore) crtaju se prvi, da ih stup prekrije
      if (alive(o.x - 1, o.y)) wallSeg(cx - 0.5, cy, cx, cy, h, l);
      if (alive(o.x, o.y - 1)) wallSeg(cx, cy - 0.5, cx, cy, h, l);
      if (alive(o.x + 1, o.y)) wallSeg(cx, cy, cx + 0.5, cy, h, l);
      if (alive(o.x, o.y + 1)) wallSeg(cx, cy, cx, cy + 0.5, h, l);
      const [px, py] = iso(cx, cy), r = l >= 4 ? 8 : 7;
      if (L.wood) { // debeli kolac
        ctx.fillStyle = L.face; ctx.fillRect(px - 4, py - h - 2, 8, h + 4);
        ctx.fillStyle = L.side; ctx.fillRect(px - 4, py - h - 2, 4, h + 4);
        ctx.fillStyle = L.top; ctx.beginPath(); ctx.moveTo(px - 4, py - h - 2); ctx.lineTo(px, py - h - 10); ctx.lineTo(px + 4, py - h - 2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#3e2a14'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px - 4, py - h * 0.45); ctx.lineTo(px + 4, py - h * 0.45); ctx.stroke();
        return;
      }
      const ph = h + (l >= 4 ? 4 : 0);
      ctx.fillStyle = L.face; ctx.fillRect(px - r, py - ph - 4, r * 2, ph + 6);
      ctx.fillStyle = L.side; ctx.fillRect(px - r, py - ph - 4, r, ph + 6);
      if (l >= 3) { ctx.strokeStyle = L.line; ctx.lineWidth = 0.8; for (let y = py - 2; y > py - ph; y -= 4) { ctx.beginPath(); ctx.moveTo(px - r, y); ctx.lineTo(px + r, y); ctx.stroke(); } }
      ctx.fillStyle = L.top; ctx.beginPath(); ctx.ellipse(px, py - ph - 4, r, r / 2, 0, 0, Math.PI * 2); ctx.fill();
      if (L.cren) { ctx.fillStyle = L.top; ctx.fillRect(px - r, py - ph - 10, 4, 6); ctx.fillRect(px - 2, py - ph - 11, 4, 6); ctx.fillRect(px + r - 4, py - ph - 10, 4, 6); }
      if (L.slit) { ctx.fillStyle = '#1d1a16'; ctx.fillRect(px - 1, py - ph * 0.6, 2, 6); }
      if (L.flag && ((o.x * 7 + o.y * 3) % 3 === 0)) { // zastavica na svakom trećem stupu
        const fx = px, fy = py - ph - 11, wv = Math.sin((t || 0) / 300 + o.x) * 1.5;
        ctx.strokeStyle = '#3d2f1e'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 13); ctx.stroke();
        ctx.fillStyle = '#c62f2b'; ctx.beginPath(); ctx.moveTo(fx, fy - 13); ctx.lineTo(fx + 9, fy - 10 + wv); ctx.lineTo(fx, fy - 7); ctx.closePath(); ctx.fill();
      }
    }
    // 🪖 vojarne (v2.42): svaka vrsta vojnika ima svoju zgradu
    const VOJ_LOOK = {
      seljak: { wall: ['#c9a777', '#ad8b5b'], roof: ['#8a6a3e', '#6f5330'], h: 18, rh: 16 },
      strijelac: { wall: ['#d8cdb3', '#bdb196'], roof: ['#2f6a3f', '#245332'], h: 22, rh: 12 },
      uskok: { wall: ['#b9ae95', '#9d927a'], roof: ['#8e2f1f', '#6e2318'], h: 34, rh: 18 },
      konjanik: { wall: ['#a8835a', '#8c6a45'], roof: ['#c8553b', '#a3402b'], h: 20, rh: 10 },
      topnik: { wall: ['#8d8576', '#736c5f'], roof: ['#3d3a36', '#2b2926'], h: 24, rh: 6 },
      galija: { wall: ['#c7b28d', '#ab9670'], roof: ['#2f6fa0', '#245a84'], h: 20, rh: 14 },
      himars: { wall: ['#6f7a5a', '#5a6448'], roof: ['#3f4a33', '#323b28'], h: 16, rh: 8 },
    };
    function drawVoj(o, t) {
      const k = o.i, V = F.VOJARNE[k], L = VOJ_LOOK[k] || VOJ_LOOK.seljak, v = batHp(o.x, o.y);
      if (!V) return;
      if (v === 0) return rubble(o, t);
      const g = box(o.x + 0.15, o.y + 0.15, 1.7, 1.7, L.wall, L.roof, L.h, L.rh);
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2;
      ctx.fillStyle = '#4a321c'; ctx.beginPath(); ctx.moveTo(dx - 6, dy + 3); ctx.lineTo(dx + 6, dy - 3); ctx.lineTo(dx + 6, dy - 15); ctx.lineTo(dx - 6, dy - 9); ctx.closePath(); ctx.fill();
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      ctx.fillStyle = 'rgba(255,250,235,.85)'; ctx.beginPath(); ctx.arc(lx, ly - L.h * 0.55, 9, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(emo(F.TROOPS[k].e), lx - 8, ly - L.h * 0.55 - 8, 16, 16);
      const B = farm.vb && farm.vb.b && farm.vb.b[k], q = (B && B.q) || [], now = nowFn();
      if (!ro && !bat && q.length) { const e0 = q[0], d0 = F.TROOPS[k].m * F.MIN; bar(g.cx, g.cy + 14, 1 - (e0 - now) / d0, '#ffd65a'); bubble(g.cx, g.apex[1] + 2, F.TROOPS[k].e, t); }
      hpBar(o, v);
    }
    // 🚶 v2.42 (Ivan): mapa je živa – stanovnici šeću imanjem i ulaze u svoje kuće, a vojnici šeću po Školjiću
    const PEOPLE = ['🧑', '👩', '👨‍🌾', '👵', '🧒', '👴', '👩‍🌾', '🧔'];
    function walker(i, t, P, period, emoji, sz, hideAt) {
      const T = t / 1000 + i * 7.3, s = Math.floor(T / period), p = T / period - s;
      const A = P(i, s), B = P(i, s + 1), walk = Math.min(1, p / 0.65), e = walk * walk * (3 - 2 * walk);
      if (p > 0.65 && hideAt && hideAt(B)) return; // ušao/la je u kuću
      const ux = A[0] + (B[0] - A[0]) * e, uy = A[1] + (B[1] - A[1]) * e, [sx, sy] = iso(ux, uy);
      const hop = walk < 1 ? Math.abs(Math.sin(t / 140 + i)) * 2.5 : 0;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(sx, sy + 1, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      const flip = B[0] - A[0] - (B[1] - A[1]) < 0 && walk < 1;
      if (flip) { ctx.save(); ctx.translate(sx, 0); ctx.scale(-1, 1); ctx.drawImage(emo(emoji), -sz / 2, sy - sz - hop, sz, sz); ctx.restore(); }
      else ctx.drawImage(emo(emoji), sx - sz / 2, sy - sz - hop, sz, sz);
    }
    function drawWalkers(t) {
      if (!farm.pos) return;
      // stanovnici sela
      const n = Math.min(12, Math.floor((farm.sel && farm.sel.n) || 0)), land = farm.land || 12;
      if (n > 0) {
        const houses = farm.pos.d.filter(d => F.DECOS[d[0]] && F.DECOS[d[0]].st).map(d => [d[1] + 0.5, d[2] + 0.9, 1]);
        const P = (i, s) => { const h = hash(i * 31 + 7, s * 17 + 3); if (houses.length && h < 0.4) return houses[Math.floor(hash(i, s) * houses.length) % houses.length]; return [0.5 + Math.floor(hash(s * 5 + 1, i * 9) * land), 0.5 + Math.floor(hash(i * 3 + 2, s * 11) * land), 0]; };
        for (let i = 0; i < n; i++) walker(i, t, P, 16 + (i % 4) * 3, PEOPLE[i % PEOPLE.length], 15, q => q[2] === 1);
      }
      // vojnici na Školjiću
      const V = farm.vb, i2 = farm.i2 || 0;
      if (V && i2 && !bat) {
        const kinds = [];
        if (V.tr) for (const k in V.tr) for (let j = 0; j < V.tr[k]; j++) kinds.push(k);
        else for (let j = 0; j < (V.n || 0); j++) kinds.push(j % 3 ? 'seljak' : 'strijelac');
        const m = Math.min(14, kinds.length), I = F.ISLE, spots = [[V.p[0] + 1, V.p[1] + 2.2, 0], ...Object.values(V.b || {}).map(B => [B.p[0] + 1, B.p[1] + 2.2, 0])];
        const P = (i, s) => { const h = hash(i * 13 + 5, s * 7 + 1); if (h < 0.35) { const q = spots[Math.floor(hash(s, i) * spots.length) % spots.length]; return [q[0] + hash(i, s * 3) - 0.5, q[1] + hash(s * 3, i) * 0.5, 0]; } return [I.x + 0.5 + Math.floor(hash(s * 5 + 2, i * 9 + 1) * i2), I.y + 0.5 + Math.floor(hash(i * 3 + 4, s * 11 + 2) * i2), 0]; };
        for (let i = 0; i < m; i++) { const k = kinds[Math.floor(i * kinds.length / m)], T = F.TROOPS[k]; if (T) walker(100 + i, t, P, 12 + (i % 3) * 3, T.e, T.sp >= 4 ? 20 : 15); }
      }
    }
    // vojska u bitki: skupine idu s obale prema meti, napadaju, a obrane pucaju na njih
    function drawBattle(t) {
      const R = bat.res.rounds, r = batR(), k = Math.min(R.length - 1, Math.floor(r) + 1), p = r - Math.floor(r);
      const I = F.ISLE, n = farm.i2 || 10, st = bat.res.st;
      const tv = st[0], posOf = ti => { const s = ti == null || ti < 0 ? tv : st[ti]; return [s.x + s.sw / 2, s.y + s.sw / 2]; };
      const spawn = [I.x + n / 2, I.y + n + 1.6];
      const prevT = k <= 1 ? null : R[k - 1].t, curT = R[k].t;
      const from = prevT === null && k <= 1 ? spawn : posOf(prevT), to = posOf(curT);
      const mv = bat.ended ? 1 : Math.min(1, p / 0.45), ease = mv * mv * (3 - 2 * mv);
      const base = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease];
      const A0 = R[k - 1] ? R[k - 1].a : R[0].a, A1 = R[k].a;
      const ks = Object.keys(R[0].a);
      const pts = [];
      ks.forEach((kk, gi) => {
        const T = F.TROOPS[kk]; if (!T) return;
        const cnt = bat.ended ? A1[kk] || 0 : Math.round((A0[kk] || 0) + ((A1[kk] || 0) - (A0[kk] || 0)) * Math.min(1, p * 1.2));
        const show = Math.min(cnt, T.sp >= 4 ? 3 : 6);
        for (let j = 0; j < show; j++) {
          const ang = (gi * 1.7 + j * 2.399), rad = 0.55 + (T.rng ? 1.1 : 0) + (j % 3) * 0.22;
          const ux = base[0] + Math.cos(ang) * rad + (T.rng ? 0.6 : 0), uy = base[1] + Math.sin(ang) * rad * 0.8 + (T.rng ? 0.6 : 0);
          const [sx, sy] = iso(ux, uy), hop = mv < 1 ? Math.abs(Math.sin(t / 120 + j + gi)) * 4 : Math.abs(Math.sin(t / 90 + j * 1.3)) * 2;
          ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(sx, sy + 2, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
          const sz = T.sp >= 10 ? 30 : T.sp >= 4 ? 22 : 17;
          ctx.drawImage(emo(T.e), sx - sz / 2, sy - sz - hop, sz, sz);
          pts.push([sx, sy - 10]);
        }
        if (cnt > 0) { const [sx, sy] = iso(base[0] + Math.cos(gi * 1.7) * 0.6, base[1] + Math.sin(gi * 1.7) * 0.5); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); rrect(sx + 6, sy - 30, 20, 12, 5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('×' + cnt, sx + 16, sy - 21); }
      });
      if (bat.ended || !pts.length) return;
      // napad na metu: iskre i strelice
      if (mv >= 1) {
        const [tx, ty] = iso(to[0], to[1]);
        for (let i = 0; i < Math.min(6, pts.length); i++) { const q = ((t / 260) + i * 0.17) % 1, [sx, sy] = pts[i]; ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(sx + (tx - sx) * q, sy + (ty - 20 - sy) * q, 2, 0, Math.PI * 2); ctx.fill(); }
        if (Math.sin(t / 110) > 0.3) ctx.drawImage(emo('💥'), tx - 9 + Math.sin(t / 70) * 6, ty - 34, 18, 18);
      }
      // obrane gađaju vojsku
      const cx0 = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy0 = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      st.forEach((s, i) => {
        const D = s.k === 'tv' ? { dps: 1 } : F.DEF[s.k];
        if (!D || !D.dps || D.trap || D.wall) return;
        if (((R[k - 1] || R[0]).d[i]) <= 0) return;
        const [ax, ay] = iso(s.x + s.sw / 2, s.y + s.sw / 2), q = ((t / 420) + i * 0.29) % 1;
        const bx = ax + (cx0 - ax) * q, by = ay - 30 + (cy0 - ay + 30) * q - Math.sin(q * Math.PI) * 30;
        ctx.fillStyle = s.k === 'ulje' ? '#ff7a1a' : s.k === 'katapult' ? '#8d8576' : '#222'; ctx.beginPath(); ctx.arc(bx, by, s.k === 'katapult' ? 4 : 2.5, 0, Math.PI * 2); ctx.fill();
      });
      // zamke u prvom krugu
      if (k === 1) st.forEach(s => { if (s.k === 'zamka' && p > 0.5) { const [ax, ay] = iso(s.x + 0.5, s.y + 0.5); ctx.drawImage(emo('💥'), ax - 14, ay - 24, 28, 28); } });
    }
    function drawDeco(o, t) {
      const [cx, cy] = iso(o.x + 0.5, o.y + 0.5), k = o.k, D0 = F.DECOS[k];
      if (k === 'staza') {
        diamond(cx, cy, 0.95, '#cfc6b2');
        ctx.strokeStyle = 'rgba(120,110,90,.5)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx - 14, cy - 2); ctx.lineTo(cx + 4, cy + 7); ctx.moveTo(cx - 4, cy - 9); ctx.lineTo(cx + 14, cy); ctx.moveTo(cx - 2, cy - 4); ctx.lineTo(cx + 6, cy - 8); ctx.stroke();
      } else if (k === 'cvijece') {
        diamond(cx, cy, 0.7, '#6d9a3b');
        const cols = ['#ff6b8a', '#ffd34e', '#ffffff', '#c77dff', '#ff8c42'];
        for (let i = 0; i < 9; i++) { const h = hash(o.x * 7 + i, o.y * 5 - i); ctx.fillStyle = cols[i % 5]; ctx.beginPath(); ctx.arc(cx + (h - 0.5) * 34, cy + (hash(i, o.x + o.y) - 0.5) * 14 - 2, 2.6, 0, Math.PI * 2); ctx.fill(); }
      } else if (D0 && D0.st) { // v2.34: kuće u selu
        const L0 = { kucica: [['#efe6d2', '#d9cdb2'], ['#c8553d', '#a8432f'], 16, 11], kucab: [['#f3ead8', '#ddd0b5'], ['#b8663a', '#97512c'], 24, 12], palaca: [['#f1ead9', '#dcd2bb'], ['#6f8f9e', '#587684'], 32, 9] }[k] || [['#eee', '#ddd'], ['#c55', '#a44'], 16, 10];
        const g = box(o.x, o.y, 1, 1, L0[0], L0[1], L0[2], L0[3]);
        ctx.fillStyle = '#5b3d22'; ctx.fillRect(g.Bp[0] - 13, g.Bp[1] - 15 + (k === 'kucica' ? 4 : 0), 5, 9); // vrata
        ctx.fillStyle = '#3d6b8a'; for (let r = 0; r < (k === 'kucica' ? 1 : 2); r++) ctx.fillRect(g.Bp[0] + 6, g.Bp[1] - 14 - r * 10, 5, 5); // prozori
        if (k === 'kucab') { ctx.fillStyle = '#7a5532'; ctx.fillRect(g.Bp[0] + 2, g.Bp[1] - 16, 13, 2); }
        if (k === 'palaca') { ctx.fillStyle = '#e2d9c3'; for (let i = -1; i <= 1; i++) ctx.fillRect(g.Bp[0] - 4 + i * 8, g.Bp[1] - 30, 3, 26); }
      } else if (k === 'suhozid') {
        const g = box(o.x, o.y, 1, 1, ['#cfc6b2', '#b5ab95'], ['#d8cfba', '#c4baa3'], 9, 0);
        void g;
      } else if (k === 'lavanda') {
        for (const [ox, oy] of [[-10, -2], [8, -3], [-1, 4], [0, -7]]) {
          ctx.fillStyle = '#5f7f45'; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 5; i++) { ctx.strokeStyle = '#9b7fd1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + ox + i * 2.5 - 5, cy + oy - 1); ctx.lineTo(cx + ox + i * 3 - 6 + Math.sin(t / 700 + i) , cy + oy - 11); ctx.stroke(); }
        }
      } else if (k === 'cempres') {
        shadow(cx, cy, 9);
        ctx.fillStyle = '#5b3f22'; ctx.fillRect(cx - 2, cy - 6, 4, 8);
        const sway = Math.sin(t / 1100 + o.x) * 1;
        ctx.fillStyle = '#244f27'; ctx.beginPath(); ctx.moveTo(cx - 8, cy - 4); ctx.quadraticCurveTo(cx - 10, cy - 34, cx + sway, cy - 62); ctx.quadraticCurveTo(cx + 10, cy - 34, cx + 8, cy - 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#336b34'; ctx.beginPath(); ctx.moveTo(cx - 3, cy - 8); ctx.quadraticCurveTo(cx - 5, cy - 34, cx + sway, cy - 58); ctx.quadraticCurveTo(cx - 1, cy - 30, cx + 1, cy - 8); ctx.closePath(); ctx.fill();
      } else if (k === 'klupa') {
        box(o.x + 0.2, o.y + 0.2, 0.6, 0.6, ['#d6ccb6', '#bcb29b'], ['#e3dac6', '#d0c6b0'], 8, 0);
      } else if (k === 'bunar') {
        shadow(cx, cy, 16);
        ctx.fillStyle = '#b9af99'; ctx.beginPath(); ctx.ellipse(cx, cy - 2, 15, 8, 0, 0, Math.PI); ctx.lineTo(cx - 15, cy - 14); ctx.ellipse(cx, cy - 14, 15, 8, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d7cfbb'; ctx.beginPath(); ctx.ellipse(cx, cy - 14, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2e6f95'; ctx.beginPath(); ctx.ellipse(cx, cy - 14, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6b4a2c'; ctx.fillRect(cx - 14, cy - 38, 3, 24); ctx.fillRect(cx + 11, cy - 38, 3, 24);
        ctx.fillStyle = '#c8553b'; ctx.beginPath(); ctx.moveTo(cx - 19, cy - 34); ctx.lineTo(cx, cy - 46); ctx.lineTo(cx + 19, cy - 34); ctx.closePath(); ctx.fill();
      } else if (k === 'strasilo') {
        shadow(cx, cy, 8);
        ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy + 2); ctx.lineTo(cx, cy - 34); ctx.moveTo(cx - 13, cy - 24); ctx.lineTo(cx + 13, cy - 24); ctx.stroke();
        ctx.fillStyle = '#c0583a'; ctx.beginPath(); ctx.moveTo(cx - 8, cy - 27); ctx.lineTo(cx + 8, cy - 27); ctx.lineTo(cx + 6, cy - 10); ctx.lineTo(cx - 6, cy - 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e8c27a'; ctx.beginPath(); ctx.arc(cx, cy - 32, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d9b25a'; ctx.fillRect(cx - 15, cy - 26, 4, 4); ctx.fillRect(cx + 11, cy - 26, 4, 4);
        ctx.fillStyle = '#3b2a1a'; ctx.beginPath(); ctx.ellipse(cx, cy - 36, 9, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 5, cy - 44, 10, 8);
      } else if (k === 'gromobran') {
        shadow(cx, cy, 6);
        ctx.strokeStyle = '#8c9298'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, cy + 2); ctx.lineTo(cx, cy - 48); ctx.stroke();
        ctx.fillStyle = '#b8bec4'; ctx.beginPath(); ctx.moveTo(cx - 3, cy - 48); ctx.lineTo(cx, cy - 56); ctx.lineTo(cx + 3, cy - 48); ctx.fill();
        if (Math.sin(t / 500) > 0.6) ctx.drawImage(emo('⚡'), cx + 2, cy - 60, 12, 12);
      } else {
        const D = F.DECOS[k]; if (!D) return;
        const s = k === 'palma' ? 52 : k === 'kapelica' || k === 'kazun' ? 46 : k === 'traktor' || k === 'suncobran' ? 38 : 30;
        shadow(cx, cy, s / 3);
        if (k === 'fenjer') { const gl = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, 26); gl.addColorStop(0, 'rgba(255,210,120,.5)'); gl.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy - 14, 26, 0, Math.PI * 2); ctx.fill(); }
        ctx.drawImage(emo(D.e), cx - s / 2, cy - s + 4, s, s);
      }
    }

    function drawGhost(x, y, P, t) {
      const ok = P.ok(x, y);
      for (let v = 0; v < P.sh; v++) for (let u = 0; u < P.sw; u++) { const [cx, cy] = iso(x + u + 0.5, y + v + 0.5); diamond(cx, cy, 1, ok ? 'rgba(120,230,120,.45)' : 'rgba(240,80,60,.45)', ok ? '#e8ffe0' : '#ffd0c8'); }
      const [cx, cy] = iso(x + P.sw / 2, y + P.sh / 2);
      ctx.globalAlpha = 0.85 + Math.sin(t / 250) * 0.1;
      const s = P.sw > 1 ? 44 : 30;
      ctx.drawImage(emo(P.emoji), cx - s / 2, cy - s - 2, s, s);
      ctx.globalAlpha = 1;
    }

    function draw(t) {
      if (!farm) return;
      buildGround();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#1f5f86'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (Hh / 2 - cam.y * cam.z));
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ground.c, ground.minX, ground.minY, ground.c.width / ground.S, ground.c.height / ground.S);
      // valovi
      const M = F.LAND.max;
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 14; i++) {
        const side = i % 2, k = (i * 0.137 + t / 9000) % 1, d = 3 + (i % 3);
        const [a, b] = side ? iso(M + d, k * M) : iso(k * M, M + d);
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.8;
        ctx.beginPath(); ctx.moveTo(a - 8, b); ctx.quadraticCurveTo(a, b - 3, a + 8, b); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // nekupljena zemlja: oznaka za prodaju
      const sign = (u, v) => {
        const [sx, sy] = iso(u, v);
        ctx.fillStyle = '#7a5532'; ctx.fillRect(sx - 1, sy - 22, 3, 22);
        ctx.fillStyle = '#fff3cf'; ctx.beginPath(); rrect(sx - 28, sy - 36, 58, 16, 4); ctx.fill();
        ctx.fillStyle = '#5a3d12'; ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PRODAJE SE', sx + 1, sy - 25);
      };
      if (!ro && farm.land < M) sign(farm.land + 1, farm.land / 2);
      { const I = F.ISLE, n = farm.i2 || 0; if (!ro && n < I.max) sign(I.x + n + 1, I.y + Math.max(n, I.max) / 2); } // 🏝️ Školjić
      const objs = F.objects(farm).sort((a, b) => (a.x + a.sw + a.y + a.sh) - (b.x + b.sw + b.y + b.sh) || a.x - b.x);
      // istaknuta pločica ispod miša
      if (hover && !mode && F.inLand(farm, hover.x, hover.y)) { const [cx, cy] = iso(hover.x + 0.5, hover.y + 0.5); diamond(cx, cy, 1, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.5)'); }
      // plosnato prvo (polja, staze), pa ono što strši
      const flat = o => o.w === 'p' || (o.w === 'd' && (o.k === 'staza' || o.k === 'cvijece'));
      for (const o of objs) if (flat(o)) drawObj(o, t, true);
      for (const o of objs) if (!flat(o)) drawObj(o, t, false);
      drawWalkers(t); dirty = true;
      drawWild(t);
      if (bat) { drawBattle(t); dirty = true; if (!bat.ended && batR() >= bat.res.rounds.length - 1) { bat.ended = true; const cb = bat.onEnd; if (cb) setTimeout(cb, 400); } }
      if (mode && mode.place && hover) drawGhost(hover.x, hover.y, mode.place, t);
      drawWeather(t);
    }
    // vrijeme preko cijelog prizora: kiša (kapi i malo tamnije) ili sunce (toplije svjetlo)
    function drawWeather(t) {
      const wk = F.weatherAt(nowFn()).k;
      if (wk === 'oblak') return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const Wd = cv.width, Hd = cv.height;
      if (wk === 'kisa') {
        ctx.fillStyle = 'rgba(30,45,70,.16)'; ctx.fillRect(0, 0, Wd, Hd);
        ctx.strokeStyle = 'rgba(210,225,255,.55)'; ctx.lineWidth = 1.2 * dpr; ctx.beginPath();
        for (let i = 0; i < 90; i++) {
          const x0 = (hash(i, 3) * Wd + t * 0.05 * dpr) % Wd, y0 = (hash(i, 7) * Hd + t * 0.6 * dpr) % Hd;
          ctx.moveTo(x0, y0); ctx.lineTo(x0 - 3 * dpr, y0 + 12 * dpr);
        }
        ctx.stroke();
      } else if (wk === 'bura') {
        // vjetar: brze vodoravne pruge
        ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath();
        for (let i = 0; i < 26; i++) {
          const x0 = Wd - ((hash(i, 5) * Wd + t * 0.9 * dpr) % (Wd + 120 * dpr)), y0 = hash(i, 9) * Hd, l = (30 + hash(i, 11) * 50) * dpr;
          ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + l / 2, y0 - 4 * dpr, x0 + l, y0);
        }
        ctx.stroke();
      } else if (wk === 'magla') {
        ctx.fillStyle = 'rgba(225,230,235,.32)'; ctx.fillRect(0, 0, Wd, Hd);
        for (let i = 0; i < 7; i++) {
          const x0 = ((hash(i, 4) * Wd + t * 0.012 * dpr) % (Wd + 400 * dpr)) - 200 * dpr, y0 = hash(i, 8) * Hd, r = (160 + hash(i, 2) * 140) * dpr;
          const g = ctx.createRadialGradient(x0, y0, 0, x0, y0, r); g.addColorStop(0, 'rgba(240,243,246,.35)'); g.addColorStop(1, 'rgba(240,243,246,0)');
          ctx.fillStyle = g; ctx.fillRect(x0 - r, y0 - r, 2 * r, 2 * r);
        }
      } else if (wk === 'tuca') {
        ctx.fillStyle = 'rgba(40,50,70,.22)'; ctx.fillRect(0, 0, Wd, Hd);
        ctx.fillStyle = 'rgba(235,245,255,.9)';
        for (let i = 0; i < 80; i++) {
          const x0 = (hash(i, 3) * Wd + t * 0.08 * dpr) % Wd, y0 = (hash(i, 7) * Hd + t * 0.9 * dpr) % Hd;
          ctx.beginPath(); ctx.arc(x0, y0, (1.6 + hash(i, 13) * 1.6) * dpr, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const g = ctx.createRadialGradient(Wd * 0.85, 0, 10, Wd * 0.85, 0, Math.max(Wd, Hd) * 0.8);
        g.addColorStop(0, 'rgba(255,230,150,.28)'); g.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, Wd, Hd);
      }
    }
    // divlja životinja na imanju: skakuće, oko nje svjetluca (dodir = hvatanje)
    function drawWild(t) {
      const w = farm.wild; if (!w || ro || nowFn() >= w.u) return;
      const W = F.WILD[w.k]; if (!W) return;
      const [cx, cy] = iso(w.x + 0.5, w.y + 0.5), hop = Math.abs(Math.sin(t / 220)) * 7;
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 12 - hop / 2, 5, 0, 0, Math.PI * 2); ctx.fill();
      const glow = ctx.createRadialGradient(cx, cy - 14 - hop, 2, cx, cy - 14 - hop, 26 + F.wildTier(w) * 4 + 4);
      // boja sjaja = razina (obična bijela, neobična zelena, rijetka plava, epska ljubičasta, legendarna zlatna)
      const l = F.wildTier(w), GC = ['255,255,255', '120,220,110', '90,160,255', '190,110,255', '255,205,60'], rr = 24 + l * 4 + (l >= 3 ? Math.sin(t / 180) * 4 : 0);
      glow.addColorStop(0, `rgba(${GC[l]},${0.4 + l * 0.08})`); glow.addColorStop(1, `rgba(${GC[l]},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy - 14 - hop, rr, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(emo(W.e), cx - 15, cy - 30 - hop, 30, 30);
      if (Math.sin(t / 300) > 0.2) ctx.drawImage(emo('✨'), cx + 8, cy - 40 - hop, 12, 12);
      if (l >= 3 && Math.sin(t / 260 + 1) > 0.2) ctx.drawImage(emo(l === 4 ? '👑' : '💜'), cx - 20, cy - 42 - hop, 12, 12);
      bubble(cx, cy - 36 - hop, '❗', t);
    }
    function drawObj(o, t, flatPass) {
      const moving = mode && mode.place && mode.place.move && mode.place.move.w === o.w && mode.place.move.i === o.i;
      if (moving) ctx.globalAlpha = 0.35;
      if (o.w === 'p') drawPlot(o, t);
      else if (o.w === 't') drawTree(o, t);
      else if (o.w === 'a') drawPen(o, t);
      else if (o.w === 'b') drawBld(o, t);
      else if (o.w === 'h') drawHouse(o, t);
      else if (o.w === 's') drawSkl(o, t);
      else if (o.w === 'v') drawTvr(o, t);
      else if (o.w === 'o') drawDef(o, t);
      else if (o.w === 'k') drawVoj(o, t);
      else if (o.w === 'd') { drawDeco(o, t); const D = F.DECOS[o.k]; if (D && D.g && farm.gcd && farm.gcd[o.k] > nowFn()) { const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t / 500); ctx.drawImage(emo('💤'), cx + 6, cy - 44, 14, 14); ctx.globalAlpha = 1; } }
      ctx.globalAlpha = 1;
      void flatPass;
    }

    function loop(t) {
      if (dead) return;
      requestAnimationFrame(loop);
      if (document.hidden || host.offsetParent === null) return;
      if (t - lastDraw < 33 && !dirty) return;
      lastDraw = t; dirty = false;
      draw(t);
    }
    requestAnimationFrame(loop);

    // ---------- pogađanje (što je pod prstom) ----------
    function hitAt(sx, sy) {
      const [wx, wy] = toWorld(sx, sy);
      const w = farm.wild;
      if (w && !ro && nowFn() < w.u) { const [cx, cy] = iso(w.x + 0.5, w.y + 0.5); if (Math.abs(wx - cx) < 24 && wy > cy - 60 && wy < cy + 10) return { wild: w }; }
      const objs = F.objects(farm).sort((a, b) => (b.x + b.sw + b.y + b.sh) - (a.x + a.sw + a.y + a.sh) || b.x - a.x);
      // v2.25.7: najprije ono što je točno na pločici pod prstom (inače obris prednje životinje prekrije onu iza nje)
      { const [x, y] = toTile(wx, wy), o = objs.find(q => q.w !== 'p' && !(q.w === 'd' && q.k === 'staza') && x >= q.x && x < q.x + q.sw && y >= q.y && y < q.y + q.sh); if (o) return { o, x, y }; }
      // visoki komadi (stabla, zgrade, kuća, životinje) – i po svom obrisu, ne samo po pločici
      for (const o of objs) {
        if (o.w === 'p' || (o.w === 'd' && o.k === 'staza')) continue;
        const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2);
        const hw = HW * o.sw * 0.8, top = o.sw > 1 ? 80 : o.w === 'd' && o.k !== 'cempres' && o.k !== 'palma' && o.k !== 'bunar' && !(F.DECOS[o.k] || {}).st ? 20 : 50;
        if (wx > cx - hw && wx < cx + hw && wy > cy - top && wy < cy + HH * o.sh * 0.7) return { o };
      }
      const [x, y] = toTile(wx, wy);
      const o = objs.find(q => x >= q.x && x < q.x + q.sw && y >= q.y && y < q.y + q.sh);
      if (o) return { o, x, y };
      return { x, y, land: F.inLand(farm, x, y), map: (x >= 0 && y >= 0 && x < F.LAND.max && y < F.LAND.max) || F.onIsle(x, y), isle: F.onIsle(x, y) };
    }

    // ---------- miš i prsti: povlačenje, zumiranje, dodir ----------
    const ptrs = new Map();
    let drag = null, pinch = null;
    const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, local(e));
      if (ptrs.size === 1) { const [sx, sy] = local(e); drag = { sx, sy, cx: cam.x, cy: cam.y, moved: false, type: e.pointerType }; }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z }; drag = null; }
    });
    cv.addEventListener('pointermove', e => {
      const p = local(e);
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
      if (pinch && ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const k = (pinch.z * d / pinch.d) / cam.z;
        zoomAt(k, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        return;
      }
      if (drag && ptrs.size === 1) {
        const dx = p[0] - drag.sx, dy = p[1] - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
        if (drag.moved) { cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; clampCam(); dirty = true; }
      }
      if (e.pointerType === 'mouse' && farm) {
        const [wx, wy] = toWorld(p[0], p[1]); const [x, y] = toTile(wx, wy);
        if (!hover || hover.x !== x || hover.y !== y) { hover = { x, y }; dirty = true; }
        const h = hitAt(p[0], p[1]);
        if (opts.onHover) opts.onHover(drag && drag.moved ? null : h.o || null, [e.clientX, e.clientY]);
        cv.style.cursor = drag && drag.moved ? 'grabbing' : (mode && mode.place) || h.o ? 'pointer' : 'grab';
      }
    });
    const up = e => {
      const wasDrag = drag, p = local(e);
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (wasDrag && !wasDrag.moved && ptrs.size === 0 && farm) {
        const h = hitAt(p[0], p[1]);
        if (mode && mode.place) { hover = { x: h.x != null ? h.x : h.o.x, y: h.y != null ? h.y : h.o.y }; if (h.x == null) { const [wx, wy] = toWorld(p[0], p[1]); const [x, y] = toTile(wx, wy); hover = { x, y }; } }
        else if (wasDrag.type !== 'mouse') { const [wx, wy] = toWorld(p[0], p[1]); const [x, y] = toTile(wx, wy); hover = { x, y }; }
        dirty = true;
        opts.onTap(h, hover, [e.clientX, e.clientY]);
      }
      if (ptrs.size === 0) drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; pinch = null; });
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { if (opts.onHover) opts.onHover(null); if (!mode) { hover = null; dirty = true; } } });
    cv.addEventListener('wheel', e => { e.preventDefault(); const [sx, sy] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy); }, { passive: false });

    return {
      set(f, now, r) {
        const first = !farm;
        if (bat && f !== farm) bat = null; // novo imanje: bitka je gotova
        farm = f; nowFn = now; ro = r || null; dirty = true;
        if (first || (r && r.recenter)) center();
      },
      setMode(m) { mode = m; dirty = true; },
      select(s) { sel = s; dirty = true; },
      center,
      /** sredina pločice na ekranu (za testove i oznake) */
      tileToScreen(x, y) { const [wx, wy] = iso(x + 0.5, y + 0.5); const r = cv.getBoundingClientRect(); return [r.left + W / 2 + (wx - cam.x) * cam.z, r.top + Hh / 2 + (wy - cam.y) * cam.z]; },
      hitScreen(cx, cy) { const r = cv.getBoundingClientRect(), h = hitAt(cx - r.left, cy - r.top); return h.o ? h.o.w + h.o.i : h.wild ? 'wild' : null; },
      zoomBy(k) { zoomAt(k, W / 2, Hh / 2); },
      /** kamera na pločicu (za testove i skok na Školjić) */
      lookAt(x, y) { const [wx, wy] = iso(x + 0.5, y + 0.5); cam.x = wx; cam.y = wy; clampCam(); dirty = true; },
      redraw() { dirty = true; },
      /** ⚔️ animacija bitke (res iz Farma.battle); onEnd kad završi */
      battle(res, onEnd) { const idx = {}; res.st.forEach((s, i) => { idx[s.x + ',' + s.y] = i; }); bat = { res, t0: performance.now(), onEnd, idx, ended: false }; dirty = true; },
      battleSkip() { if (bat && !bat.ended) bat.t0 = performance.now() - RT * bat.res.rounds.length; dirty = true; },
      destroy() { dead = true; ro_.disconnect(); cv.remove(); },
    };
  }

  window.FarmaWorld = { create };
})();
