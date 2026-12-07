/* Galeb – igra letenja iznad luke.
 * Galeb leti nad morem, a dodirom (razmakom, klikom) zamahne krilima i podigne se. Mora proletjeti
 * kroz procjep između jarbola brodova (odozdo) i tereta koji visi na dizalicama (odozgo).
 * Svaki prijeđeni jarbol je bod, a ulovljena riba +2. Što dalje letiš, to je brže i procjep uži.
 * Dio "Engine" (newGame/step) je čist i radi i u Nodeu (test/galeb.js); "Play" crta na canvas u pregledniku. */
(function () {
  'use strict';
  const W = 480, H = 720;    // svijet (logičke jedinice), uvijek isti omjer pa je igra ista za sve
  const SEA = 640;           // razina mora (tko dotakne more, gotovo je)
  const BX = 150, BR = 15;   // položaj i polumjer galeba
  const HIT_R = 11;          // malo blaži sudar od onoga što se vidi
  const G = 0.42, FLAP = -7.6, VY_MAX = 11;
  const SPACING = 250;       // razmak između jarbola
  const MAST_W = 22, YARD_W = 60, YARD_H = 12;   // jarbol (s jedrom) i križ na vrhu
  const CRATE_W = 66, CRATE_H = 46, CABLE_W = 6; // teret na sajli dizalice
  const FISH_PTS = 2, FISH_R = 13;
  const speedOf = n => 2.7 + Math.min(1.5, n * 0.025);   // brzina raste do 60. jarbola
  const gapOf = n => Math.max(150, 200 - n * 1.25);      // procjep se sužava do 40. jarbola
  const ZONES = [
    { from: 0, name: 'Jutro', sky: ['#9ed8ff', '#fde7c4'], sea: ['#2a8fc4', '#145d8a'] },
    { from: 20, name: 'Podne', sky: ['#4fb0f0', '#c9ecff'], sea: ['#1c8fd0', '#0f5a8f'] },
    { from: 45, name: 'Zalazak', sky: ['#5b3d8a', '#ff9f6b'], sea: ['#3d4f8f', '#1c2a5a'] },
    { from: 75, name: 'Noć', sky: ['#070b24', '#1d2a5c'], sea: ['#0e1d42', '#060d24'] },
    { from: 120, name: 'Bura', sky: ['#20262e', '#4b5866'], sea: ['#26404f', '#10202a'] },
  ];
  const zoneOf = n => { let z = ZONES[0]; for (const x of ZONES) if (n >= x.from) z = x; return z; };

  // ---------- slučajni brojevi (iz sjemena, pa je ista igra ista za isto sjeme) ----------
  function rnd(g) {
    let t = g.r = (g.r + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newGame(seed) {
    return {
      seed: seed >>> 0 || 1, r: seed >>> 0 || 1,
      y: H * 0.42, vy: 0, rot: 0, t: 0, idle: 0, started: false, dying: false, over: false,
      masts: [], fish: [], passed: 0, fishN: 0, dist: 0, lastGy: H * 0.42, n: 0, events: [],
    };
  }
  const score = g => g.passed + g.fishN * FISH_PTS;

  function spawn(g) {
    const last = g.masts[g.masts.length - 1];
    const x = last ? last.x + SPACING : W + 120;
    const gap = gapOf(g.n);
    const lo = 80 + gap / 2, hi = SEA - 80 - gap / 2;
    const gy = clamp(g.lastGy + (rnd(g) - 0.5) * 2 * 150, lo, hi);
    g.lastGy = gy;
    g.masts.push({ i: g.n, x, gy, top: gy - gap / 2, bot: gy + gap / 2, passed: false, c: Math.floor(rnd(g) * 4) });
    g.n++;
    // riba između ovog i sljedećeg jarbola (otprilike svaki treći put)
    if (g.n > 1 && rnd(g) < 0.36) {
      const fy = clamp(gy + (rnd(g) - 0.5) * 160, 90, SEA - 60);
      g.fish.push({ x: x + SPACING / 2, y: fy, got: false });
    }
  }

  /** dijelovi prepreke kao pravokutnici [x0, y0, x1, y1] */
  function rects(m) {
    return [
      [m.x - CABLE_W / 2, -50, m.x + CABLE_W / 2, m.top - CRATE_H],      // sajla
      [m.x - CRATE_W / 2, m.top - CRATE_H, m.x + CRATE_W / 2, m.top],    // teret
      [m.x - YARD_W / 2, m.bot, m.x + YARD_W / 2, m.bot + YARD_H],      // križ jarbola
      [m.x - MAST_W / 2, m.bot, m.x + MAST_W / 2, SEA + 40],            // jarbol s jedrom
    ];
  }
  function hitRect(cx, cy, r, q) {
    const dx = cx - clamp(cx, q[0], q[2]), dy = cy - clamp(cy, q[1], q[3]);
    return dx * dx + dy * dy < r * r;
  }
  function hits(g) {
    for (const m of g.masts) {
      if (Math.abs(m.x - BX) > CRATE_W / 2 + BR + 4) continue;
      for (const q of rects(m)) if (hitRect(BX, g.y, HIT_R, q)) return true;
    }
    return false;
  }

  /** jedna sličica (1/60 s); flap = zamah krilima u ovoj sličici */
  function step(g, flap) {
    if (g.over) return g;
    if (!g.started) {
      g.idle++;
      g.y = H * 0.42 + Math.sin(g.idle / 12) * 7;
      g.dist += 1.2;
      if (!flap) return g;
      g.started = true;
      g.events.push({ e: 'start' });
    }
    if (g.dying) {
      // udario je: pada u more
      g.vy = Math.min(VY_MAX + 3, g.vy + G * 1.3); g.y += g.vy; g.rot = Math.min(1.5, g.rot + 0.12);
      if (g.y >= SEA - 4) { g.over = true; g.events.push({ e: 'over' }); }
      return g;
    }
    g.t++;
    if (flap) { g.vy = FLAP; g.events.push({ e: 'flap' }); }
    g.vy = Math.min(VY_MAX, g.vy + G);
    g.y += g.vy;
    if (g.y < BR) { g.y = BR; if (g.vy < 0) g.vy = 0; }
    g.rot = clamp(g.vy / 12, -0.45, 1.2);
    const sp = speedOf(g.passed);
    g.dist += sp;
    for (const m of g.masts) m.x -= sp;
    for (const f of g.fish) f.x -= sp;
    while (!g.masts.length || g.masts[g.masts.length - 1].x < W + 60) spawn(g);
    while (g.masts.length && g.masts[0].x < -90) g.masts.shift();
    while (g.fish.length && g.fish[0].x < -40) g.fish.shift();
    for (const m of g.masts) {
      if (!m.passed && m.x + YARD_W / 2 < BX - BR) {
        m.passed = true; g.passed++;
        g.events.push({ e: 'pass', n: g.passed });
        const z = zoneOf(g.passed);
        if (z.from === g.passed && g.passed) g.events.push({ e: 'zone', name: z.name });
      }
    }
    for (const f of g.fish) {
      if (f.got) continue;
      const dx = f.x - BX, dy = f.y - g.y;
      if (dx * dx + dy * dy < (BR + FISH_R) * (BR + FISH_R)) { f.got = true; g.fishN++; g.events.push({ e: 'fish', x: f.x, y: f.y }); }
    }
    if (g.y + BR * 0.6 >= SEA) { g.y = SEA - BR * 0.6; g.over = true; g.events.push({ e: 'splash' }, { e: 'over' }); return g; }
    if (hits(g)) { g.dying = true; g.vy = Math.min(g.vy, -2); g.events.push({ e: 'hit' }); }
    return g;
  }

  const Engine = { W, H, SEA, BX, BR, HIT_R, G, FLAP, SPACING, MAST_W, YARD_W, CRATE_W, CRATE_H, FISH_PTS, ZONES, zoneOf, speedOf, gapOf, newGame, step, score, rects };

  // ================= crtanje (samo preglednik) =================
  function lerpHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }
  function colorsAt(n) {
    // glatki prijelaz između zona (zadnjih 6 jarbola zone)
    let zi = 0; ZONES.forEach((z, i) => { if (n >= z.from) zi = i; });
    const z = ZONES[zi], nx = ZONES[zi + 1];
    if (!nx) return z;
    const t = clamp((n - (nx.from - 6)) / 6, 0, 1);
    const mix = k => [lerpHex(z[k][0], nx[k][0], t), lerpHex(z[k][1], nx[k][1], t)];
    return { sky: mix('sky'), sea: mix('sea'), night: zi >= 3 || (zi === 2 && t > 0.5) };
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const hash = a => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const CRATES = [['#d9534f', '#a8322f'], ['#3f7fd0', '#2a5a9a'], ['#f0a030', '#c07818'], ['#4aa36a', '#2f7548']];
  const HULLS = ['#f4f1e8', '#3a6ea5', '#b8462e', '#2f4f3f'];

  function drawObstacle(ctx, m, t) {
    const x = m.x;
    // sajla dizalice i kuka
    ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, m.top - CRATE_H - 8); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, m.top - CRATE_H - 8); ctx.lineTo(x - 24, m.top - CRATE_H); ctx.moveTo(x, m.top - CRATE_H - 8); ctx.lineTo(x + 24, m.top - CRATE_H); ctx.stroke();
    ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(x, m.top - CRATE_H - 9, 4, 0, 7); ctx.fill();
    // teret (kontejner s rebrima)
    const [c1, c2] = CRATES[m.c];
    ctx.fillStyle = c1; rr(ctx, x - CRATE_W / 2, m.top - CRATE_H, CRATE_W, CRATE_H, 4); ctx.fill();
    ctx.fillStyle = c2;
    for (let k = 1; k < 6; k++) ctx.fillRect(x - CRATE_W / 2 + k * CRATE_W / 6 - 1.5, m.top - CRATE_H + 5, 3, CRATE_H - 10);
    ctx.fillRect(x - CRATE_W / 2, m.top - 5, CRATE_W, 5);
    // brod na vodi
    const hull = HULLS[m.c], hw = 78;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x - 6, m.bot, 12, SEA - m.bot); // jarbol
    // smotano jedro uz jarbol
    const sl = Math.min(SEA - m.bot - 40, 150);
    if (sl > 20) {
      ctx.fillStyle = '#f3ead2'; rr(ctx, x - MAST_W / 2, m.bot + YARD_H + 2, MAST_W, sl, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(120,100,70,.5)'; ctx.lineWidth = 1.5;
      for (let k = 1; k < 4; k++) { const yy = m.bot + YARD_H + 2 + sl * k / 4; ctx.beginPath(); ctx.moveTo(x - MAST_W / 2, yy); ctx.lineTo(x + MAST_W / 2, yy + 4); ctx.stroke(); }
    }
    // križ (pri vrhu) i košara
    ctx.fillStyle = '#5a3c22'; rr(ctx, x - YARD_W / 2, m.bot, YARD_W, YARD_H, 5); ctx.fill();
    ctx.fillStyle = '#7a5332'; ctx.fillRect(x - YARD_W / 2 + 4, m.bot + 3, YARD_W - 8, 3);
    // užad od križa do broda
    ctx.strokeStyle = 'rgba(40,30,20,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - YARD_W / 2 + 3, m.bot + YARD_H); ctx.lineTo(x - hw + 10, SEA - 10);
    ctx.moveTo(x + YARD_W / 2 - 3, m.bot + YARD_H); ctx.lineTo(x + hw - 10, SEA - 10); ctx.stroke();
    // zastavica na jarbolu (ispod križa, vijori se)
    const fy = m.bot + YARD_H + 6, wv = Math.sin(t / 6 + m.i) * 3;
    ctx.fillStyle = '#e03a3a';
    ctx.beginPath(); ctx.moveTo(x + 6, fy); ctx.lineTo(x + 26, fy + 5 + wv); ctx.lineTo(x + 6, fy + 11); ctx.closePath(); ctx.fill();
    // trup broda
    const bob = Math.sin(t / 20 + m.i) * 1.5;
    ctx.fillStyle = hull;
    ctx.beginPath(); ctx.moveTo(x - hw, SEA - 14 + bob); ctx.lineTo(x + hw + 10, SEA - 18 + bob); ctx.lineTo(x + hw - 12, SEA + 14); ctx.lineTo(x - hw + 14, SEA + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x - hw + 6, SEA - 4 + bob, hw * 2 - 4, 4);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(x + k * 26, SEA - 7 + bob, 3, 0, 7); ctx.fill(); }
  }
  function drawFish(ctx, f, t) {
    if (f.got) return;
    const w = Math.sin(t / 5 + f.x / 30) * 0.25;
    ctx.save(); ctx.translate(f.x, f.y + Math.sin(t / 15 + f.x) * 4); ctx.rotate(w * 0.3);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#b8d4e6';
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7fa6c4';
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(20, -7 + w * 8); ctx.lineTo(20, 7 + w * 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d86a8'; ctx.beginPath(); ctx.ellipse(-1, -3, 9, 2.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(-7, -1.5, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  }
  function drawGull(ctx, g, wing) {
    ctx.save(); ctx.translate(BX, g.y); ctx.rotate(g.rot);
    // stražnje krilo
    const a = Math.sin(wing) * 0.9;
    ctx.fillStyle = '#9aa6b2';
    ctx.beginPath(); ctx.moveTo(-2, -3); ctx.quadraticCurveTo(-10, -14 - a * 14, -24, -8 - a * 18); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    // tijelo
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,70,80,.35)'; ctx.lineWidth = 1; ctx.stroke();
    // rep
    ctx.fillStyle = '#e9eef2';
    ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(-25, -6); ctx.lineTo(-24, 4); ctx.lineTo(-13, 4); ctx.closePath(); ctx.fill();
    // glava
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(12, -7, 8.5, 0, 7); ctx.fill();
    // kljun (žuti s crvenom točkom)
    ctx.fillStyle = '#f5c518';
    ctx.beginPath(); ctx.moveTo(18, -8); ctx.lineTo(30, -5); ctx.lineTo(18, -3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0362c'; ctx.beginPath(); ctx.arc(26, -4.6, 1.6, 0, 7); ctx.fill();
    // oko
    ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(14, -9, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(14.6, -9.6, 0.7, 0, 7); ctx.fill();
    // prednje krilo (sivo s crnim vrhom)
    ctx.fillStyle = '#b7c2cc';
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.quadraticCurveTo(-4, -16 - a * 16, -20, -12 - a * 22); ctx.lineTo(-9, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.moveTo(-14, -9 - a * 16); ctx.lineTo(-20, -12 - a * 22); ctx.lineTo(-12, -4 - a * 10); ctx.closePath(); ctx.fill();
    // nogice
    ctx.strokeStyle = '#e8a33a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-3, 10); ctx.lineTo(-7, 14); ctx.moveTo(2, 10); ctx.lineTo(-2, 14); ctx.stroke();
    ctx.restore();
  }

  function play(host, opts) {
    opts = opts || {};
    const isTouch = matchMedia('(pointer: coarse)').matches;
    host.innerHTML = `<div class="sk-wrap gb-wrap">
      <canvas class="sk-cv" aria-label="Galeb"></canvas>
      <div class="sk-top"><button class="sk-btn sk-x" data-sk="exit" aria-label="Izađi">✕</button><button class="sk-btn sk-p" data-sk="pause" aria-label="Pauza">❚❚</button></div>
      <div class="sk-ov hid"></div>
    </div>`;
    const wrap = host.querySelector('.sk-wrap'), cv = host.querySelector('canvas'), ctx = cv.getContext('2d');
    const ov = host.querySelector('.sk-ov');
    let g = null, scale = 1, raf = 0, last = 0, acc = 0, paused = false, dead = false, stopped = false, flapQ = false;
    let lastBg = '', fx = [], msgs = [], shake = 0, wing = 0, wingV = 0, frameT = 0, overAt = 0;
    const beep = (f, d, ty) => { if (opts.sound && opts.beep) opts.beep(f, d, ty); };

    function fit() {
      const r = wrap.getBoundingClientRect();
      const cw = Math.max(200, r.width), ch = Math.max(300, r.height);
      scale = Math.min(cw / W, ch / H);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = Math.round(W * scale) + 'px'; cv.style.height = Math.round(H * scale) + 'px';
      cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    }
    function start() {
      g = newGame((Math.random() * 1e9) | 0);
      fx = []; msgs = []; dead = false; paused = false; flapQ = false; ov.classList.add('hid');
      last = performance.now(); acc = 0;
      if (opts.onStart) opts.onStart(); // server pamti početak igre (provjera trajanja rezultata)
    }
    function say(t, col, size, life) { msgs.push({ t, y: H * 0.3, life: life || 90, size: size || 30, col: col || '#fff' }); }
    function handle(ev) {
      if (ev.e === 'flap') { wingV = 0.55; beep(520, 0.04, 'triangle'); }
      else if (ev.e === 'start') { wingV = 0.55; }
      else if (ev.e === 'pass') {
        beep(ev.n % 10 === 0 ? 880 : 660, 0.06, 'sine');
        if (ev.n % 10 === 0) say(`${ev.n} jarbola!`, '#ffe45c', 28, 80);
      } else if (ev.e === 'zone') { say(ev.name, '#fff', 34, 110); beep(990, 0.15, 'sine'); }
      else if (ev.e === 'fish') {
        say('+' + FISH_PTS + ' 🐟', '#bfe9ff', 24, 50);
        beep(1100, 0.06, 'sine'); setTimeout(() => beep(1400, 0.06, 'sine'), 60);
        for (let k = 0; k < 10; k++) fx.push({ x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.7) * 5, life: 26, c: '#dff4ff' });
      } else if (ev.e === 'hit') { shake = 12; beep(180, 0.25, 'sawtooth'); for (let k = 0; k < 14; k++) fx.push({ x: BX, y: g.y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 30, c: '#fff', fe: 1 }); }
      else if (ev.e === 'splash') { shake = 8; beep(140, 0.3, 'sawtooth'); }
      else if (ev.e === 'over') { for (let k = 0; k < 16; k++) fx.push({ x: BX, y: SEA, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 7, life: 34, c: 'rgba(220,240,255,.9)' }); }
    }
    function frame(now) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last); last = now;
      if (!paused && !dead) {
        acc += dt;
        while (acc >= 1000 / 60) {
          acc -= 1000 / 60;
          frameT++;
          step(g, flapQ); flapQ = false;
          for (const ev of g.events) handle(ev);
          g.events.length = 0;
          if (g.over) { dead = true; setTimeout(over, 650); break; }
        }
      } else frameT++;
      draw();
    }
    function draw() {
      const col = colorsAt(g.passed), d = g.dist;
      // prazan prostor oko igre (visoki mobiteli) u boji neba i mora
      const bg = `linear-gradient(${col.sky[0]} 0 50%, ${col.sea[1]} 50%)`;
      if (bg !== lastBg) { wrap.style.background = bg; lastBg = bg; }
      const gr = ctx.createLinearGradient(0, 0, 0, SEA); gr.addColorStop(0, col.sky[0]); gr.addColorStop(1, col.sky[1]);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.save();
      if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.88; if (shake < 0.5) shake = 0; }
      // sunce ili mjesec, zvijezde noću
      if (col.night) {
        for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(255,255,240,${0.3 + hash(k * 7) * 0.6})`; ctx.beginPath(); ctx.arc((((hash(k) * W - d * 0.03) % W) + W) % W, hash(k * 3) * SEA * 0.7, 0.8 + hash(k * 5), 0, 7); ctx.fill(); }
        ctx.fillStyle = '#f4f1d0'; ctx.beginPath(); ctx.arc(380, 110, 26, 0, 7); ctx.fill();
        ctx.fillStyle = col.sky[0]; ctx.beginPath(); ctx.arc(392, 102, 22, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,240,190,.35)'; ctx.beginPath(); ctx.arc(370, 120, 50, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff3c2'; ctx.beginPath(); ctx.arc(370, 120, 32, 0, 7); ctx.fill();
      }
      // oblaci (sporo)
      for (let k = Math.floor(d * 0.15 / 220) - 1; k < Math.floor((d * 0.15 + W) / 220) + 2; k++) {
        const r1 = hash(k * 13 + 5), x = k * 220 - d * 0.15, y = 60 + r1 * 200;
        ctx.fillStyle = col.night ? 'rgba(200,210,255,.12)' : 'rgba(255,255,255,.6)';
        for (let s = 0; s < 3; s++) { ctx.beginPath(); ctx.arc(x + s * 24, y - (s % 2) * 10, 20 + r1 * 6, 0, 7); ctx.fill(); }
      }
      // otoci u daljini
      ctx.fillStyle = col.night ? 'rgba(10,15,40,.8)' : 'rgba(80,110,130,.45)';
      for (let k = Math.floor(d * 0.3 / 300) - 1; k < Math.floor((d * 0.3 + W) / 300) + 2; k++) {
        const r1 = hash(k * 31 + 1), x = k * 300 - d * 0.3, w = 140 + r1 * 140, h = 30 + r1 * 45;
        ctx.beginPath(); ctx.moveTo(x, SEA); ctx.quadraticCurveTo(x + w * 0.35, SEA - h * 1.6, x + w * 0.6, SEA - h); ctx.quadraticCurveTo(x + w * 0.8, SEA - h * 0.6, x + w, SEA); ctx.closePath(); ctx.fill();
        if (r1 > 0.6) { // svjetionik
          const lx = x + w * 0.62, ly = SEA - h - 2;
          ctx.fillStyle = col.night ? '#ccc' : '#f4f4f4'; ctx.fillRect(lx - 3, ly - 24, 6, 24);
          ctx.fillStyle = '#d33'; ctx.fillRect(lx - 3, ly - 16, 6, 5);
          if (col.night && Math.floor(frameT / 30) % 2) { ctx.fillStyle = 'rgba(255,240,150,.9)'; ctx.beginPath(); ctx.arc(lx, ly - 26, 4, 0, 7); ctx.fill(); }
          ctx.fillStyle = col.night ? 'rgba(10,15,40,.8)' : 'rgba(80,110,130,.45)';
        }
      }
      // more
      const sg = ctx.createLinearGradient(0, SEA, 0, H); sg.addColorStop(0, col.sea[0]); sg.addColorStop(1, col.sea[1]);
      ctx.fillStyle = sg; ctx.fillRect(0, SEA - 2, W, H - SEA + 2);
      // prepreke
      for (const m of g.masts) if (m.x > -90 && m.x < W + 90) drawObstacle(ctx, m, frameT);
      for (const f of g.fish) if (f.x > -30 && f.x < W + 30) drawFish(ctx, f, frameT);
      // valovi preko dna brodova
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
      for (let row = 0; row < 4; row++) {
        const y = SEA + 6 + row * 20, off = (d * (1 + row * 0.2)) % 40;
        ctx.beginPath();
        for (let x = -off; x < W + 40; x += 40) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 5, x + 20, y); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, SEA - 2, W, 3);
      // galeb
      if (!g.dying && !g.over) { wing += 0.12 + wingV; wingV *= 0.86; if (!g.started) wing += 0.08; }
      drawGull(ctx, g, wing);
      // čestice
      for (const p of fx) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.2; p.life--;
        ctx.globalAlpha = Math.max(0, p.life / 30); ctx.fillStyle = p.c;
        if (p.fe) { ctx.beginPath(); ctx.ellipse(p.x, p.y, 4, 1.6, p.vx, 0, 7); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, 7); ctx.fill(); }
      }
      ctx.globalAlpha = 1; fx = fx.filter(p => p.life > 0);
      ctx.restore();
      hud();
    }
    function hud() {
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      if (g.started) {
        ctx.font = '900 52px system-ui, sans-serif'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,.45)';
        ctx.strokeText(String(score(g)), W / 2, 92); ctx.fillStyle = '#fff'; ctx.fillText(String(score(g)), W / 2, 92);
        ctx.font = 'bold 14px system-ui, sans-serif'; ctx.lineWidth = 4;
        const sub = `⛵ ${g.passed}   🐟 ${g.fishN}`;
        ctx.strokeText(sub, W / 2, 116); ctx.fillText(sub, W / 2, 116);
      }
      for (const m of msgs) {
        m.life--; m.y -= 0.3;
        ctx.globalAlpha = Math.min(1, m.life / 25);
        ctx.font = `900 ${m.size}px system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.5)';
        ctx.strokeText(m.t, W / 2, m.y); ctx.fillStyle = m.col; ctx.fillText(m.t, W / 2, m.y);
      }
      ctx.globalAlpha = 1; msgs = msgs.filter(m => m.life > 0);
      if (!g.started) {
        ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(ctx, W / 2 - 170, H * 0.56, 340, 92, 16); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '900 26px system-ui, sans-serif';
        ctx.fillText(isTouch ? 'Dodirni za let' : 'Razmak ili klik za let', W / 2, H * 0.56 + 38);
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText('Leti između jarbola i tereta, hvataj ribe.', W / 2, H * 0.56 + 64);
        ctx.fillText('Ne diraj more!', W / 2, H * 0.56 + 82);
        if (opts.best) { ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillText('Rekord: ' + opts.best, W / 2, H * 0.56 - 14); }
      }
    }
    function over() {
      if (stopped) return;
      const res = { score: score(g), masts: g.passed, fish: g.fishN, ms: Math.round(g.t * 1000 / 60) };
      const best = opts.best || 0, rec = res.score > best && res.score > 0;
      ov.innerHTML = `<div class="sk-card">
        <h2>${rec ? '🏆 Novi rekord!' : 'Pljus!'}</h2>
        <div class="sk-res"><div><b>${res.score}</b><small>bodova</small></div><div><b>${res.masts}</b><small>jarbola</small></div><div><b>${res.fish}</b><small>riba</small></div></div>
        <p class="muted">${rec ? (best ? `Prijašnji rekord: ${best}` : 'Prvi rezultat je zapisan.') : `Tvoj rekord: ${best}`} · ${zoneOf(res.masts).name}</p>
        <div class="sk-extra"></div>
        <div class="row"><button data-sk="again">Igraj ponovno</button><button class="ghost" data-sk="exit">Izbornik</button></div>
        <p class="muted sk-hint">${isTouch ? 'Ili dodirni ekran za novu igru' : 'Ili pritisni razmak ili Enter za novu igru'}</p>
      </div>`;
      ov.classList.remove('hid');
      if (rec) opts.best = res.score;
      if (opts.onEnd) opts.onEnd(res, ov.querySelector('.sk-extra'));
      overAt = performance.now();
    }
    const canRestart = () => dead && !ov.classList.contains('hid') && performance.now() - overAt > 900;
    function setPause(p) {
      if (dead) return;
      paused = p;
      if (p) {
        ov.innerHTML = `<div class="sk-card"><h2>Pauza</h2><p class="muted">Bodovi: ${score(g)} · ${g.passed} jarbola</p><div class="row"><button data-sk="resume">Nastavi</button><button class="ghost" data-sk="exit">Izađi</button></div></div>`;
        ov.classList.remove('hid');
      } else { ov.classList.add('hid'); last = performance.now(); acc = 0; }
    }
    // ---------- upravljanje: dodir / klik / razmak = zamah krilima ----------
    const flap = () => { if (!dead && !paused) flapQ = true; };
    wrap.addEventListener('pointerdown', e => {
      if (!e.target.closest('button') && canRestart()) { e.preventDefault(); start(); return; } // dodir = nova igra (prijedlog #29)
      if (e.target.closest('button') || !ov.classList.contains('hid')) return;
      e.preventDefault(); flap();
    });
    const onKey = e => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!dead) setPause(!paused); return; }
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        if (e.repeat) return;
        if (canRestart()) return start();
        flap();
      }
    };
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-sk]'); if (!b) return;
      const a = b.dataset.sk;
      if (a === 'exit') { api.stop(); if (opts.onExit) opts.onExit(); }
      else if (a === 'pause') setPause(!paused);
      else if (a === 'resume') setPause(false);
      else if (a === 'again') start();
    });
    const onVis = () => { if (document.hidden && !paused && !dead && g.started) setPause(true); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', onVis);
    fit(); start();
    raf = requestAnimationFrame(t => { last = t; frame(t); });
    const api = {
      stop() {
        if (stopped) return; stopped = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', fit);
        document.removeEventListener('visibilitychange', onVis);
      },
      get game() { return g; },
    };
    play.last = api; // za testove u pregledniku
    return api;
  }

  const api = Object.assign({ NAME: 'Galeb' }, Engine, { play });
  if (typeof module !== 'undefined') module.exports = api;
  else window.Galeb = api;
})();
