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
    const xmas = () => !!(window.Blagdani && window.Blagdani.on());
    let snow = 0, hover = null, dead = false, dirty = true, lastDraw = 0, sel = null;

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
    // v2.52: Brijun se vidi tek od razine 30 (do tada je karta manja i oštrija)
    const showB = () => !!farm.i3 || (!ro && farm.lv >= F.LV_OLD);
    /** krajnja pločica karte (u, v) bez mora */
    const showN = () => !!farm.i4 || (!ro && farm.lv >= F.NOVI.lv - 1); // v2.60 Novigrad
    const mapEnd = () => { const M = F.LAND.max, I = F.ISLE, B = F.BRIJUN, N = F.NOVI; return [I.x + I.max, Math.max(M, I.y + I.max, showB() ? B.y + B.max : 0, showN() ? N.y + N.max : 0)]; };
    const nIsle = () => showN() ? [[F.NOVI.x, F.NOVI.y, F.NOVI.max]] : [];
    function buildGround() {
      const land = farm.land, M = F.LAND.max, I = F.ISLE, i2 = farm.i2 || 0, BR = F.BRIJUN, i3 = farm.i3 || 0, sb = showB();
      const zl = farm.zid || 0, lk = farm.luk || 0, key = land + ':' + M + ':' + zl + ':' + i2 + ':' + lk + ':' + i3 + ':' + sb + ':' + (farm.i4 || 0) + ':' + showN() + ':' + xmas();
      if (key === groundKey && ground) return;
      groundKey = key;
      // v2.33: dva otoka – glavni (0, 0, M) i Školjić (I.x, I.y, I.max)
      const isles = [[0, 0, M], [I.x, I.y, I.max]].concat(sb ? [[BR.x, BR.y, BR.max]] : [], nIsle());
      const lo = -SEA, [eu, ev] = mapEnd(), hiU = eu + SEA, hiV = ev + SEA;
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
      if (xmas()) { // ❄️ snijeg na travi u mekim, nepravilnim krpama (drawSnowGround povrh toga doda tanki pokrivač)
        const Q = 6, nz = (u, v) => { const a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, sp = p * p * (3 - 2 * p), sq = q * q * (3 - 2 * q); return (hash(a, b) * (1 - sp) + hash(a + 1, b) * sp) * (1 - sq) + (hash(a, b + 1) * (1 - sp) + hash(a + 1, b + 1) * sp) * sq; };
        x.save(); x.transform(HW, HH, -HW, HH, 0, 0); // pločice (u, v) → svijet
        for (const [x0, y0, n] of isles) {
          const c = document.createElement('canvas'); c.width = c.height = n * Q;
          const cx = c.getContext('2d'), im = cx.createImageData(n * Q, n * Q);
          for (let b = 0; b < n * Q; b++) for (let a = 0; a < n * Q; a++) {
            const u = x0 + a / Q, v = y0 + b / Q, h = nz(u / 1.7 + 40, v / 1.7 + 9) * 0.65 + nz(u * 1.3 + 7, v * 1.3 + 70) * 0.35, k = Math.max(0, Math.min(1, (h - 0.34) / 0.2));
            const p = (b * n * Q + a) * 4; im.data[p] = 246; im.data[p + 1] = 250; im.data[p + 2] = 255; im.data[p + 3] = 215 * k * k * (3 - 2 * k);
          }
          cx.putImageData(im, 0, 0); x.drawImage(c, x0, y0, n, n);
        }
        x.restore();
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
      // ⛵ mul u luci na Brijunu (zapadna obala)
      if (i3) {
        const [pu, pv] = F.PORT_AT, P = [[pu - 4, pv + 0.6], [pu + 0.1, pv + 0.6], [pu + 0.1, pv + 1.4], [pu - 4, pv + 1.4]].map(([u, v]) => iso(u, v));
        x.fillStyle = '#7d7464'; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b + 6) : x.moveTo(a, b + 6)); x.closePath(); x.fill();
        x.fillStyle = '#cbc2ad'; x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(90,80,60,.4)'; x.lineWidth = 0.7;
        for (let u = pu - 3.5; u < pu; u += 0.5) { const [a1, b1] = iso(u, pv + 0.6), [a2, b2] = iso(u, pv + 1.4); x.beginPath(); x.moveTo(a1, b1); x.lineTo(a2, b2); x.stroke(); }
      }
      const owned = [[0, 0, land]].concat(i2 ? [[I.x, I.y, i2]] : [], i3 ? [[BR.x, BR.y, i3]] : []);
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
      const [mu, mv] = mapEnd(), [ax] = iso(0, mv), [bx] = iso(mu, 0), [, by] = iso(mu, mv);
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
    // 🌨️ snijeg (snow = 0–1, vidi F.snowAt): bijeli pokrivač po otocima, a krovovi, krošnje i polja dobiju svoj sloj
    const snowCol = a => `rgba(246,250,255,${(a * snow).toFixed(3)})`;
    function drawSnowGround() {
      const I = F.ISLE, B = F.BRIJUN, isles = [[0, 0, F.LAND.max], [I.x, I.y, I.max]].concat(showB() ? [[B.x, B.y, B.max]] : [], nIsle());
      ctx.fillStyle = snowCol(0.88);
      for (const [x0, y0, n] of isles) {
        ctx.beginPath();
        [[x0, y0], [x0 + n, y0], [x0 + n, y0 + n], [x0, y0 + n]].forEach(([u, v], i) => { const [a, b] = iso(u, v); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); });
        ctx.closePath(); ctx.fill();
      }
    }
    const shadow = (cx, cy, rx) => { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(cx, cy + 3, rx, rx / 2, 0, 0, Math.PI * 2); ctx.fill(); };

    function drawPlot(o, t) {
      const p = farm.plots[o.i], [cx, cy] = iso(o.x + 0.5, o.y + 0.5), now = nowFn();
      const st = F.plotState(p, now);
      diamond(cx, cy, 0.92, p && p.w ? '#55361c' : '#7a4f2a');
      ctx.strokeStyle = p && p.w ? 'rgba(20,10,0,.35)' : 'rgba(40,20,5,.35)'; ctx.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) { const dx = k * HW * 0.3, dy = k * HH * 0.3; ctx.beginPath(); ctx.moveTo(cx + dx - HW * 0.42 + HW * 0.12, cy - dy - HH * 0.42 + HH * 0.12 - HH * 0.1); ctx.lineTo(cx + dx + HW * 0.32, cy - dy + HH * 0.32 - HH * 0.1); ctx.stroke(); }
      if (snow) diamond(cx, cy, 0.92, snowCol(0.5));
      if (st === 'ruin') { // uništeno: rupe i perje (vrane) ili tragovi (vepar)
        ctx.fillStyle = 'rgba(40,22,8,.55)';
        for (const [ox, oy, r] of [[-10, -1, 5], [8, -3, 4], [1, 5, 6]]) { ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r / 2, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.drawImage(emo(p.r === 'v' ? '🐾' : p.r === 'm' ? '❄️' : p.r === 't' ? '🧊' : p.r === 's' ? '🦗' : p.r === 'n' ? '🐾' : p.r === 'o' ? '🌪️' : '🪶'), cx - 8, cy - 14, 16, 16);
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
        const col = { maslina: ['#8b9b62', '#a4b27c'], limun: ['#3f7a35', '#5b9a46'], breskva: ['#4c7f36', '#6f9f4b'], tresnja: ['#2f6a35', '#4f8f47'], jabuka: ['#3a7a2e', '#5ba347'], kruska: ['#56802e', '#78a24a'], smokva: ['#4a7a3c', '#6b9c52'], badem: ['#d98fa8', '#f3c1d0'], kesten: ['#3b6a2a', '#5d8d3c'] }[tr.k] || ['#356f31', '#4f8c3e'];
        const blobs = tr.k === 'maslina' ? [[-10, -30, 11], [8, -32, 12], [0, -40, 11], [-3, -27, 10]] : [[-9, -32, 12], [9, -32, 12], [0, -42, 13], [0, -28, 11]];
        for (const [ox, oy, r] of blobs) { ctx.fillStyle = col[0]; ctx.beginPath(); ctx.arc(cx + ox + sway, cy + oy, r, 0, Math.PI * 2); ctx.fill(); }
        for (const [ox, oy, r] of blobs) { ctx.fillStyle = col[1]; ctx.beginPath(); ctx.arc(cx + ox - 3 + sway, cy + oy - 3, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
      }
      if (snow) { // snijeg na krošnji
        ctx.fillStyle = snowCol(0.92);
        for (const [ox, oy, rx] of tr.k === 'loza' ? [[-11, -36, 7], [0, -40, 8], [11, -36, 7]] : [[-11, -40, 8], [10, -40, 8], [0, -51, 10]]) { ctx.beginPath(); ctx.ellipse(cx + ox + sway, cy + oy, rx, rx * 0.45, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      const it = F.ITEMS[T.it].e;
      if (ok) {
        const b = Math.sin(t / 300 + o.i) * 1.5;
        for (const [ox, oy] of [[-10, -34], [8, -38], [0, -26]]) ctx.drawImage(emo(it), cx + ox - 8 + sway, cy + oy - 8 + b, 16, 16);
        if (Math.sin(t / 400 + o.i * 2) > 0.3) ctx.drawImage(emo('✨'), cx + 12, cy - 54, 14, 14);
      } else bar(cx, cy + 8, 1 - (end - now) / (end - tr.t), '#ffd65a');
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
      if (snow) diamond(cx, cy, 0.86, snowCol(0.55));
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
      if (fest && pn.k !== 'kosnica') lights([[cx - HW * 0.86, cy - 7], [cx, cy + HH * 0.86 - 7], [cx + HW * 0.86, cy - 7]], o.i);
      const end = F.penReady(pn);
      if (!end) bubble(cx, cy - 26, F.ITEMS[Object.keys(A.f)[0]].e, t);
      else if (now >= end) bubble(cx, cy - 26, F.ITEMS[A.it].e, t);
      else bar(cx, cy + 8, 1 - (end - now) / (end - pn.t), '#ffd65a');
    }
    // 🎄 blagdanski ukrasi (public/blagdani.js, sami se gase 20.1.2027.): fest se postavlja jednom po kadru, u bitki ih nema
    let fest = false, festT = 0;
    const FCOL = ['#ff5a4d', '#ffd54a', '#5ac8ff', '#7be07b'];
    /** žaruljice na žici kroz točke pts, svaka treperi u svom ritmu */
    function lights(pts, seed) {
      let n = seed;
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], len = Math.hypot(x2 - x1, y2 - y1), k = Math.max(2, Math.round(len / 9));
        const at = q => [x1 + (x2 - x1) * q, y1 + (y2 - y1) * q + Math.sin(q * Math.PI) * 3];
        ctx.strokeStyle = 'rgba(25,60,35,.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 6, x2, y2); ctx.stroke();
        for (let j = 0; j < k; j++, n++) {
          const [px, py] = at((j + 0.5) / k), on = Math.sin(festT / 450 + n * 1.9) > -0.35;
          ctx.fillStyle = FCOL[((n % 4) + 4) % 4];
          if (on) { ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(px, py + 1.5, 4, 0, Math.PI * 2); ctx.fill(); }
          ctx.globalAlpha = on ? 1 : 0.55; ctx.beginPath(); ctx.arc(px, py + 1.5, 1.7, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    /** okićena jelka s poklonima (uz kuću) */
    function xmasTree(x, y) {
      shadow(x, y, 9);
      ctx.fillStyle = '#6b4526'; ctx.fillRect(x - 1.5, y - 5, 3, 6);
      for (const [w, a, b, c] of [[11, -4, -17, '#17603a'], [9, -12, -25, '#1e7446'], [6.5, -20, -33, '#278a55']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w, y + a); ctx.lineTo(x, y + b); ctx.lineTo(x + w, y + a); ctx.fill(); }
      lights([[x - 9, y - 7], [x + 7, y - 11]], 1); lights([[x - 6, y - 15], [x + 5, y - 19]], 2);
      ctx.drawImage(emo('⭐'), x - 5, y - 41, 10, 10);
      ctx.drawImage(emo('🎁'), x + 5, y - 7, 10, 10);
    }
    function wreath(x, y) {
      ctx.strokeStyle = '#1e7446'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(x, y, 3.8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#d23a30'; ctx.beginPath(); ctx.moveTo(x, y + 3.5); ctx.lineTo(x - 3.5, y + 1.8); ctx.lineTo(x - 3.5, y + 5.8); ctx.lineTo(x, y + 3.5); ctx.lineTo(x + 3.5, y + 1.8); ctx.lineTo(x + 3.5, y + 5.8); ctx.fill();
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
      if (snow) { poly([L2, T2, R2, apex], snowCol(0.8)); poly([L2, B2, apex], snowCol(0.85)); poly([B2, R2, apex], snowCol(0.72)); } // snijeg na krovu
      if (fest && rh >= 5 && hgt >= 14) {
        // kapa snijega oko sljemena s valovitim rubom, pa žaruljice uz strehu
        const cap = (P, Q, a) => { const pts = [apex]; for (let i = 0; i <= 6; i++) { const q = i / 6, k = i % 2 ? 0.56 : 0.42; pts.push([apex[0] + (P[0] + (Q[0] - P[0]) * q - apex[0]) * k, apex[1] + (P[1] + (Q[1] - P[1]) * q - apex[1]) * k]); } poly(pts, `rgba(250,252,255,${a})`); };
        cap(L2, B2, 0.95); cap(B2, R2, 0.82);
        lights([L2, B2, R2], Math.floor(x * 3 + y));
      }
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
      cokoladarnica: { f: [0.1, 0.1, 1.8, 1.8], wall: ['#f3dcc0', '#d9bd9b'], roof: ['#6b3f2a', '#4f2c1c'], h: 32, rh: 20 }, // bež sa smeđim krovom
      parfumerija: { f: [0.2, 0.1, 1.6, 1.8], wall: ['#fbe3ee', '#e3c3d3'], roof: ['#b04a8a', '#8a336a'], h: 34, rh: 24 },   // ružičasta s tamnoružičastim krovom
      krojacnica: { f: [0, 0.15, 2, 1.7], wall: ['#dfe9f5', '#bccbe0'], roof: ['#24467a', '#17315a'], h: 36, rh: 14 },     // svijetloplava s tamnoplavim krovom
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
      if (k === 'cokoladarnica') { // sanduk s pločicama čokolade
        ctx.fillStyle = '#8a5a35'; ctx.fillRect(bcx - 40, bcy + 2, 18, 8); ctx.fillStyle = '#4a2716';
        for (let i = 0; i < 3; i++) ctx.fillRect(bcx - 38 + i * 5.5, bcy - 2 - (i % 2) * 2, 4.5, 6);
      } else if (k === 'parfumerija') { // bočice u boji
        for (const [ox, c] of [[-38, '#e07ab0'], [-30, '#8fc7e8'], [-22, '#f1cf6a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(bcx + ox, bcy + 6, 3.6, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#d9b25a'; ctx.fillRect(bcx + ox - 1.5, bcy - 2, 3, 4); }
      } else if (k === 'krojacnica') { // lutka s haljinom
        const px = bcx - 32, py = bcy + 8; ctx.fillStyle = '#6b4a2c'; ctx.fillRect(px - 1, py - 8, 2, 10);
        ctx.fillStyle = '#d64a6a'; ctx.beginPath(); ctx.moveTo(px - 3, py - 24); ctx.lineTo(px + 3, py - 24); ctx.lineTo(px + 2, py - 17); ctx.lineTo(px + 8, py - 5); ctx.lineTo(px - 8, py - 5); ctx.lineTo(px - 2, py - 17); ctx.closePath(); ctx.fill();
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
      const g = box(o.x, o.y, 2, 2, hl >= 5 ? ['#fbf3df', '#e6d8b4'] : hl >= 4 ? ['#fff8ea', '#ead9bd'] : hl >= 3 ? ['#efe2c2', '#d6c7a2'] : ['#f1e8d4', '#d9ccb0'], hl >= 5 ? ['#3f6fa0', '#2d557f'] : ['#c8553b', '#a3402b'], hgt, 24);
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
      if (fest) { wreath(rx, ry - 14); xmasTree(g.Rp[0] - 1, g.Rp[1] + 8); }
      if (hl >= 3) { // kula na stražnjem kutu i zastava koja se vije
        const k = tower;
        const fx = k.apex[0], fy = k.apex[1];
        ctx.strokeStyle = '#4a3b28'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 26); ctx.stroke();
        const wv = Math.sin((t || 0) / 300) * 2;
        ctx.fillStyle = '#d6332f'; ctx.beginPath(); ctx.moveTo(fx, fy - 26); ctx.quadraticCurveTo(fx + 9, fy - 24 + wv, fx + 18, fy - 22); ctx.lineTo(fx, fy - 16); ctx.fill();
        ctx.fillStyle = '#3d6f97'; ctx.fillRect(k.Lp[0] + 8, k.Lp[1] - hgt - 20, 4, 8);
      }
      if (hl >= 4) { // vila: terasa sa stupovima ispred vrata i bazen
        for (let i = 0; i < 4; i++) { const px = rx - 17 + i * 11, py = ry + 13 - i * 5.5; ctx.fillStyle = '#fffdf5'; ctx.fillRect(px, py - 24, 3.5, 24); }
        ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(rx - 20, ry - 9); ctx.lineTo(rx + 20, ry - 29); ctx.lineTo(rx + 20, ry - 34); ctx.lineTo(rx - 20, ry - 14); ctx.closePath(); ctx.fill();
        const [bx, by] = iso(o.x + 1.35, o.y + 1.75); ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.ellipse(bx, by, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#46b6d8'; ctx.beginPath(); ctx.ellipse(bx, by, 12, 5.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(bx + Math.sin((t || 0) / 700) * 3, by, 5, 1.8, 0, 0, Math.PI); ctx.stroke();
      }
      if (hl >= 5) { // dvorac: dvije tanke kule sa zlatnim vrhom
        for (const [px, py] of [[g.Lp[0] + 5, g.Lp[1]], [g.Rp[0] - 5, g.Rp[1]]]) {
          ctx.fillStyle = '#f3e7c8'; ctx.fillRect(px - 6, py - hgt - 22, 12, hgt + 22); ctx.fillStyle = '#dccda5'; ctx.fillRect(px, py - hgt - 22, 6, hgt + 22);
          ctx.fillStyle = '#3f6fa0'; ctx.beginPath(); ctx.moveTo(px - 9, py - hgt - 21); ctx.lineTo(px, py - hgt - 44); ctx.lineTo(px + 9, py - hgt - 21); ctx.fill();
          ctx.fillStyle = '#ffd65a'; ctx.beginPath(); ctx.arc(px, py - hgt - 45, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // 🏛️ Arena na Brijunu (v2.52): rimski amfiteatar koji raste s fazama obnove (0 = ruševina, 10 = cijela sa zastavama)
    function drawArena(o, t) {
      const A = farm.ar || { l: 0 }, l = A.l || 0, now = nowFn(), [cx, cy] = iso(o.x + 2, o.y + 2), RX = 94, RY = 47, N = 40;
      const build = A.e && now < A.e, ev = A.ev && now < A.ev.e ? A.ev : null;
      shadow(cx, cy + 2, RX + 6);
      // koliko je visok zid na segmentu i (kut 0 = desno, raste prema dolje): prizemlje pa kat, zapad prije istoka
      const T1 = 25, T2 = 22, tier = i => {
        const a = (i + 0.5) / N, h = hash(i, 77); // a 0,25 = prednja strana, 0,5 = lijeva
        const west = a > 0.25 && a < 0.75;
        const one = l >= 4 || (l === 3 && (west || h > 0.6)) || (l === 2 && h > 0.45) || (l === 1 && h > 0.85);
        const two = l >= 8 || (l >= 6 && (west || h > 0.55)) || (l === 5 && h > 0.5);
        return one && two && l >= 5 ? 2 : one ? 1 : 0;
      };
      const pt = (i, k, z) => { const a = i / N * Math.PI * 2; return [cx + Math.cos(a) * RX * k, cy + Math.sin(a) * RY * k - z]; };
      const quad = (p, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let q = 1; q < p.length; q++) ctx.lineTo(p[q][0], p[q][1]); ctx.closePath(); ctx.fill(); };
      const seg = (i, back) => {
        const n = tier(i), h = n === 2 ? T1 + T2 + (l >= 10 ? 6 : 0) : n === 1 ? T1 : 4 + hash(i, 5) * 5, k = back ? 0.93 : 1;
        const lum = 74 + 12 * Math.cos((i + 0.5) / N * Math.PI * 2 - 2.6) - (back ? 9 : 0);
        const a = pt(i, k, 0), b = pt(i + 1, k, 0), c = pt(i + 1, k, h), d = pt(i, k, h);
        quad([a, b, c, d], `hsl(40, 30%, ${lum}%)`);
        const hole = (z, hh) => { // luk
          const x1 = a[0] + (b[0] - a[0]) * 0.24, y1 = a[1] + (b[1] - a[1]) * 0.24, x2 = a[0] + (b[0] - a[0]) * 0.76, y2 = a[1] + (b[1] - a[1]) * 0.76;
          ctx.fillStyle = ev && (i + Math.floor(t / 500)) % 3 === 0 ? '#ffcf6a' : back ? '#8a7a5e' : '#5a4b37';
          ctx.beginPath(); ctx.moveTo(x1, y1 - z); ctx.lineTo(x1, y1 - z - hh * 0.65); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - z - hh * 1.25, x2, y2 - z - hh * 0.65); ctx.lineTo(x2, y2 - z); ctx.closePath(); ctx.fill();
        };
        if (n >= 1) hole(1, T1 - 8);
        if (n >= 2) hole(T1 + 2, T2 - 8);
        ctx.strokeStyle = 'rgba(110,90,60,.45)'; ctx.lineWidth = 1;
        for (let q = 1; q <= n; q++) { const z = q === 1 ? T1 : T1 + T2; ctx.beginPath(); ctx.moveTo(a[0], a[1] - z); ctx.lineTo(b[0], b[1] - z); ctx.stroke(); }
        const e = pt(i + 1, k - 0.07, h), g = pt(i, k - 0.07, h); quad([d, c, e, g], `hsl(42, 34%, ${Math.min(92, lum + 10)}%)`); // debljina zida
      };
      const el = (k, c, z) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, cy - (z || 0), RX * k, RY * k, 0, 0, Math.PI * 2); ctx.fill(); };
      el(0.98, l ? '#cdbf9f' : '#a9a27c');
      for (let i = N / 2; i < N; i++) seg(i, true); // stražnja polovica
      if (l >= 6) { for (const [k, c] of [[0.84, '#e4d8bb'], [0.75, '#cfc09c'], [0.66, '#e4d8bb'], [0.57, '#cfc09c']]) el(k, c, 6 * (k - 0.4)); }
      el(0.48, '#e0c588'); ctx.strokeStyle = 'rgba(120,95,50,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
      if (l >= 8) { ctx.fillStyle = '#6d5a3c'; ctx.fillRect(cx - 10, cy - 1.5, 20, 3); } // ulaz u podzemlje
      if (!l) for (const [ox, oy, w] of [[-40, 6, 12], [22, -8, 16], [46, 10, 10], [-12, 16, 14], [-54, -6, 9]]) { ctx.fillStyle = '#cfc4a8'; ctx.fillRect(cx + ox, cy + oy - 6, w, 7); ctx.fillStyle = '#a99d80'; ctx.fillRect(cx + ox, cy + oy, w, 3); }
      if (ev) { // priredba: pozornica i publika
        ctx.fillStyle = '#7a3b2a'; ctx.beginPath(); ctx.ellipse(cx, cy, 20, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(emo(F.EVENTS[ev.k].e), cx - 11, cy - 22 + Math.sin(t / 250) * 2, 22, 22);
        for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, k = 0.6 + (i % 3) * 0.08; ctx.fillStyle = ['#e0574a', '#4a8fd0', '#f0c04a', '#6bb35a', '#b07ad0'][i % 5]; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * RX * k, cy + Math.sin(a) * RY * k - 4 - Math.abs(Math.sin(t / 300 + i)) * 2, 2.4, 0, Math.PI * 2); ctx.fill(); }
      }
      for (let i = 0; i < N / 2; i++) seg(i, false); // prednja polovica
      const top = T1 + (l >= 5 ? T2 : 0);
      if (l >= 7) for (const a of [0.09, 0.41, 0.59, 0.91]) { // četiri kule
        const [px, py] = pt(a * N, 1.02, 0), h = top + 14;
        ctx.fillStyle = '#e6dabd'; ctx.fillRect(px - 8, py - h, 8, h); ctx.fillStyle = '#c8b990'; ctx.fillRect(px, py - h, 8, h);
        ctx.fillStyle = '#5a4b37'; ctx.fillRect(px - 5, py - h + 6, 3, 7); ctx.fillRect(px + 2, py - h + 6, 3, 7);
        ctx.fillStyle = '#f2e9d2'; ctx.fillRect(px - 9.5, py - h - 3, 19, 4);
        if (l >= 9) { ctx.strokeStyle = '#4a3b28'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, py - h - 3); ctx.lineTo(px, py - h - 24); ctx.stroke(); const w = Math.sin(t / 300 + a * 9) * 2; ctx.fillStyle = a < 0.5 ? '#d6332f' : '#2f6fb5'; ctx.beginPath(); ctx.moveTo(px, py - h - 24); ctx.quadraticCurveTo(px + 8, py - h - 21 + w, px + 15, py - h - 19); ctx.lineTo(px, py - h - 13); ctx.fill(); }
      }
      if (build) { // skela i majstor
        ctx.strokeStyle = '#8a6a3e'; ctx.lineWidth = 1.8; const [px, py] = pt(N * 0.33, 1.03, 0);
        ctx.beginPath(); for (let q = 0; q < 3; q++) { ctx.moveTo(px + q * 14, py + q * 5); ctx.lineTo(px + q * 14, py + q * 5 - top - 8); } for (let z = 12; z < top + 8; z += 14) { ctx.moveTo(px - 3, py - z); ctx.lineTo(px + 31, py + 10 - z); } ctx.stroke();
        ctx.drawImage(emo('👷'), px + 6, py - top * 0.6 - 16, 18, 18);
        const h = (F.ARENA[l + 1] || { h: 1 }).h * F.H; bar(cx, cy + RY + 4, 1 - (A.e - now) / h, '#ffd65a');
      }
      if (!ro && A.ev && now >= A.ev.e) bubble(cx, cy - top - 14, '🪙', t);
      else if (ro && ev) bubble(cx, cy - top - 14, '🎟️', t);
    }
    // ⛵ luka na Brijunu: lučka kućica, mul (u podlozi) i brodovi koji su u luci
    function drawShip(x, y, t, id, load) {
      ctx.save(); ctx.translate(x, y + Math.sin(t / 420 + id) * 1.4);
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(0, 1, 26, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4a26'; ctx.beginPath(); ctx.moveTo(-24, -10); ctx.lineTo(24, -10); ctx.quadraticCurveTo(22, 1, 14, 1); ctx.lineTo(-15, 1); ctx.quadraticCurveTo(-24, -2, -24, -10); ctx.fill();
      ctx.fillStyle = '#f3e7c8'; ctx.fillRect(-24, -12, 48, 3);
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(-1, -48, 2.4, 38);
      const w = Math.sin(t / 500 + id) * 2; ctx.fillStyle = ['#f7f1e0', '#f5dfc0', '#dfeaf5'][id % 3]; ctx.beginPath(); ctx.moveTo(1, -46); ctx.quadraticCurveTo(20 + w, -30, 19, -15); ctx.lineTo(1, -15); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2, -42); ctx.quadraticCurveTo(-13 + w, -28, -14, -15); ctx.lineTo(-2, -15); ctx.fill();
      ctx.fillStyle = ['#c8432f', '#2f6fb5', '#3f8a4a'][id % 3]; ctx.fillRect(1, -27, 17, 4);
      if (load) { ctx.fillStyle = '#c99a4f'; ctx.fillRect(-20, -18, 8, 7); ctx.fillStyle = '#e8e4da'; ctx.fillRect(-11, -17, 7, 6); }
      ctx.restore();
    }
    function drawPort(o, t) {
      const now = nowFn(), v = (farm.br && farm.br.v) || [];
      // brodovi uz mul: sidrište za svaki brod; onaj koji je na putu se ne vidi
      [[-3.4, -0.2], [-1.5, -0.4], [-2.4, 2.6]].forEach(([du, dv], i) => {
        if (i >= v.length || (v[i] && now < v[i].e)) return;
        const [x, y] = iso(o.x + du, o.y + dv); drawShip(x, y, t, i, !!v[i]);
        if (v[i] && !ro) bubble(x, y - 48, '📦', t);
      });
      const g = box(o.x + 0.35, o.y + 0.2, 1.4, 1.6, ['#f4ead2', '#d8caa8'], ['#2f7f95', '#226274'], 28, 14);
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2, lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2;
      ctx.fillStyle = '#6b4a2c'; ctx.beginPath(); ctx.moveTo(dx - 6, dy + 3); ctx.lineTo(dx + 6, dy - 3); ctx.lineTo(dx + 6, dy - 19); ctx.lineTo(dx - 6, dy - 13); ctx.fill();
      ctx.drawImage(emo('⚓'), lx - 8, ly - 24, 16, 16);
      for (const [ox, oy, c] of [[34, 14, '#a8743f'], [42, 8, '#c99a4f'], [38, 4, '#8a5a35']]) { ctx.fillStyle = c; ctx.fillRect(g.cx + ox - 5, g.cy + oy - 9, 10, 9); }
    }
    // 🦓 v2.53: safari nastamba 3 × 3: ograda, tlo i životinje koje šeću; rijetke boje su obojene
    const SAF_LOOK = { paun: ['#8fbf5a', 20], ljama: ['#b9b46a', 26], zebra: ['#c9b35f', 28], deva: ['#dcc182', 30], zirafa: ['#b7b45c', 38], slon: ['#c2a568', 38] };
    const TINT = [null, 'rgba(235,90,160,.42)', 'rgba(255,255,255,.62)', 'rgba(255,196,20,.6)'], tinted = new Map();
    function safEmo(e, v) {
      if (!TINT[v]) return emo(e);
      const key = e + v; let c = tinted.get(key);
      if (!c) {
        c = document.createElement('canvas'); c.width = c.height = 72; const x = c.getContext('2d');
        x.drawImage(emo(e), 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = TINT[v]; x.fillRect(0, 0, 72, 72); tinted.set(key, c);
      }
      return c;
    }
    function drawSafari(o, t) {
      const Z = farm.sf && farm.sf.z[o.i], A = F.SAFARI[o.i], now = nowFn(); if (!Z || !A) return;
      const [col, sz] = SAF_LOOK[o.i] || SAF_LOOK.zebra, [cx, cy] = iso(o.x + 1.5, o.y + 1.5), K = 2.8, fed = Z.g > now;
      diamond(cx, cy, K, col);
      const P = (u, v) => iso(o.x + u, o.y + v);
      for (let i = 0; i < 7; i++) { const [x, y] = P(0.4 + hash(i, o.x) * 2.2, 0.4 + hash(i, o.y + 9) * 2.2); ctx.fillStyle = i % 2 ? 'rgba(90,120,50,.45)' : 'rgba(120,95,50,.3)'; ctx.beginPath(); ctx.ellipse(x, y, 6, 2.6, 0, 0, Math.PI * 2); ctx.fill(); }
      const [wx, wy] = P(0.8, 2.2); ctx.fillStyle = '#8c8570'; ctx.beginPath(); ctx.ellipse(wx, wy, 15, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5bb7d6'; ctx.beginPath(); ctx.ellipse(wx, wy, 12, 5.2, 0, 0, Math.PI * 2); ctx.fill();
      const [fx, fy] = P(2.3, 0.8); ctx.fillStyle = '#7a5532'; ctx.fillRect(fx - 10, fy - 6, 20, 6); if (fed) { ctx.fillStyle = '#e8cf7a'; ctx.beginPath(); ctx.ellipse(fx, fy - 6, 9, 4, 0, 0, Math.PI * 2); ctx.fill(); }
      const k = K, pts = [[cx, cy - HH * k], [cx + HW * k, cy], [cx, cy + HH * k], [cx - HW * k, cy]];
      const side = i => { // jedna strana ograde
        const [a, b] = pts[i], [c, d] = pts[(i + 1) % 4]; ctx.strokeStyle = '#8a6136'; ctx.lineWidth = 2.2;
        for (const z of [6, 13]) { ctx.beginPath(); ctx.moveTo(a, b - z); ctx.lineTo(c, d - z); ctx.stroke(); }
        ctx.fillStyle = '#6f4b27'; for (let q = 0; q <= 4; q++) ctx.fillRect(a + (c - a) * q / 4 - 1.6, b + (d - b) * q / 4 - 16, 3.2, 16);
      };
      side(3); side(0);
      // životinje: svaka polako šeće između nasumičnih točaka
      const kid = Z.b && now >= Z.b.e, all = Z.v.map((v, i) => [v, i, sz]); if (kid) all.push([Z.b.v || 0, 9, sz * 0.62]);
      all.map(([v, i, s]) => {
        const per = 9 + hash(i, 3) * 5, T = t / 1000 + i * 5.7, n = Math.floor(T / per), q = Math.min(1, (T / per - n) / 0.55), e = q * q * (3 - 2 * q);
        const fr = z => { const h = Math.sin(z) * 43758.5453; return h - Math.floor(h); }, at = m => [0.5 + fr(m * 12.9898 + i * 78.233) * 2, 0.5 + fr(m * 39.346 + i * 11.135) * 2], a = at(n), b = at(n + 1);
        const u = a[0] + (b[0] - a[0]) * e, w = a[1] + (b[1] - a[1]) * e, [x, y] = P(u, w);
        return { v, s, x, y, right: b[0] - a[0] - (b[1] - a[1]) > 0, hop: q < 1 ? Math.abs(Math.sin(t / 170 + i)) * 2 : 0 };
      }).sort((a, b) => a.y - b.y).forEach(a => {
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(a.x, a.y + 1, a.s * 0.36, a.s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(a.x, a.y - a.hop); if (a.right) ctx.scale(-1, 1); ctx.drawImage(safEmo(A.e, a.v), -a.s / 2, -a.s * 0.92, a.s, a.s); ctx.restore();
        if (a.v === 3 && Math.sin(t / 300 + a.x) > 0) ctx.drawImage(emo('✨'), a.x + a.s * 0.2, a.y - a.s, 11, 11);
      });
      // posjetitelji uz ogradu, dok su životinje site
      if (fed) for (let i = 0; i < Math.min(5, 1 + Z.v.length); i++) { const q = 0.15 + i * 0.17, [x, y] = P(3.02, 0.2 + q * 2.8); ctx.drawImage(emo(PEOPLE[(i + o.x) % PEOPLE.length]), x - 6.5, y - 13 - Math.abs(Math.sin(t / 400 + i * 2)) * 1.5, 13, 13); }
      side(1); side(2);
      if (!ro) { if (kid) bubble(cx, cy - 34, '🍼', t); else if (!fed) bubble(cx, cy - 34, '🥕', t); }
    }
    // ⛏️ v2.54: kamenolom (jama u stepenicama, dizalica i radnici), iskopine (jarci i šator) i muzej (stupovi i zabat)
    const stone = (x, y, s, c) => { ctx.fillStyle = c || '#a9a69b'; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s * 0.7, y - s * 0.9); ctx.lineTo(x + s * 0.3, y - s * 1.15); ctx.lineTo(x + s, y - s * 0.3); ctx.lineTo(x + s * 0.7, y + s * 0.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(x - s * 0.7, y - s * 0.9); ctx.lineTo(x + s * 0.3, y - s * 1.15); ctx.lineTo(x, y - s * 0.5); ctx.closePath(); ctx.fill(); };
    function drawKam(o, t) {
      const K = farm.kam, now = nowFn(); if (!K) return;
      const [cx, cy] = iso(o.x + 1.5, o.y + 1.5), J = K.j, work = J && now < J.e;
      diamond(cx, cy, 2.85, '#b9b2a0'); // rub pa sve dublje stepenice
      ['#d8d3c4', '#a8a294', '#c9c4b5', '#8f897c', '#b5b0a2'].forEach((c, i) => diamond(cx, cy + i * 3, 2.4 - i * 0.36, c));
      for (let i = 0; i < 5 + K.l * 2; i++) { const a = hash(i, 41) * 6.28; stone(cx + Math.cos(a) * (62 + hash(i, 5) * 14), cy + Math.sin(a) * (30 + hash(i, 6) * 6), 4 + hash(i, 7) * 4, i % 3 ? '#a9a69b' : '#d4d0c4'); }
      const [kx, ky] = iso(o.x + 0.5, o.y + 1.2), sw = work ? Math.sin(t / 900) * 5 : 0; // dizalica
      ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx, ky - 50); ctx.lineTo(kx + 42, ky - 60); ctx.moveTo(kx, ky - 28); ctx.lineTo(kx + 19, ky - 55); ctx.stroke();
      ctx.strokeStyle = '#4a3b28'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(kx + 41, ky - 60); ctx.lineTo(kx + 41 + sw, ky - 26); ctx.stroke(); stone(kx + 41 + sw, ky - 18, 7, '#dedacd');
      if (work) [[1.3, 1.9], [2, 1.5], [1.6, 1.2]].forEach(([u, v], i) => { const [x, y] = iso(o.x + u, o.y + v); ctx.drawImage(emo('👷'), x - 9, y - 10, 18, 18); ctx.save(); ctx.translate(x + 9, y - 1); ctx.rotate(Math.sin(t / 160 + i * 2) * 0.6); ctx.drawImage(emo('⛏️'), -6, -9, 13, 13); ctx.restore(); });
      if (J && now >= J.e) { for (let i = 0; i < 6; i++) stone(cx - 16 + (i % 3) * 16, cy + 6 - Math.floor(i / 3) * 9, 8, i % 2 ? '#c9c4b5' : '#dedacd'); if (!ro) bubble(cx, cy - 24, '🪨', t); }
      if (work && !ro && J.k) bar(cx, cy + 40, 1 - (J.e - now) / (F.SMJENE[J.k].h * F.H), '#ffd65a');
    }
    function drawIsk(o, t) {
      const S = farm.isk; if (!S) return;
      const [cx, cy] = iso(o.x + 1.5, o.y + 1.5), P = (u, v) => iso(o.x + u, o.y + v), g = S.g || [];
      diamond(cx, cy, 2.85, '#d9bd84', '#b4935a');
      const N = 5, c0 = 0.75, st = 0.4; // mreža nalazišta: iskopana polja su tamnija, nalazi vire
      for (let i = 0; i < N * N; i++) {
        const [x, y] = P(c0 + st * (i % N + 0.5), c0 + st * (Math.floor(i / N) + 0.5)), v = g[i], dug = v != null || (ro && hash(i, 8) > 0.5);
        diamond(x, y, st * 0.92, dug ? '#8d6a3c' : '#cdab6d', 'rgba(90,65,30,.35)');
        if (F.ART[v]) ctx.drawImage(emo(F.ART[v].e), x - 7, y - 10, 14, 14);
      }
      ctx.fillStyle = '#6f4b27'; for (const [u, v] of [[0.7, 0.7], [2.8, 0.7], [0.7, 2.8], [2.8, 2.8]]) { const [x, y] = P(u, v); ctx.fillRect(x - 1.2, y - 9, 2.4, 9); }
      ctx.strokeStyle = 'rgba(240,235,215,.9)'; ctx.lineWidth = 1; ctx.beginPath(); [[0.7, 0.7], [2.8, 0.7], [2.8, 2.8], [0.7, 2.8], [0.7, 0.7]].forEach(([u, v], i) => { const [x, y] = P(u, v); i ? ctx.lineTo(x, y - 7) : ctx.moveTo(x, y - 7); }); ctx.stroke();
      const [tx, ty] = P(0.35, 1.7); // šator arheologa
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(tx - 18, ty + 4); ctx.lineTo(tx, ty - 26); ctx.lineTo(tx + 6, ty + 10); ctx.fill(); ctx.fillStyle = '#cbb88e'; ctx.beginPath(); ctx.moveTo(tx, ty - 26); ctx.lineTo(tx + 20, ty + 2); ctx.lineTo(tx + 6, ty + 10); ctx.fill(); ctx.fillStyle = '#6d5536'; ctx.beginPath(); ctx.moveTo(tx - 7, ty + 6.5); ctx.lineTo(tx - 1, ty - 12); ctx.lineTo(tx + 1, ty + 8.5); ctx.fill();
      const [hx, hy] = P(2.85, 1.6 + Math.sin(t / 2600) * 0.7); ctx.drawImage(emo('🧑‍🌾'), hx - 8, hy - 15, 16, 16);
      if (!ro && S.t && F.iskLop(farm, nowFn()).n >= F.ISK.max) bubble(cx, cy - 24, '⛏️', t);
    }
    function drawMuz(o, t) {
      const M = farm.muz; if (!M) return;
      const [cx, cy] = iso(o.x + 1.5, o.y + 1.5), H1 = 34 + M.l * 4;
      diamond(cx, cy, 2.85, '#d9d2bf', '#b3aa92'); diamond(cx, cy - 4, 2.55, '#ece6d6', '#c4bba3');
      ctx.save(); ctx.translate(0, -4);
      const g = box(o.x + 0.4, o.y + 0.4, 2.2, 2.2, ['#e9e2cf', '#d2c8ad'], ['#b5654a', '#94503a'], H1, 13);
      const face = (A, B, c1, c2) => { // stupovi po pročelju, pa bijeli vijenac na vrhu
        for (let i = 0; i < 6; i++) { const q = (i + 0.5) / 6, x = A[0] + (B[0] - A[0]) * q, y = A[1] + (B[1] - A[1]) * q; ctx.fillStyle = 'rgba(70,55,35,.28)'; ctx.fillRect(x + 2, y - H1 + 7, 3, H1 - 8); ctx.fillStyle = c1; ctx.fillRect(x - 3, y - H1 + 6, 6, H1 - 6); ctx.fillStyle = c2; ctx.fillRect(x + 1, y - H1 + 6, 2, H1 - 6); }
        ctx.fillStyle = '#fbf7ea'; ctx.beginPath(); ctx.moveTo(A[0], A[1] - H1 - 1); ctx.lineTo(B[0], B[1] - H1 - 1); ctx.lineTo(B[0], B[1] - H1 + 7); ctx.lineTo(A[0], A[1] - H1 + 7); ctx.fill();
      };
      face(g.Lp, g.Bp, '#fffaf0', '#d9d0b8'); face(g.Bp, g.Rp, '#f1ead8', '#c4b99c');
      const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2; ctx.fillStyle = '#5b3a22'; ctx.beginPath(); ctx.moveTo(dx - 7, dy + 3.5); ctx.lineTo(dx + 7, dy - 3.5); ctx.lineTo(dx + 7, dy - 25); ctx.lineTo(dx - 7, dy - 18); ctx.fill();
      const lx = (g.Lp[0] + g.Bp[0]) / 2, ly = (g.Lp[1] + g.Bp[1]) / 2; // plakati izložbe
      ['#b3372f', '#2f6fb5'].forEach((c, i) => { const x = lx - 17 + i * 28, y = ly - 9 + i * 14; ctx.fillStyle = c; ctx.fillRect(x, y - H1 + 12, 10, 19); ctx.drawImage(emo(i ? '🦖' : '🏺'), x + 0.5, y - H1 + 15, 9, 9); });
      ctx.restore();
      const n = ro ? M.n : F.artN(farm); // posjetitelji, više predmeta = više ljudi
      for (let i = 0; i < Math.min(5, Math.ceil(n / 4)); i++) { const [x, y] = iso(o.x + 2.85, o.y + 0.7 + i * 0.45); ctx.drawImage(emo(PEOPLE[(i * 3 + 1) % PEOPLE.length]), x - 6.5, y - 13 - Math.abs(Math.sin(t / 420 + i * 2)) * 1.5, 13, 13); }
      if (!ro && n && F.muzCash(farm, nowFn()) >= F.muzRate(farm) * F.MUZ_H * 0.98) bubble(cx, cy - H1 - 26, '🪙', t);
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
    // ---------- ⚔️ v2.50: bitka uživo (simulacija je Farma.bkStep, ovdje se samo vrti u stvarnom vremenu i crta) ----------
    let bat = null; // { B, t0, idx: { 'x,y': zgrada }, fx: [], sel, flash, onEnd, ended, now }
    const TK = (F.BK ? F.BK.dt : 0.1) * 1000; // trajanje tika (ms)
    /** koliko je ostalo od zgrade (1 = cijela, 0 = srušena) ili null ako nema bitke */
    function batHp(x, y) {
      if (!bat) return null;
      const s = bat.idx[x + ',' + y]; if (!s) return null;
      return s.hp <= 0 ? 0 : s.hp / s.mx;
    }
    function batTick(now) {
      const B = bat.B;
      if (!bat.ended) {
        const want = Math.min(B.T, Math.floor((now - bat.t0) / TK));
        let n = 0;
        while (!B.over && B.t < want && n++ < 2000) {
          for (const u of B.U) { u.ox = u.x; u.oy = u.y; }
          F.bkStep(B);
          for (const e of B.fx) { e.at = bat.t0 + e.t * TK; bat.fx.push(e); if (e.k === 'boom' || e.k === 'trap' || (e.k === 'down' && e.sw > 1)) bat.shake = { at: e.at, p: e.k === 'down' ? 5 : 3 }; }
          B.fx.length = 0;
        }
        if (B.over) { bat.ended = true; bat.endAt = now; const cb = bat.onEnd; if (cb) setTimeout(cb, 0); }
      }
      if (bat.fx.length > 300) bat.fx.splice(0, bat.fx.length - 300);
    }
    /** položaj vojnika na ekranu (između dva tika) */
    function uPos(u, now) {
      const B = bat.B, a = bat.ended ? 1 : Math.max(0, Math.min(1, (now - bat.t0) / TK - B.t + 1));
      const ox = u.ox == null ? u.x : u.ox, oy = u.oy == null ? u.y : u.oy;
      return [ox + (u.x - ox) * a, oy + (u.y - oy) * a];
    }
    function hpBar(o, v) { if (v == null || v >= 1) return; const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2), top = cy - (o.sw > 1 ? 70 : 46); bar(cx, top, v, v > 0.5 ? '#7fd14a' : v > 0.25 ? '#ffc93c' : '#ff5a3c'); if (v > 0) dmgFx(cx, top + 22, v, o.x * 7 + o.y); }
    /** oštećena zgrada: dim, a kad je jako oštećena i vatra */
    function dmgFx(cx, cy, v, seed) {
      const t = performance.now();
      if (v < 0.7) for (let i = 0; i < 3; i++) {
        const q = ((t / 1400) + i / 3 + seed * 0.13) % 1;
        ctx.globalAlpha = 0.5 * (1 - q); ctx.fillStyle = v < 0.35 ? '#3b3632' : '#8b8580';
        ctx.beginPath(); ctx.arc(cx + Math.sin(q * 5 + i) * 6 + (i - 1) * 6, cy - q * 30, 4 + q * 9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (v < 0.4) for (let i = 0; i < 3; i++) {
        const fl = Math.sin(t / 70 + i * 2 + seed) * 2, x = cx + (i - 1) * 8, y = cy + 6 + (i % 2) * 3;
        ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.quadraticCurveTo(x - 4, y - 8, x + fl * 0.5, y - 13 - fl); ctx.quadraticCurveTo(x + 4, y - 8, x + 4, y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd34e'; ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.quadraticCurveTo(x - 2, y - 5, x + fl * 0.3, y - 8 - fl * 0.5); ctx.quadraticCurveTo(x + 2, y - 5, x + 2, y); ctx.closePath(); ctx.fill();
      }
    }
    function rubble(o, t) {
      const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2);
      diamond(cx, cy, o.sw * 0.8, 'rgba(110,100,85,.75)', 'rgba(60,50,40,.5)');
      ctx.fillStyle = '#8d8576';
      for (let i = 0; i < 5 * o.sw; i++) { const h = hash(o.x * 7 + i, o.y * 3 + i); ctx.beginPath(); ctx.ellipse(cx + (h - 0.5) * 30 * o.sw, cy + (hash(i, o.x) - 0.5) * 12 * o.sw, 3 + h * 4, 2 + h * 2, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t / 400 + o.x); ctx.drawImage(emo('💨'), cx - 10, cy - 30 - (t / 60 % 10), 20, 20); ctx.globalAlpha = 1;
    }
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
    /** kamo gleda obrana u bitki: { s (zgrada u bitki), u (meta), f (1 desno / -1 lijevo), ang (kut na ekranu) } */
    function aim(o) {
      const out = { f: 1, u: null, s: null, ang: null };
      if (!bat) return out;
      const s = bat.idx[o.x + ',' + o.y]; if (!s) return out;
      out.s = s;
      if (!s.tu || s.hp <= 0) return out;
      const u = bat.B.U.find(q => q.id === s.tu && q.hp > 0); if (!u) return out;
      const [ax, ay] = iso(o.x + 0.5, o.y + 0.5), p = uPos(u, performance.now()), [bx, by] = iso(p[0], p[1]);
      out.u = u; out.f = bx >= ax ? 1 : -1; out.ang = Math.atan2(by - ay + 6, bx - ax);
      return out;
    }
    function drawDef(o, t) {
      const q = farm.vb && farm.vb.o[o.i]; if (!q) return;
      const k = q[0], D = F.DEF[k], l = q[3] || 1, v = batHp(o.x, o.y);
      if (!D) return;
      if (D.trap) { if (bat ? v !== 0 : ro) return; if (v === 0) { const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.drawImage(emo('💥'), cx - 10, cy - 18, 20, 20); return; } const [cx, cy] = iso(o.x + 0.5, o.y + 0.5); ctx.fillStyle = 'rgba(40,30,20,.55)'; ctx.beginPath(); ctx.ellipse(cx, cy, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7a5532'; ctx.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx - 10, cy + i * 3); ctx.lineTo(cx + 10, cy - i * 3); ctx.stroke(); } return; }
      if (v === 0) return rubble(o, t);
      if (D.wall) {
        drawWall(o, l, t);
      } else if (k === 'kula' || k === 'ulje') {
        // v2.50: kamena kula s drvenom platformom; na kuli strijelac (ili kotao s vrelim uljem) koji se okreće prema meti
        const A = aim(o), hgt = 34 + l * 4, fired = A.s && A.s.c > A.s.cd - 4;
        const g = box(o.x + 0.2, o.y + 0.2, 0.6, 0.6, k === 'ulje' ? ['#bfae94', '#a39276'] : ['#d6ccb4', '#bab097'], ['#8a6a3e', '#6f5330'], hgt, 1);
        ctx.fillStyle = '#2e2a24'; ctx.fillRect(g.cx - 2, g.cy - g.hgt * 0.62, 4, 7);
        ctx.fillStyle = k === 'ulje' ? '#cdbd9f' : '#e1d8c2'; for (const i of [-1, 0, 1]) ctx.fillRect(g.cx + i * 8 - 2.5, g.apex[1] - 3, 5, 5);
        if (k === 'kula') drawTroop('strijelac', g.cx, g.apex[1] + 3, t, A.f, false, !!A.u, 0, o.x * 31 + o.y, 0.85);
        else {
          ctx.save(); ctx.translate(g.cx, g.apex[1] - 2); ctx.rotate(fired ? A.f * 0.5 : 0);
          ctx.fillStyle = '#2b2b2f'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI); ctx.lineTo(-8, -5); ctx.ellipse(0, -5, 8, 3.2, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ff8a1a'; ctx.beginPath(); ctx.ellipse(0, -5, 6.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          for (let i = 0; i < 2; i++) { const q = ((t / 900) + i / 2) % 1; ctx.globalAlpha = 0.45 * (1 - q); circ(g.cx + Math.sin(q * 6 + i) * 3, g.apex[1] - 9 - q * 16, 3 + q * 5, '#eee'); } ctx.globalAlpha = 1;
          ctx.drawImage(emo('🔥'), g.cx - 7, g.apex[1] + 4 + Math.sin(t / 200) * 1, 14, 14);
        }
      } else if (k === 'top') {
        // top na drvenom postolju, cijev se okreće prema meti i trzne kad opali
        const A = aim(o), g = box(o.x + 0.1, o.y + 0.1, 0.8, 0.8, ['#b0a68f', '#958b75'], ['#c9bfa8', '#b8ae97'], 8, 1);
        const fired = A.s && A.s.c > A.s.cd - 3, ang = A.ang != null ? A.ang : -0.35, rec = fired ? -4 : 0;
        rr(g.cx - 10, g.cy - 14, 20, 6, 2, '#6e4a28');
        ctx.save(); ctx.translate(g.cx, g.cy - 15); ctx.rotate(ang); ctx.translate(rec, 0);
        rr(-6, -4.5, 22, 9, 4, '#2b2b2f'); rr(14, -5.5, 4, 11, 2, '#3d3d42'); circ(-6, 0, 3.5, '#2b2b2f');
        if (fired) { circ(22, 0, 6, '#ffd34e'); circ(25, 0, 9, 'rgba(220,220,220,.55)'); }
        ctx.restore();
        for (const d of [-7, 7]) { circ(g.cx + d, g.cy - 9, 4.5, '#5a3d22'); circ(g.cx + d, g.cy - 9, 1.4, '#c9a646'); }
      } else {
        // katapult: drveni okvir, krak se zamahne kad baci kamen
        const A = aim(o), g = box(o.x + 0.1, o.y + 0.1, 0.8, 0.8, ['#b0a68f', '#958b75'], ['#c9bfa8', '#b8ae97'], 8, 1);
        const since = A.s ? A.s.cd - A.s.c : 99, arm = since < 4 ? 0.9 : since < 12 ? 0.9 - (since - 4) / 8 * 1.6 : -0.7;
        ctx.lineCap = 'round';
        line(g.cx - 13, g.cy - 8, g.cx + 13, g.cy - 8, 3.5, '#6e4a28'); line(g.cx - 9, g.cy - 8, g.cx - 2, g.cy - 24, 2.5, '#7a5532'); line(g.cx + 9, g.cy - 8, g.cx + 2, g.cy - 24, 2.5, '#7a5532');
        ctx.save(); ctx.translate(g.cx, g.cy - 22); ctx.scale(A.f || 1, 1); ctx.rotate(arm);
        line(8, 0, -18, 0, 3, '#5a3d22'); ctx.fillStyle = '#3e2a14'; ctx.beginPath(); ctx.arc(-18, -2, 4, 0, Math.PI); ctx.fill();
        if (since >= 6) { rr(-21, -8, 7, 6, 2.5, '#8d8576'); }
        ctx.restore();
        rr(g.cx + 6, g.cy - 14, 7, 6, 1.5, '#6d665a');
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
    function walker(i, t, P, period, emoji, sz, hideAt, troop) {
      const T = t / 1000 + i * 7.3, s = Math.floor(T / period), p = T / period - s;
      const A = P(i, s), B = P(i, s + 1), walk = Math.min(1, p / 0.65), e = walk * walk * (3 - 2 * walk);
      if (p > 0.65 && hideAt && hideAt(B)) return; // ušao/la je u kuću
      const ux = A[0] + (B[0] - A[0]) * e, uy = A[1] + (B[1] - A[1]) * e, [sx, sy] = iso(ux, uy);
      if (troop) { drawTroop(troop, sx, sy, t, B[0] - A[0] - (B[1] - A[1]) < 0 ? -1 : 1, walk < 1, false, 0, i, 0.85); return; }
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
        for (let i = 0; i < m; i++) { const k = kinds[Math.floor(i * kinds.length / m)], T = F.TROOPS[k]; if (T && !T.sea) walker(100 + i, t, P, 12 + (i % 3) * 3, T.e, T.sp >= 4 ? 20 : 15, null, k); }
      }
    }
    // 🏙️ v2.60: grad na Novigradu
    let grN = null; // F.grNet: što je spojeno s vijećnicom
    const netOf = () => grN || (grN = F.grNet(farm));
    function drawRoad(o) {
      const [cx, cy] = iso(o.x + 0.5, o.y + 0.5), N = netOf(), on = N.r.has(o.x + ',' + o.y), is = (x, y) => farm.gr.r.some(q => q[0] === x && q[1] === y);
      diamond(cx, cy, 1.02, '#b9b2a3'); diamond(cx, cy, 0.84, on ? '#6d6f74' : '#a08a86');
      ctx.fillStyle = on ? '#6d6f74' : '#a08a86'; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.4;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (is(o.x + dx, o.y + dy)) { // spoj sa susjednom cestom i isprekidana crta
        const p = [[0.42, -0.42], [0.51, -0.42], [0.51, 0.42], [0.42, 0.42]].map(([a, b]) => dx ? [a * dx, b] : [b, a * dy]);
        ctx.beginPath(); p.forEach(([a, b], i) => { const [x, y] = iso(o.x + 0.5 + a, o.y + 0.5 + b); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.fill();
        const [x1, y1] = iso(o.x + 0.5 + dx * 0.16, o.y + 0.5 + dy * 0.16), [x2, y2] = iso(o.x + 0.5 + dx * 0.36, o.y + 0.5 + dy * 0.36);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      if (snow) diamond(cx, cy, 0.84, snowCol(0.25));
    }
    const GR_LOOK = { // zidovi, krov, visina, visina krova
      vijecnica: [['#f6ecd6', '#dccfb2'], ['#b5523a', '#91402c'], 44, 20], vodotoranj: [['#c9d3da', '#a9b5be'], ['#4a86ad', '#376b8d'], 46, 14],
      pekarnica: [['#f7ddb0', '#dfc08c'], ['#d9803a', '#b56526'], 24, 13], skola: [['#f3d9c9', '#d9b9a6'], ['#8c3f34', '#6e2f27'], 30, 14],
      trznica: [['#e4efd6', '#c7d6b4'], ['#5c9a4a', '#477a38'], 22, 14], butik: [['#f5dcea', '#d9bacb'], ['#a14b86', '#7f3869'], 28, 10],
      ambulanta: [['#ffffff', '#dfe6ea'], ['#d2574f', '#ae423b'], 32, 6], kazaliste: [['#efe3f6', '#d0c0dc'], ['#6a4a9a', '#51377a'], 38, 24],
    };
    const GR_KUCA = [null, [['#f3e6cd', '#d8c8a8'], ['#c8604a', '#a64a37'], 16, 14], [['#f1dcc0', '#d5bd9c'], ['#b9593f', '#97452f'], 26, 14], [['#e9d3d0', '#cbb2ae'], ['#7a5a52', '#5f443d'], 38, 12], [['#dbe3ea', '#b9c4ce'], ['#56707f', '#425763'], 56, 5], [['#f8efd9', '#dccfae'], ['#3f7f8d', '#2f626d'], 68, 16]];
    function drawGrad(o, t) {
      const b = farm.gr.b[o.i], B = F.GRAD[o.k], now = nowFn(), linked = netOf().b.has(o.i); if (!b) return;
      let top;
      if (o.k === 'park') {
        const [cx, cy] = iso(o.x + 1, o.y + 1); diamond(cx, cy, 1.9, '#86b45a', '#c9bfa6');
        ctx.fillStyle = '#5fa8c9'; ctx.beginPath(); ctx.ellipse(cx, cy, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
        for (const [e, x, y, s] of [['🌳', -34, 0, 34], ['🌳', 6, -16, 30], ['🌲', 20, 4, 30], ['🌷', -8, 18, 14], ['🪑', -16, 12, 13]]) ctx.drawImage(emo(e), cx + x, cy + y - s + 6, s, s);
        top = cy - 38;
      } else {
        const L = o.k === 'kuca' ? GR_KUCA[b.l] : GR_LOOK[o.k], up = GR_LOOK[o.k] && b.s ? (b.l - 1) * 7 : 0, g = box(o.x + 0.1, o.y + 0.1, 1.8, 1.8, L[0], L[1], L[2] + up, L[3]), hgt = L[2] + up;
        // prozori na oba zida, kat po kat; navečer i zimi neki svijetle
        const rows = Math.max(1, Math.floor((hgt - 6) / 12));
        for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) for (const sd of [0, 1]) {
          if (!r && i === 1 && sd) continue; // tu su vrata
          const A = sd ? g.Bp : g.Lp, Z = sd ? g.Rp : g.Bp, q = (i + 0.7) / 3.4, x = A[0] + (Z[0] - A[0]) * q, y = A[1] + (Z[1] - A[1]) * q - 7 - r * 12, k = sd ? -0.5 : 0.5;
          ctx.fillStyle = hash(o.x * 5 + i + sd * 3, o.y * 7 + r) < 0.35 ? '#ffd97a' : '#4d7594'; ctx.beginPath(); ctx.moveTo(x - 3, y - 3 * k); ctx.lineTo(x + 3, y + 3 * k); ctx.lineTo(x + 3, y + 3 * k - 7); ctx.lineTo(x - 3, y - 3 * k - 7); ctx.fill();
        }
        const dx = (g.Bp[0] + g.Rp[0]) / 2, dy = (g.Bp[1] + g.Rp[1]) / 2;
        ctx.fillStyle = '#5b3d22'; ctx.beginPath(); ctx.moveTo(dx - 4, dy + 2); ctx.lineTo(dx + 4, dy - 2); ctx.lineTo(dx + 4, dy - 14); ctx.lineTo(dx - 4, dy - 10); ctx.fill();
        if (o.k !== 'kuca') { ctx.fillStyle = 'rgba(255,250,235,.95)'; ctx.beginPath(); ctx.arc(g.cx, g.apex[1] + 4, 11, 0, Math.PI * 2); ctx.fill(); ctx.drawImage(emo(B.e), g.cx - 8, g.apex[1] - 4, 16, 16); }
        if (b.s) for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#fff' : L[1][0]; const q = i / 4, x1 = g.Lp[0] + (g.Bp[0] - g.Lp[0]) * q, y1 = g.Lp[1] + (g.Bp[1] - g.Lp[1]) * q - 17, x2 = g.Lp[0] + (g.Bp[0] - g.Lp[0]) * (q + 0.25), y2 = g.Lp[1] + (g.Bp[1] - g.Lp[1]) * (q + 0.25) - 17; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2 - 5, y2 + 6); ctx.lineTo(x1 - 5, y1 + 6); ctx.fill(); } // tenda
        top = g.apex[1] - 6;
      }
      if (ro) return;
      const [cx] = iso(o.x + 1, o.y + 1);
      if (b.e && b.e > now) { const U = o.k === 'kuca' ? F.GRKUCA[b.l + 1] : F.GRSHOP[b.l + 1]; bar(cx, top - 2, 1 - (b.e - now) / (U.m * F.MIN), '#ffd65a'); bubble(cx, top - 4, '👷', t); }
      else if (!linked) bubble(cx, top, '🚧', t);
      else if (b.s && !F.grStock(b)) bubble(cx, top, '📦', t);
      else if (o.k === 'vijecnica' && F.grCash(farm) >= 100) bubble(cx, top, '🪙', t);
    }
    /** građani šeću po spojenim cestama */
    function drawCitizens(t) {
      if (!farm.gr || !farm.gr.n) return;
      const rs = [...netOf().r].map(k => k.split(',').map(Number)); if (!rs.length) return;
      const set = netOf().r, m = Math.min(16, Math.ceil(farm.gr.n / 8));
      for (let i = 0; i < m; i++) {
        const per = 9 + i % 4 * 2, P = (j, s) => { // korak na susjednu cestu, pa natrag: nitko ne hoda kroz zgrade
          const a = rs[Math.floor(hash(j * 31 + 7, Math.floor(s / 2) * 13) * rs.length) % rs.length]; if (s % 2 === 0) return [a[0] + 0.5, a[1] + 0.5];
          let [x, y] = a; const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][(j + s) % 4]; while (set.has((x + d[0]) + ',' + (y + d[1]))) { x += d[0]; y += d[1]; } return [x + 0.5, y + 0.5]; };
        const s = Math.floor((t / 1000 + (200 + i) * 7.3) / per); if (s % 2 === 0) walker(200 + i, t, P, per, PEOPLE[i % PEOPLE.length], 14);
        else { const [x, y] = P(200 + i, s), [sx, sy] = iso(x, y); ctx.drawImage(emo(PEOPLE[i % PEOPLE.length]), sx - 7, sy - 14, 14, 14); }
      }
    }
    // 🧳 v2.59: turisti šeću Brijunom (samo po slobodnim pločicama), a na obilasku stoje ispred onoga što gledaju
    let tuFree = null, tuSpots = [];
    function tuPos(g, t) {
      if (g.e) {
        const o = F.objects(farm).find(q => g.w === 's' ? q.w === 'n' && q.i === g.z : q.w === { a: 'r', m: 'm', j: 'j' }[g.w]);
        if (o) return [o.x + o.sw * (0.3 + 0.4 * hash(g.id, 5)), o.y + o.sh + 0.15, false, 1];
      }
      if (!tuFree) {
        const occ = new Set(); for (const o of F.objects(farm)) for (let y = o.y; y < o.y + o.sh; y++) for (let x = o.x; x < o.x + o.sw; x++) occ.add(x + ',' + y);
        const B = F.BRIJUN; tuFree = [];
        for (let y = B.y; y < B.y + farm.i3; y++) for (let x = B.x; x < B.x + farm.i3; x++) if (!occ.has(x + ',' + y)) tuFree.push([x + 0.5, y + 0.5]);
        if (!tuFree.length) tuFree.push([F.PORT_AT[0] + 1, F.PORT_AT[1] + 2.2]);
      }
      const T = t / 1000 + g.id * 7.3, per = 22 + g.id % 5, s = Math.floor(T / per), p = T / per - s;
      const at = k => tuFree[Math.floor(hash(g.id * 13 + 3, k * 17 + 5) * tuFree.length) % tuFree.length];
      const A = at(s), Z = at(s + 1), w = Math.min(1, p / 0.4), e = w * w * (3 - 2 * w); // šeću pa dugo stoje, da ih je lako dodirnuti
      return [A[0] + (Z[0] - A[0]) * e, A[1] + (Z[1] - A[1]) * e, w < 1, Z[0] - A[0] - (Z[1] - A[1]) < 0 ? -1 : 1];
    }
    function drawTuristi(t) {
      tuSpots = [];
      if (ro || !farm.tu || !farm.i3) return;
      const now = nowFn();
      for (const g of farm.tu.g) if (g.w === 'i') { // izgubljena stvar: mala, bez oblačića, tek povremeno zasja
        const [cx, cy] = iso(g.x + 0.5, g.y + 0.5);
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(emo(F.TUR_LOST[g.o]), cx - 8, cy - 13, 16, 16);
        if (Math.sin(t / 700 + g.id) > 0.8) ctx.drawImage(emo('✨'), cx + 4, cy - 18, 10, 10);
        tuSpots.push({ lost: g, x: cx, y: cy, w: 14, top: 20 });
      }
      for (const g of farm.tu.g.map(q => ({ g: q, p: tuPos(q, t) })).sort((a, b) => a.p[0] + a.p[1] - b.p[0] - b.p[1])) {
        const [ux, uy, mv, dir] = g.p, q = g.g, [sx, sy] = iso(ux, uy), hop = mv ? Math.abs(Math.sin(t / 140 + q.id)) * 2.5 : 0;
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(sx, sy + 1, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(sx, 0); ctx.scale(dir, 1); ctx.drawImage(emo(F.TIPOVI[q.k].e), -11, sy - 22 - hop, 22, 22); ctx.restore();
        const e = q.e ? (now >= q.e ? '🪙' : '🚩') : q.w === 'r' ? F.ITEMS[Object.keys(q.need)[0]].e : q.w === 'i' ? '❓' : q.w === 's' ? F.SAFARI[q.z].e : { a: '🏛️', m: '🖼️', j: '🏺' }[q.w];
        bubble(sx, sy - 24 - hop, e, t);
        tuSpots.push({ tur: q, x: sx, y: sy, w: 16, top: 52 });
      }
    }
    // ---------- 🪖 v2.50 (Ivan): vojnici nacrtani kodom (umjesto emojija), s hodanjem i udarcima ----------
    // svaki crtež gleda udesno, stopala su u (0, 0); f = -1 zrcali ulijevo. ph = faza koraka, sw = zamah oružja (0..1)
    const SKIN = '#f0c39a', SKIN2 = '#d9a77c';
    function rr(x, y, w, h, r, c) { ctx.fillStyle = c; ctx.beginPath(); rrect(x, y, w, h, r); ctx.fill(); }
    function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    function line(x1, y1, x2, y2, w, c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    /** čovječuljak: noge, tijelo, glava; ruka s oružjem se crta u wpn (koordinate ramena) */
    function man(ph, look, wpn, sw) {
      const s = Math.sin(ph) * 2.6, bob = Math.abs(Math.cos(ph)) * 0.8;
      ctx.lineCap = 'round';
      line(-1.6, -7, -1.6 - s, 0, 2.6, look.legs || '#4a3a2a');
      line(1.6, -7, 1.6 + s, 0, 2.6, look.legs || '#4a3a2a');
      rr(-3.2 - s, -1.4, 4, 2, 1, '#2b2118'); rr(0 + s, -1.4, 4, 2, 1, '#2b2118');
      ctx.save(); ctx.translate(0, -bob);
      if (look.back) look.back();
      rr(-4.6, -17, 9.2, 10.5, 3.5, look.body);
      if (look.vest) { rr(-4.6, -17, 4, 10.5, 2, look.vest); }
      rr(-4.6, -9.5, 9.2, 1.6, 0.8, look.belt || '#3b2a1a');
      line(-2, -14.5, -4 + Math.sin(ph) * 1.5, -9.5, 2.4, look.body2 || look.body); // stražnja ruka
      circ(-4 + Math.sin(ph) * 1.5, -9.2, 1.4, SKIN2);
      circ(0.4, -20.6, 3.9, SKIN);
      circ(2.6, -21, 0.6, '#2b2118');
      if (look.must) { ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(1.2, -19); ctx.quadraticCurveTo(3, -18, 4.2, -19.6); ctx.stroke(); }
      if (look.hat) look.hat();
      ctx.save(); ctx.translate(1.5, -14.5); ctx.rotate(-0.6 + sw * 1.4); wpn(); ctx.restore();
      ctx.restore();
    }
    const TROOP_LOOK = {
      seljak: { body: '#9a6a3a', body2: '#86592e', legs: '#5b4a35', belt: '#5a3d1e',
        hat() { ctx.fillStyle = '#e7c66b'; ctx.beginPath(); ctx.ellipse(0.4, -23.2, 7, 2.2, 0, 0, Math.PI * 2); ctx.fill(); rr(-2.6, -27, 6, 4, 2, '#d9b452'); line(-2.6, -24, 3.4, -24, 0.8, '#a3402b'); },
        wpn() { line(0, 0, 6.5, 0, 2.2, SKIN); line(4, 3, 9, -14, 1.6, '#7a5532'); ctx.strokeStyle = '#a8aeb4'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(7.4, -12.5); ctx.lineTo(11.6, -11.2); for (const d of [0, 2, 4]) { ctx.moveTo(7.4 + d * 0.95, -12.5 + d * 0.33); ctx.lineTo(8.6 + d * 0.95, -17 + d * 0.33); } ctx.stroke(); } },
      strijelac: { body: '#3f7d3a', body2: '#336a2f', legs: '#4c3d2a',
        back() { rr(-6.5, -19, 3.2, 9, 1.5, '#7a5532'); line(-5.6, -19, -6.6, -22.5, 1, '#f2efe6'); line(-4.6, -19, -4.2, -22.8, 1, '#c62f2b'); },
        hat() { ctx.fillStyle = '#2f6a2b'; ctx.beginPath(); ctx.moveTo(-4.2, -19.5); ctx.quadraticCurveTo(-3, -27.5, 2.5, -25.8); ctx.quadraticCurveTo(5, -24, 4.3, -21); ctx.quadraticCurveTo(0, -24.5, -4.2, -19.5); ctx.fill(); },
        wpn() { line(0, 0, 6, 0, 2.2, SKIN); ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(4.5, 0, 7.5, -1.25, 1.25); ctx.stroke(); line(4.5 + 7.5 * Math.cos(-1.25), 7.5 * Math.sin(-1.25), 4.5 + 7.5 * Math.cos(1.25), 7.5 * Math.sin(1.25), 0.6, '#efe8d8'); } },
      uskok: { body: '#b3261e', body2: '#981f18', vest: '#262626', legs: '#2e3a5a', belt: '#d9b452', must: 1,
        back() { circ(-5.4, -12.5, 4.2, '#7a5532'); circ(-5.4, -12.5, 2.8, '#a87b4a'); circ(-5.4, -12.5, 1, '#d9b452'); },
        hat() { rr(-3.6, -28, 8, 5.5, 2, '#1d1b1a'); rr(-1.5, -29.2, 4.4, 2.4, 1.2, '#b3261e'); },
        wpn() { line(0, 0, 5.5, 0, 2.2, SKIN); line(5, 1.5, 5, -1.5, 2, '#d9b452'); ctx.strokeStyle = '#dfe5ea'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(5.4, -1); ctx.quadraticCurveTo(9.5, -8, 7.5, -15); ctx.stroke(); ctx.strokeStyle = '#9aa3ab'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(6.2, -1.5); ctx.quadraticCurveTo(10.1, -8, 8.1, -14.6); ctx.stroke(); } },
    };
    function drawKonj(ph, sw) {
      const s = Math.sin(ph) * 3.5, s2 = Math.cos(ph) * 3.5;
      ctx.lineCap = 'round';
      for (const [x, d] of [[-7, s], [-4.5, -s2], [6, -s], [8.5, s2]]) line(x, -9, x + d * 0.6, 0, 2.4, x < 0 ? '#5e3a1d' : '#6b4322');
      ctx.fillStyle = '#7b4a26'; ctx.beginPath(); ctx.ellipse(1, -11.5, 10.5, 4.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2614'; ctx.beginPath(); ctx.moveTo(-9.5, -13); ctx.quadraticCurveTo(-14, -12 + s * 0.3, -13, -5); ctx.lineTo(-11, -11); ctx.fill(); // rep
      ctx.fillStyle = '#7b4a26'; ctx.beginPath(); ctx.moveTo(7, -14); ctx.lineTo(11.5, -22); ctx.lineTo(14.5, -21); ctx.lineTo(10.5, -11); ctx.fill(); // vrat
      ctx.beginPath(); ctx.ellipse(14.2, -21.2, 4.2, 2.4, 0.5, 0, Math.PI * 2); ctx.fill(); // glava
      circ(14.5, -22.5, 0.6, '#111');
      ctx.fillStyle = '#3a2614'; ctx.beginPath(); ctx.moveTo(8, -15); ctx.lineTo(11, -23.5); ctx.lineTo(9.5, -15); ctx.fill(); // griva
      rr(-3.5, -17, 8, 3, 1.5, '#2d4f8a'); // pokrivač
      // jahač
      ctx.save(); ctx.translate(0.5, -12);
      rr(-3.6, -13.5, 7.6, 9, 3, '#2d4f8a'); line(-1, -4.6, 2.5, -1, 2.4, '#2a2a2a');
      circ(0.6, -16.4, 3.5, SKIN);
      ctx.fillStyle = '#b9c0c7'; ctx.beginPath(); ctx.arc(0.6, -17.4, 3.8, Math.PI, 0); ctx.fill(); rr(-3.2, -17.8, 7.6, 1.4, 0.7, '#8f989f');
      ctx.fillStyle = '#c62f2b'; ctx.beginPath(); ctx.moveTo(0, -21); ctx.quadraticCurveTo(-5, -24, -6.5, -19); ctx.quadraticCurveTo(-3, -21, 0, -20); ctx.fill();
      ctx.save(); ctx.translate(1.5, -10.5); ctx.rotate(-0.25 + sw * 0.5);
      line(0, 0, 5, 1, 2.2, SKIN); line(-6, 3, 20, -3, 1.6, '#7a5532'); ctx.fillStyle = '#d6dde3'; ctx.beginPath(); ctx.moveTo(20, -4.6); ctx.lineTo(25, -3.4); ctx.lineTo(20, -1.6); ctx.fill();
      ctx.fillStyle = '#ffd34e'; ctx.beginPath(); ctx.moveTo(16, -2.8); ctx.lineTo(11, -5.4); ctx.lineTo(11.5, -2); ctx.fill();
      ctx.restore(); ctx.restore();
    }
    function drawTopnik(ph, sw, fire) {
      const rec = fire ? -3 * fire : 0;
      // topnik iza topa
      ctx.save(); ctx.translate(-9, 0);
      man(ph, { body: '#24345e', body2: '#1c2a4c', legs: '#d8d2c2', belt: '#f2efe6',
        hat() { ctx.fillStyle = '#1c1c1c'; ctx.beginPath(); ctx.moveTo(-5.4, -22.5); ctx.lineTo(0.4, -27.5); ctx.lineTo(6, -22.5); ctx.quadraticCurveTo(0.4, -24.5, -5.4, -22.5); ctx.fill(); } },
      () => { line(0, 0, 6, 1, 2.2, SKIN); line(2, 4, 12, -2, 1.4, '#7a5532'); }, 0.3);
      ctx.restore();
      // top na kotačima
      ctx.save(); ctx.translate(4 + rec, -7); ctx.rotate(-0.28);
      rr(-4, -3.2, 17, 6.4, 3, '#2b2b2f'); rr(11, -3.8, 3.4, 7.6, 1.5, '#3d3d42'); circ(-4, 0, 2.6, '#2b2b2f');
      ctx.restore();
      for (const x of [2, 9]) { circ(x + rec * 0.3, -4, 4, '#6e4a28'); circ(x + rec * 0.3, -4, 2.8, '#8a6238'); circ(x + rec * 0.3, -4, 0.9, '#3e2a14'); }
      void sw;
    }
    function drawGalija(t, id, fire) {
      const bob = Math.sin(t / 380 + id) * 1.6;
      ctx.save(); ctx.translate(0, bob);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(0, 1, 24, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4322'; ctx.beginPath(); ctx.moveTo(-22, -9); ctx.lineTo(22, -9); ctx.quadraticCurveTo(26, -12, 28, -16); ctx.lineTo(18, 0); ctx.lineTo(-16, 0); ctx.quadraticCurveTo(-24, -4, -22, -9); ctx.fill();
      rr(-21, -11, 41, 3, 1.5, '#a8743f');
      ctx.strokeStyle = '#e6d3a3'; ctx.lineWidth = 1.2; // vesla
      for (let i = 0; i < 6; i++) { const x = -14 + i * 5.5, a = Math.sin(t / 200 + i * 0.4 + id) * 3; ctx.beginPath(); ctx.moveTo(x, -6); ctx.lineTo(x - 3 + a, 3); ctx.stroke(); }
      for (const x of [-10, 2, 14]) circ(x, -5, 1.2, '#1d1b1a'); // otvori za topove
      line(-2, -10, -2, -42, 2, '#5a3d22'); line(10, -10, 10, -32, 1.6, '#5a3d22');
      const wv = Math.sin(t / 300 + id) * 1.5;
      ctx.fillStyle = '#f4efe2'; ctx.beginPath(); ctx.moveTo(-2, -40); ctx.quadraticCurveTo(9 + wv, -32, -2, -15); ctx.lineTo(-14, -16); ctx.quadraticCurveTo(-10 + wv, -28, -2, -40); ctx.fill();
      ctx.fillStyle = '#c62f2b'; ctx.fillRect(-9 + wv * 0.4, -30, 13, 3);
      ctx.fillStyle = '#efe6cf'; ctx.beginPath(); ctx.moveTo(10, -31); ctx.quadraticCurveTo(16 + wv, -24, 10, -14); ctx.lineTo(4, -15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c62f2b'; ctx.beginPath(); ctx.moveTo(-2, -42); ctx.lineTo(7, -40 + wv); ctx.lineTo(-2, -37); ctx.fill();
      if (fire) { ctx.globalAlpha = fire; circ(24, -8, 5 * fire + 2, '#ffd34e'); circ(26, -9, 8 * fire, 'rgba(200,200,200,.6)'); ctx.globalAlpha = 1; }
      ctx.restore();
    }
    function drawHimars(t, fire) {
      for (const x of [-9, -1, 9]) { circ(x, -3.5, 3.8, '#1f1f1f'); circ(x, -3.5, 1.6, '#6b6b6b'); }
      rr(-14, -12, 22, 7, 2, '#5d6b3f'); // sanduk
      rr(7, -15, 9, 10, 2.5, '#6f7d4b'); rr(11, -13.5, 4, 4, 1, '#a9c7d6'); // kabina
      ctx.save(); ctx.translate(-4, -12); ctx.rotate(-0.42 - (fire ? 0.05 * fire : 0));
      rr(-10, -6, 18, 8, 1.5, '#4c5833');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) circ(8, -4.2 + i * 2.2 + j * 0.1, 0.9, '#111');
      ctx.restore();
      if (fire) { ctx.globalAlpha = fire; circ(-14, -8, 6 * fire, 'rgba(220,220,220,.8)'); ctx.globalAlpha = 1; }
      void t;
    }
    /** vojnik k na ekranu (sx, sy): f = smjer (1 desno, -1 lijevo), mv = hoda li, atk = napada li, s = 1 za branitelja (posadu) */
    function drawTroop(k, sx, sy, t, f, mv, atk, s, id, sc) {
      sc = sc || 1;
      const T = F.TROOPS[k]; if (!T) return;
      const big = k === 'galija' ? 2.4 : k === 'konjanik' || k === 'himars' ? 1.6 : k === 'topnik' ? 1.4 : 1;
      if (k !== 'galija') { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(sx, sy, 6 * big * sc, 2.6 * big * sc, 0, 0, Math.PI * 2); ctx.fill(); }
      if (s) { ctx.strokeStyle = 'rgba(70,150,255,.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(sx, sy, 7.5 * big * sc, 3.4 * big * sc, 0, 0, Math.PI * 2); ctx.stroke(); }
      const ph = mv ? t / 75 + id * 1.7 : 0;
      const per = T.rng ? 900 : 420, q = ((t + id * 137) % per) / per;
      const sw = atk ? (T.rng ? (q < 0.25 ? q * 4 : 0) : Math.sin(q * Math.PI)) : mv ? 0.15 + Math.sin(ph) * 0.08 : 0.15;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(f * sc, sc);
      if (k === 'konjanik') drawKonj(ph * 1.3, sw);
      else if (k === 'topnik') drawTopnik(ph, sw, atk && q < 0.15 ? 1 - q / 0.15 : 0);
      else if (k === 'galija') drawGalija(t, id, atk && q < 0.2 ? 1 - q / 0.2 : 0);
      else if (k === 'himars') drawHimars(t, atk && q < 0.2 ? 1 - q / 0.2 : 0);
      else { const L = TROOP_LOOK[k] || TROOP_LOOK.seljak; man(ph, L, L.wpn, sw); }
      ctx.restore();
    }
    // ---------- prikaz bitke: crvena zona, vojnici, strijele, kugle, eksplozije ----------
    let redKey = '', redTiles = [];
    function drawRed(t) {
      const B = bat.B, k = bat.sel; if (!k || B.over) return;
      const key = k + ':' + B.down + ':' + B.S.filter(s => s.wall && s.hp <= 0).length;
      if (key !== redKey) {
        redKey = key; redTiles = [];
        const I = F.ISLE;
        for (let y = I.y; y < I.y + B.n; y++) for (let x = I.x; x < I.x + B.n; x++) if (!F.bkCanDrop(B, k, x + 0.5, y + 0.5)) redTiles.push([x, y]);
      }
      const fl = bat.flash && performance.now() - bat.flash.at < 700 ? 1 - (performance.now() - bat.flash.at) / 700 : 0;
      const a = 0.13 + 0.25 * fl + 0.03 * Math.sin(t / 400);
      for (const [x, y] of redTiles) { const [cx, cy] = iso(x + 0.5, y + 0.5); diamond(cx, cy, 1, `rgba(230,40,30,${a})`); }
      if (fl) { const [cx, cy] = iso(bat.flash.x, bat.flash.y); ctx.globalAlpha = fl; ctx.strokeStyle = '#ff3b2f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 7, cy - 7); ctx.lineTo(cx + 7, cy + 7); ctx.moveTo(cx + 7, cy - 7); ctx.lineTo(cx - 7, cy + 7); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    /** visina vrha zgrade (odakle puca) */
    const topOf = s => s.k === 'tv' ? 60 : s.k === 'kula' ? 52 : s.k === 'ulje' ? 54 : s.k === 'top' ? 16 : s.k === 'katapult' ? 30 : 20;
    function proj(kind, x1, y1, x2, y2, p, arc) {
      const x = x1 + (x2 - x1) * p, y = y1 + (y2 - y1) * p - Math.sin(p * Math.PI) * arc;
      if (kind === 'arrow') {
        const dx = (x2 - x1), dy = (y2 - y1) - Math.cos(p * Math.PI) * arc * Math.PI, L = Math.sqrt(dx * dx + dy * dy) || 1;
        line(x - dx / L * 7, y - dy / L * 7, x, y, 1.4, '#5a3d22'); circ(x, y, 1.2, '#cfd5da');
        line(x - dx / L * 7, y - dy / L * 7, x - dx / L * 5, y - dy / L * 5, 2.2, '#f2efe6');
      } else if (kind === 'ball') { circ(x, y, 2.8, '#1d1d20'); circ(x - 0.8, y - 0.8, 1, '#6b6b72'); }
      else if (kind === 'rock') { ctx.save(); ctx.translate(x, y); ctx.rotate(p * 8); rr(-4.5, -4, 9, 8, 3, '#8d8576'); rr(-2.5, -2.5, 4, 3, 1.5, '#aaa293'); ctx.restore(); }
      else if (kind === 'oil') { for (let i = 0; i < 5; i++) circ(x + (i - 2) * 3, y + Math.sin(i) * 2 + p * i * 2, 2.2, i % 2 ? '#ff7a1a' : '#ffb43a'); }
      else if (kind === 'rocket') { const dx = x2 - x1, dy = (y2 - y1) - Math.cos(p * Math.PI) * arc * Math.PI, L = Math.sqrt(dx * dx + dy * dy) || 1; line(x - dx / L * 8, y - dy / L * 8, x, y, 2.6, '#e8e8e8'); circ(x - dx / L * 9, y - dy / L * 9, 2.5 + Math.random() * 1.5, '#ffb43a'); for (let i = 1; i < 5; i++) { ctx.globalAlpha = 0.25; circ(x - dx / L * (9 + i * 5), y - dy / L * (9 + i * 5), 2 + i, '#ddd'); } ctx.globalAlpha = 1; }
    }
    function boom(cx, cy, p, r, col) {
      ctx.globalAlpha = 1 - p;
      circ(cx, cy - 4, r * (0.4 + p), col || '#ffb43a'); circ(cx, cy - 6, r * (0.25 + p * 0.6), '#fff3c2');
      ctx.fillStyle = 'rgba(90,80,70,.7)'; for (let i = 0; i < 6; i++) { const a = i * 1.05; circ(cx + Math.cos(a) * r * p * 1.4, cy - 4 + Math.sin(a) * r * p * 0.7 - p * 8, 3 + p * 4, 'rgba(110,100,90,.6)'); }
      ctx.globalAlpha = 1;
    }
    function drawBattle(t) {
      const B = bat.B, now = performance.now();
      // vojnici (po dubini)
      const us = B.U.filter(u => u.hp > 0).map(u => { const p = uPos(u, now); return [u, p[0], p[1]]; }).sort((a, b) => (a[1] + a[2]) - (b[1] + b[2]));
      const at = new Map();
      for (const [u, x, y] of us) {
        const [sx, sy] = iso(x, y), T = F.TROOPS[u.k];
        at.set(u.id, [sx, sy]);
        const mv = u.ox != null && ((u.x - u.ox) * (u.x - u.ox) + (u.y - u.oy) * (u.y - u.oy) > 1e-6);
        let f = u.f || 1;
        const tx = u.a ? u.fx : u.ox != null && mv ? u.x + (u.x - u.ox) : null, ty = u.a ? u.fy : u.oy != null && mv ? u.y + (u.y - u.oy) : null;
        if (tx != null) { const d = iso(tx, ty)[0] - sx; if (Math.abs(d) > 0.5) f = d > 0 ? 1 : -1; }
        u.f = f;
        drawTroop(u.k, sx, sy, t, f, mv, !!u.a, u.s, u.id);
        if (u.hp < u.mx) { const w = T.sp >= 4 ? 22 : 14, hy = sy - (u.k === 'galija' ? 52 : u.k === 'konjanik' ? 40 : 30); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(sx - w / 2, hy, w, 3); ctx.fillStyle = u.s ? '#5aa8ff' : u.hp / u.mx > 0.4 ? '#8be35d' : '#ff5a3c'; ctx.fillRect(sx - w / 2, hy, w * Math.max(0, u.hp / u.mx), 3); }
        // strijelci, topnici, galije i HIMARS: hici prema meti
        if (u.a && T.rng && !bat.ended) {
          const per = 900, ph = Math.floor((t + u.id * 137) / per);
          if (u.lp !== ph) { u.lp = ph; bat.fx.push({ k: 'ushot', at: now, x1: sx + f * 6, y1: sy - (u.k === 'galija' ? 10 : 16), tx: u.fx, ty: u.fy, kind: u.k === 'strijelac' ? 'arrow' : u.k === 'himars' ? 'rocket' : 'ball', d: u.k === 'himars' ? 700 : 450 }); }
        } else if (u.a && !bat.ended) { // udarac: iskre na meti
          const q = ((t + u.id * 137) % 420) / 420;
          if (q > 0.45 && q < 0.6) { const [hx, hy] = iso(u.fx, u.fy); const ex = sx + (hx - sx) * 0.35, ey = sy - 12 + (hy - sy) * 0.2; ctx.fillStyle = '#fff2a8'; for (let i = 0; i < 4; i++) { const a = i * 1.57 + t / 50; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a) * 5, ey + Math.sin(a) * 5); ctx.lineTo(ex + Math.cos(a + 0.3) * 2, ey + Math.sin(a + 0.3) * 2); ctx.fill(); } }
        }
      }
      // efekti
      const keep = [];
      for (const e of bat.fx) {
        const age = now - e.at;
        if (age < 0) { keep.push(e); continue; }
        if (e.k === 'shot') {
          const s = B.S[e.s], dur = e.d * TK; if (!s) continue;
          if (age > dur) continue; keep.push(e);
          const [ax, ay] = iso(s.x + s.sw / 2, s.y + s.sw / 2), p = age / dur, tg = e.u && at.get(e.u), [bx, by] = tg ? [tg[0], tg[1] - 10] : iso(e.x, e.y);
          const kind = s.k === 'top' ? 'ball' : s.k === 'katapult' ? 'rock' : s.k === 'ulje' ? 'oil' : 'arrow';
          proj(kind, ax, ay - topOf(s), bx, by, p, kind === 'rock' ? 70 : kind === 'arrow' ? 14 : kind === 'oil' ? 4 : 6);
          if (s.k === 'top' && p < 0.3) { ctx.globalAlpha = 1 - p / 0.3; circ(ax + (bx > ax ? 10 : -10), ay - 18, 6, '#ffd34e'); ctx.globalAlpha = 1; }
        } else if (e.k === 'ushot') {
          if (age > e.d) continue; keep.push(e);
          const [bx, by] = iso(e.tx, e.ty), p = age / e.d;
          proj(e.kind, e.x1, e.y1, bx, by - 14, p, e.kind === 'arrow' ? 18 : e.kind === 'rocket' ? 40 : 10);
          if (e.kind !== 'arrow' && p > 0.85) boom(bx, by - 10, (p - 0.85) / 0.15, 9);
        } else if (e.k === 'boom' || e.k === 'trap') {
          const dur = 650; if (age > dur) continue; keep.push(e);
          const [cx, cy] = iso(e.x, e.y); boom(cx, cy, age / dur, e.k === 'trap' ? 26 : 22, e.k === 'trap' ? '#ff6a2a' : '#c8a46a');
          if (e.k === 'trap' && age < 300) { ctx.strokeStyle = '#6b4a2c'; ctx.lineWidth = 2; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 5, cy); ctx.lineTo(cx + i * 6, cy - 14 * (1 - age / 300)); ctx.stroke(); } }
        } else if (e.k === 'die') {
          const dur = 1100; if (age > dur) continue; keep.push(e);
          const [cx, cy] = iso(e.x, e.y), p = age / dur;
          ctx.globalAlpha = 1 - p; circ(cx, cy - 6, 5 + p * 10, 'rgba(200,195,185,.6)');
          ctx.drawImage(emo(e.s ? '💫' : '👻'), cx - 8, cy - 26 - p * 22, 16, 16); ctx.globalAlpha = 1;
        } else if (e.k === 'down') {
          const dur = 1400; if (age > dur) continue; keep.push(e);
          const [cx, cy] = iso(e.x, e.y), p = age / dur, r = e.sw > 1 ? 34 : 18;
          ctx.globalAlpha = (1 - p) * 0.85;
          for (let i = 0; i < 8; i++) { const a = i * 0.785; circ(cx + Math.cos(a) * r * (0.3 + p), cy - 8 + Math.sin(a) * r * 0.5 * (0.3 + p) - p * 12, 6 + p * 10, '#9c9284'); }
          ctx.fillStyle = '#6b5a45'; for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4; ctx.fillRect(cx + Math.cos(a) * r * p * 1.3, cy - 20 + Math.sin(a) * 10 - Math.sin(p * Math.PI) * 26, 3, 3); }
          ctx.globalAlpha = 1;
        } else if (e.k === 'gar') {
          const dur = 2200; if (age > dur) continue; keep.push(e);
          const [cx, cy] = iso(e.x, e.y), p = age / dur;
          ctx.globalAlpha = 1 - p; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); rrect(cx - 52, cy - 104 - p * 16, 104, 20, 8); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📯 Posada izlazi!', cx, cy - 90 - p * 16); ctx.globalAlpha = 1;
        } else if (e.k === 'drop') {
          const dur = 450; if (age > dur) continue; keep.push(e);
          const [cx, cy] = iso(e.x, e.y), p = age / dur;
          ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, 6 + p * 14, 3 + p * 7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
      }
      bat.fx = keep;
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
        const L0 = { kucica: [['#efe6d2', '#d9cdb2'], ['#c8553d', '#a8432f'], 16, 11], kucab: [['#f3ead8', '#ddd0b5'], ['#b8663a', '#97512c'], 24, 12], palaca: [['#f1ead9', '#dcd2bb'], ['#6f8f9e', '#587684'], 32, 9], hotel: [['#fdf6e6', '#e5d8bf'], ['#2f8f9d', '#22707c'], 46, 5] }[k] || [['#eee', '#ddd'], ['#c55', '#a44'], 16, 10];
        const g = box(o.x, o.y, 1, 1, L0[0], L0[1], L0[2], L0[3]);
        ctx.fillStyle = '#5b3d22'; ctx.fillRect(g.Bp[0] - 13, g.Bp[1] - 15 + (k === 'kucica' ? 4 : 0), 5, 9); // vrata
        ctx.fillStyle = '#3d6b8a'; for (let r = 0; r < (k === 'kucica' ? 1 : k === 'hotel' ? 4 : 2); r++) ctx.fillRect(g.Bp[0] + 6, g.Bp[1] - 14 - r * 10, 5, 5); // prozori
        if (k === 'kucab') { ctx.fillStyle = '#7a5532'; ctx.fillRect(g.Bp[0] + 2, g.Bp[1] - 16, 13, 2); }
        if (k === 'hotel') { ctx.fillStyle = '#3d6b8a'; for (let r = 1; r < 4; r++) ctx.fillRect(g.Bp[0] - 14, g.Bp[1] - 18 - r * 9, 5, 5); ctx.drawImage(emo('⭐'), cx - 6, cy - 66, 12, 12); }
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
        if (fest) { // čempres kao božićno drvce
          for (let i = 0; i < 4; i++) { const w = 8.5 - i * 1.5, y0 = cy - 12 - i * 12; lights([[cx - w, y0], [cx + w, y0 - 5]], i + o.x); }
          ctx.drawImage(emo('⭐'), cx + sway - 6, cy - 70, 12, 12);
        }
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
        ctx.fillStyle = '#3b2a1a'; 
        if (fest) { // kapa Djeda Mraza umjesto šešira
          ctx.fillStyle = '#d23a30'; ctx.beginPath(); ctx.moveTo(cx - 6, cy - 36); ctx.quadraticCurveTo(cx - 2, cy - 50, cx + 9, cy - 44); ctx.quadraticCurveTo(cx + 5, cy - 43, cx + 6, cy - 36); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); rrect(cx - 7.5, cy - 38, 15, 4, 2); ctx.fill(); ctx.beginPath(); ctx.arc(cx + 9, cy - 43, 2.4, 0, Math.PI * 2); ctx.fill();
        } else { ctx.beginPath(); ctx.ellipse(cx, cy - 36, 9, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 5, cy - 44, 10, 8); }
      } else if (k === 'gromobran') {
        shadow(cx, cy, 6);
        ctx.strokeStyle = '#8c9298'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, cy + 2); ctx.lineTo(cx, cy - 48); ctx.stroke();
        ctx.fillStyle = '#b8bec4'; ctx.beginPath(); ctx.moveTo(cx - 3, cy - 48); ctx.lineTo(cx, cy - 56); ctx.lineTo(cx + 3, cy - 48); ctx.fill();
        if (Math.sin(t / 500) > 0.6) ctx.drawImage(emo('⚡'), cx + 2, cy - 60, 12, 12);
      } else {
        const D = F.DECOS[k]; if (!D) return;
        const s = k === 'kolo' || k === 'svjetionik' ? 64 : k === 'vrtuljak' || k === 'palma' ? 52 : k === 'kip' || k === 'fontana' || k === 'zlatni' ? 42 : k === 'kapelica' || k === 'kazun' ? 46 : k === 'traktor' || k === 'suncobran' ? 38 : 30;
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
      if (bat) batTick(performance.now());
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#1f5f86'; ctx.fillRect(0, 0, cv.width, cv.height);
      // potres kad padne kugla katapulta, opali zamka ili se sruši velika zgrada
      let shx = 0, shy = 0;
      if (bat && bat.shake) { const a = performance.now() - bat.shake.at; if (a >= 0 && a < 300) { const k = bat.shake.p * (1 - a / 300); shx = Math.sin(a / 18) * k; shy = Math.cos(a / 23) * k * 0.6; } }
      ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z + shx), dpr * (Hh / 2 - cam.y * cam.z + shy));
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ground.c, ground.minX, ground.minY, ground.c.width / ground.S, ground.c.height / ground.S);
      // 🎄 do 20.1.2027. lagani snijeg stalno pokriva mapu; mećava ga pojača, a poslije se vrati na ovu razinu
      fest = xmas() && !bat; festT = t;
      snow = Math.max(F.snowAt(nowFn()), xmas() ? 0.45 : 0);
      if (snow) drawSnowGround();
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
      if (showB()) { const B = F.BRIJUN, n = farm.i3 || 0; if (!ro && n < B.max) sign(B.x + n + 1, B.y + Math.max(n, B.max) / 2); } // 🏝️ Brijun
      if (showN()) { const B = F.NOVI, n = farm.i4 || 0; if (!ro && n < B.max) sign(B.x + n + 1, B.y + Math.max(n, B.max) / 2); } // 🏙️ Novigrad
      { const I = F.ISLE, n = farm.i2 || 0; if (!ro && n < I.max) sign(I.x + n + 1, I.y + Math.max(n, I.max) / 2); } // 🏝️ Školjić
      const objs = F.objects(farm).sort((a, b) => (a.x + a.sw + a.y + a.sh) - (b.x + b.sw + b.y + b.sh) || a.x - b.x);
      // istaknuta pločica ispod miša
      if (hover && !mode && F.inLand(farm, hover.x, hover.y)) { const [cx, cy] = iso(hover.x + 0.5, hover.y + 0.5); diamond(cx, cy, 1, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.5)'); }
      // plosnato prvo (polja, staze), pa ono što strši
      const flat = o => o.w === 'p' || o.w === 'c' || (o.w === 'd' && (o.k === 'staza' || o.k === 'cvijece'));
      for (const o of objs) if (flat(o)) drawObj(o, t, true);
      if (bat) drawRed(t); // crvena zona na tlu, ispod zgrada
      for (const o of objs) if (!flat(o)) drawObj(o, t, false);
      drawWalkers(t);
      drawCitizens(t);
      drawTuristi(t);
      if (farm.pos.d.length <= 120) dirty = true; // jako puno ukrasa: u mirovanju crtaj 30 puta u sekundi (pomicanje karte i dalje bez ograničenja)
      drawWild(t);
      if (bat) { drawBattle(t); dirty = true; }
      if (mode && mode.place && hover) drawGhost(hover.x, hover.y, mode.place, t);
      drawWeather(t);
    }
    // vrijeme preko cijelog prizora: kiša (kapi i malo tamnije) ili sunce (toplije svjetlo)
    function drawWeather(t) {
      const wk = F.weatherAt(nowFn()).k;
      if (xmas() && wk !== 'mecava' && wk !== 'kisa' && wk !== 'tuca') { // pokoja pahulja (mećava crta svoje)
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath();
        for (let i = 0; i < 26; i++) {
          const r = (1.3 + hash(i, 21) * 1.9) * dpr, y0 = (hash(i, 23) * cv.height + t * (0.02 + hash(i, 27) * 0.025) * dpr) % (cv.height + 20) - 10;
          const x0 = (hash(i, 25) * cv.width + Math.sin(t / 1400 + i) * 14 * dpr + cv.width) % cv.width;
          ctx.moveTo(x0 + r, y0); ctx.arc(x0, y0, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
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
      } else if (wk === 'mecava') {
        // mećava: bjelina i dva sloja pahulja koje vjetar nosi ukoso (sitne daleke, krupne bliske)
        const den = Math.max(1, Math.min(2.5, W * Hh / 4e5)); // na velikom ekranu više pahulja
        ctx.fillStyle = 'rgba(214,224,238,.2)'; ctx.fillRect(0, 0, Wd, Hd);
        for (const [n, r0, vx, vy, a, sd] of [[130, 1, 0.1, 0.13, 0.75, 3], [60, 2, 0.2, 0.24, 0.95, 40]]) {
          ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath();
          for (let i = 0; i < n * den; i++) {
            const r = (r0 + hash(i, sd + 10) * r0) * dpr, sw = Math.sin(t / 700 + i) * 8 * dpr;
            const x0 = Wd - ((hash(i, sd) * Wd + t * vx * dpr) % Wd) + sw, y0 = (hash(i, sd + 4) * Hd + t * vy * dpr) % Hd;
            ctx.moveTo(x0 + r, y0); ctx.arc(x0, y0, r, 0, Math.PI * 2);
          }
          ctx.fill();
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
      // sitni komadi izvan ekrana se ne crtaju (imanje može imati i 400 ukrasa)
      if (o.w === 'd' || o.w === 'p' || o.w === 't' || o.w === 'a') {
        const [cx, cy] = iso(o.x + 0.5, o.y + 0.5), sx = (cx - cam.x) * cam.z + W / 2, sy = (cy - cam.y) * cam.z + Hh / 2, m = 90 * cam.z;
        if (sx < -m || sx > W + m || sy < -m || sy > Hh + m) return;
      }
      const moving = mode && mode.place && mode.place.move && mode.place.move.w === o.w && mode.place.move.i === o.i;
      if (moving) ctx.globalAlpha = 0.35;
      if (o.w === 'p') drawPlot(o, t);
      else if (o.w === 't') drawTree(o, t);
      else if (o.w === 'a') drawPen(o, t);
      else if (o.w === 'b') drawBld(o, t);
      else if (o.w === 'h') drawHouse(o, t);
      else if (o.w === 's') drawSkl(o, t);
      else if (o.w === 'v') drawTvr(o, t);
      else if (o.w === 'r') drawArena(o, t);
      else if (o.w === 'u') drawPort(o, t);
      else if (o.w === 'c') drawRoad(o);
      else if (o.w === 'g') drawGrad(o, t);
      else if (o.w === 'n') drawSafari(o, t);
      else if (o.w === 'q') drawKam(o, t);
      else if (o.w === 'j') drawIsk(o, t);
      else if (o.w === 'm') drawMuz(o, t);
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
      if (!bat && !mode) for (let i = tuSpots.length - 1; i >= 0; i--) { const q = tuSpots[i]; if (Math.abs(wx - q.x) < q.w && wy > q.y - q.top && wy < q.y + 8) return q.lost ? { lost: q.lost } : { tur: q.tur }; }
      const objs = F.objects(farm).sort((a, b) => (b.x + b.sw + b.y + b.sh) - (a.x + a.sw + a.y + a.sh) || b.x - a.x);
      // v2.25.7: najprije ono što je točno na pločici pod prstom (inače obris prednje životinje prekrije onu iza nje)
      { const [x, y] = toTile(wx, wy), o = objs.find(q => q.w !== 'p' && q.w !== 'c' && !(q.w === 'd' && q.k === 'staza') && x >= q.x && x < q.x + q.sw && y >= q.y && y < q.y + q.sh); if (o) return { o, x, y }; }
      // visoki komadi (stabla, zgrade, kuća, životinje) – i po svom obrisu, ne samo po pločici
      for (const o of objs) {
        if (o.w === 'p' || o.w === 'c' || (o.w === 'd' && o.k === 'staza')) continue;
        const [cx, cy] = iso(o.x + o.sw / 2, o.y + o.sh / 2);
        const hw = HW * o.sw * 0.8, top = o.sw > 1 ? 80 : o.w === 'd' && o.k !== 'cempres' && o.k !== 'palma' && o.k !== 'bunar' && !(F.DECOS[o.k] || {}).st ? 20 : 50;
        if (wx > cx - hw && wx < cx + hw && wy > cy - top && wy < cy + HH * o.sh * 0.7) return { o };
      }
      const [x, y] = toTile(wx, wy);
      const o = objs.find(q => x >= q.x && x < q.x + q.sw && y >= q.y && y < q.y + q.sh);
      if (o) return { o, x, y };
      return { x, y, land: F.inLand(farm, x, y), map: (x >= 0 && y >= 0 && x < F.LAND.max && y < F.LAND.max) || F.onIsle(x, y) || (showB() && F.onBrijun(x, y)) || (showN() && F.onNovi(x, y)), novi: F.onNovi(x, y), isle: F.onIsle(x, y), brijun: F.onBrijun(x, y) };
    }

    // ---------- miš i prsti: povlačenje, zumiranje, dodir ----------
    const ptrs = new Map();
    let drag = null, pinch = null, hold = null;
    const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, local(e));
      if (ptrs.size === 1) {
        const [sx, sy] = local(e); drag = { sx, sy, cx: cam.x, cy: cam.y, moved: false, type: e.pointerType };
        // ⚔️ v2.50.1 (Ivan): u bitki prst na dopuštenom mjestu odmah spusti vojnika, a dok ga držiš spuštaju se
        // jedan za drugim (i prate prst ako ga povlačiš). Prst na zabranjenom mjestu pomiče kartu kao inače.
        if (bat && !bat.ended && bat.sel && opts.onPress) {
          const tf = (x, y) => { const [wx, wy] = toWorld(x, y); return [(wx / HW + wy / HH) / 2, (wy / HH - wx / HW) / 2]; };
          const [fx, fy] = tf(sx, sy);
          if (opts.onPress(fx, fy, true)) {
            const d0 = drag; d0.dep = true; d0.lx = sx; d0.ly = sy;
            if (hold) clearInterval(hold);
            hold = setInterval(() => {
              if (drag !== d0 || !bat || bat.ended) { clearInterval(hold); hold = null; return; }
              const [x, y] = tf(d0.lx, d0.ly);
              if (!opts.onPress(x, y, false)) { clearInterval(hold); hold = null; }
            }, 110);
          }
        }
      }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z }; drag = null; if (hold) { clearInterval(hold); hold = null; } }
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
      if (drag && drag.dep) { drag.lx = p[0]; drag.ly = p[1]; return; } // spuštanje vojnika: karta stoji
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
        const [wx, wy] = toWorld(p[0], p[1]); h.fx = (wx / HW + wy / HH) / 2; h.fy = (wy / HH - wx / HW) / 2;
        if (!wasDrag.dep) opts.onTap(h, hover, [e.clientX, e.clientY]);
      }
      if (hold) { clearInterval(hold); hold = null; }
      if (ptrs.size === 0) drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; pinch = null; if (hold) { clearInterval(hold); hold = null; } });
    cv.addEventListener('contextmenu', e => e.preventDefault()); // dugi pritisak na mobitelu ne otvara izbornik
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { if (opts.onHover) opts.onHover(null); if (!mode) { hover = null; dirty = true; } } });
    cv.addEventListener('wheel', e => { e.preventDefault(); const [sx, sy] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy); }, { passive: false });

    return {
      set(f, now, r) {
        const first = !farm;
        if (bat && f !== farm) bat = null; // novo imanje: bitka je gotova
        if (r && r.battle === false) bat = null;
        farm = f; nowFn = now; ro = r || null; dirty = true; tuFree = null; tuSpots = []; grN = farm.gr ? F.grNet(farm) : null;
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
      /** ⚔️ v2.50 bitka uživo: B = Farma.bkInit(…); vrti se u stvarnom vremenu, onEnd kad završi */
      battleLive(B, onEnd) { const idx = {}; B.S.forEach(s => { idx[s.x + ',' + s.y] = s; }); B.fx = []; bat = { B, t0: performance.now(), onEnd, idx, fx: [], ended: false, sel: null }; redKey = ''; dirty = true; },
      /** odabrani vojnik (za crvenu zonu) */
      battleSel(k) { if (bat) { bat.sel = k; dirty = true; } },
      /** dodir na zabranjenom mjestu */
      battleFlash(x, y) { if (bat) { bat.flash = { x, y, at: performance.now() }; dirty = true; } },
      /** krug na mjestu spuštanja */
      battleDrop(x, y) { if (bat) bat.fx.push({ k: 'drop', x, y, at: performance.now() }); },
      battleNow() { return bat ? bat.B : null; },
      battleStop() { bat = null; dirty = true; },
      destroy() { dead = true; ro_.disconnect(); cv.remove(); },
    };
  }

  window.FarmaWorld = { create };
})();
