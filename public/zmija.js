/* Zmija – zmija u vinogradu.
 * Zmija gmiže po livadi ograđenoj suhozidom i jede grozdove; svaki grozd je bod i zmija naraste.
 * Povremeno izraste smokva (+5) koja brzo nestane, a s vremenom u livadi niče sve više kamenja.
 * Zid, kamen ili vlastiti rep = kraj. Što je zmija sitija, to je brža.
 * Dio "Engine" (newGame/turn/step/replay) je čist i radi i u Nodeu: server ponovno odigra cijelu igru
 * iz zapisa poteza (seed + skretanja) pa se rezultat na ljestvici ne može izmisliti.
 * "Play" crta na canvas u pregledniku. */
(function () {
  'use strict';
  const COLS = 18, ROWS = 24;             // livada (polja)
  const C = 25;                           // veličina polja (logičke jedinice)
  const W = 480, H = 720;                 // svijet, uvijek isti omjer pa je igra ista za sve
  const OX = (W - COLS * C) / 2, OY = 100; // gornji lijevi kut livade
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 gore, 1 desno, 2 dolje, 3 lijevo
  const DIRS = 'URDL';
  const FIG_PTS = 5, FIG_EVERY = 5, FIG_TTL = 45;  // smokva: svaki 5. grozd, nestane nakon 45 koraka
  const STONE_EVERY = 8, STONE_MAX = 14;           // kamen: svaki 8. grozd
  const SPS0 = 6, SPS_UP = 0.1, SPS_MAX = 12;      // koraka u sekundi (raste s grozdovima)
  const MAX_MOVES = 250000, MAX_LOG = 400000;      // granice za provjeru na serveru
  const sps = eaten => Math.min(SPS_MAX, SPS0 + eaten * SPS_UP);
  const interval = eaten => 1000 / sps(eaten);

  // ---------- slučajni brojevi (iz sjemena, pa je ista igra ista za isto sjeme) ----------
  function rnd(g) {
    let t = g.r = (g.r + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }

  function newGame(seed) {
    const s = (seed >>> 0) || 1;
    const g = {
      seed: s, r: s, body: [], dir: 0, q: [], grow: 0, food: null, fig: null, stones: [],
      eaten: 0, figN: 0, moves: 0, ms: 0, started: false, over: false, why: '', events: [],
      occ: new Uint8Array(COLS * ROWS), // 1 = zmija, 2 = kamen
    };
    const x = COLS >> 1, y = ROWS - 7;
    for (let i = 0; i < 3; i++) { g.body.push({ x, y: y + i }); g.occ[(y + i) * COLS + x] = 1; }
    g.food = place(g, 0);
    return g;
  }
  const score = g => g.eaten + g.figN * FIG_PTS;
  const free = (g, x, y) => !g.occ[y * COLS + x] && !(g.food && g.food.x === x && g.food.y === y) && !(g.fig && g.fig.x === x && g.fig.y === y);

  /** slučajno slobodno polje; far = koliko daleko od glave (kamen ne smije pasti zmiji pred nos) */
  function place(g, far) {
    const h = g.body[0];
    const ok = (x, y) => free(g, x, y) && (!far || Math.abs(x - h.x) + Math.abs(y - h.y) > far);
    for (let k = 0; k < 300; k++) {
      const x = Math.floor(rnd(g) * COLS), y = Math.floor(rnd(g) * ROWS);
      if (ok(x, y)) return { x, y };
    }
    const all = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (ok(x, y)) all.push({ x, y });
    return all.length ? all[Math.floor(rnd(g) * all.length)] : null;
  }
  // kamen ne smije zatvoriti prolaz: ne uz rub i ne uz drugi kamen (nikad ne nastane zatvoren kut)
  function placeStone(g) {
    const h = g.body[0];
    for (let k = 0; k < 300; k++) {
      const x = 1 + Math.floor(rnd(g) * (COLS - 2)), y = 1 + Math.floor(rnd(g) * (ROWS - 2));
      if (!free(g, x, y) || Math.abs(x - h.x) + Math.abs(y - h.y) <= 5) continue;
      // ne ravno ispred glave
      const ahead = DX[g.dir] ? (y === h.y && Math.sign(x - h.x) === DX[g.dir]) : (x === h.x && Math.sign(y - h.y) === DY[g.dir]);
      if (ahead) continue;
      let near = false;
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (g.occ[yy * COLS + xx] === 2) near = true;
      if (!near) return { x, y };
    }
    return null;
  }

  /** skretanje (strelica ili potez prstom); vraća true ako je prihvaćeno */
  function turn(g, d) {
    if (g.over || !(d >= 0 && d <= 3)) return false;
    if (!g.started) {
      if (d === (g.dir + 2) % 4) return false; // ne može unatrag u vlastiti rep
      g.started = true; g.events.push({ e: 'start' });
      if (d !== g.dir) g.q.push(d);
      return true;
    }
    const last = g.q.length ? g.q[g.q.length - 1] : g.dir;
    if (g.q.length >= 3 || d === last || d === (last + 2) % 4) return false;
    g.q.push(d);
    return true;
  }

  /** jedan korak zmije (koliko traje: interval(g.eaten)) */
  function step(g) {
    if (g.over || !g.started) return g;
    if (g.q.length) g.dir = g.q.shift();
    g.ms += interval(g.eaten); g.moves++;
    const h = g.body[0], nx = h.x + DX[g.dir], ny = h.y + DY[g.dir];
    const die = why => { g.over = true; g.why = why; g.events.push({ e: 'over', why }); return g; };
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return die('zid');
    const i = ny * COLS + nx, tail = g.body[g.body.length - 1];
    if (g.occ[i] === 2) return die('kamen');
    if (g.occ[i] === 1 && !(g.grow === 0 && tail.x === nx && tail.y === ny)) return die('rep');
    if (g.grow > 0) g.grow--;
    else { g.body.pop(); g.occ[tail.y * COLS + tail.x] = 0; }
    g.body.unshift({ x: nx, y: ny }); g.occ[i] = 1;
    if (g.fig) {
      if (g.fig.x === nx && g.fig.y === ny) { g.figN++; g.grow += 1; g.events.push({ e: 'fig', x: nx, y: ny }); g.fig = null; }
      else if (--g.fig.ttl <= 0) { g.fig = null; g.events.push({ e: 'figGone' }); }
    }
    if (g.food && g.food.x === nx && g.food.y === ny) {
      g.eaten++; g.grow += 1;
      g.events.push({ e: 'eat', x: nx, y: ny, n: g.eaten });
      g.food = null;
      if (g.eaten % STONE_EVERY === 0 && g.stones.length < STONE_MAX) {
        const s = placeStone(g);
        if (s) { g.stones.push(s); g.occ[s.y * COLS + s.x] = 2; g.events.push({ e: 'stone', x: s.x, y: s.y }); }
      }
      g.food = place(g, 0);
      if (g.eaten % FIG_EVERY === 0 && !g.fig) {
        const f = place(g, 3);
        if (f) { g.fig = { x: f.x, y: f.y, ttl: FIG_TTL }; g.events.push({ e: 'figNew' }); }
      }
      if (!g.food) return die('puno'); // livada je puna (gotovo nemoguće)
    }
    return g;
  }

  // ---------- zapis poteza: "<koliko koraka od prošlog skretanja u bazi 36><smjer URDL>"... ----------
  function encode(log) {
    let s = '', prev = 0;
    for (const [k, d] of log) { s += (k - prev).toString(36) + DIRS[d]; prev = k; }
    return s;
  }
  function decode(s) {
    if (typeof s !== 'string' || s.length > MAX_LOG || !/^([0-9a-z]+[URDL])*$/.test(s)) return null;
    const out = []; let k = 0;
    for (const m of s.matchAll(/([0-9a-z]+)([URDL])/g)) { k += parseInt(m[1], 36); out.push([k, DIRS.indexOf(m[2])]); }
    return out;
  }
  /** ponovno odigraj igru iz sjemena i zapisa poteza (server); null ako zapis ne valja */
  function replay(seed, s) {
    const log = decode(s);
    if (!log) return null;
    const g = newGame(seed);
    let i = 0;
    while (!g.over && g.moves <= MAX_MOVES) {
      while (i < log.length && log[i][0] === g.moves) { turn(g, log[i][1]); i++; }
      if (i < log.length && log[i][0] < g.moves) return null;
      if (!g.started) return null; // igra nikad nije ni krenula
      step(g);
    }
    g.events.length = 0;
    return g.over ? g : null;
  }

  const Engine = { COLS, ROWS, FIG_PTS, FIG_TTL, FIG_EVERY, STONE_EVERY, SPS_MAX, sps, interval, newGame, turn, step, score, encode, decode, replay };

  // ================= crtanje (samo preglednik) =================
  const hash = a => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const cx = x => OX + x * C + C / 2, cy = y => OY + y * C + C / 2;

  // pozadina (livada + suhozid) se nacrta jednom u zaseban canvas
  function bgCanvas() {
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const g = c.getContext('2d'); g.scale(2, 2);
    const sky = g.createLinearGradient(0, 0, 0, OY);
    sky.addColorStop(0, '#2d4a1e'); sky.addColorStop(1, '#3b5c26');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // suhozid oko livade: nepravilno kamenje u redovima
    g.fillStyle = '#7d7466'; g.fillRect(OX - 14, OY - 14, COLS * C + 28, ROWS * C + 28);
    const wall = (x0, y0, w, h, seed) => {
      let y = y0, row = 0;
      while (y < y0 + h - 1) {
        const rh = Math.min(7 + hash(seed + row * 7) * 4, y0 + h - y);
        let x = x0 - hash(seed + row) * 10;
        let k = 0;
        while (x < x0 + w) {
          const sw = 12 + hash(seed + row * 31 + k * 3) * 16;
          const x1 = Math.max(x, x0), x2 = Math.min(x + sw - 1.5, x0 + w);
          if (x2 - x1 > 2) {
            const l = 62 + hash(seed + row * 13 + k) * 22;
            g.fillStyle = `hsl(38, 9%, ${l}%)`; rr(g, x1, y, x2 - x1, rh - 1.5, 2.5); g.fill();
            g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x1 + 1, y + 0.5, x2 - x1 - 2, 1.2);
          }
          x += sw; k++;
        }
        y += rh; row++;
      }
    };
    wall(OX - 14, OY - 14, COLS * C + 28, 14, 11);
    wall(OX - 14, OY + ROWS * C, COLS * C + 28, 14, 23);
    wall(OX - 14, OY, 14, ROWS * C, 37);
    wall(OX + COLS * C, OY, 14, ROWS * C, 53);
    // livada: dvije nijanse trave, cvjetići i vlati
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      g.fillStyle = (x + y) % 2 ? '#7fb93e' : '#88c246';
      g.fillRect(OX + x * C, OY + y * C, C, C);
    }
    for (let k = 0; k < 140; k++) {
      const x = OX + hash(k * 3 + 1) * COLS * C, y = OY + hash(k * 5 + 2) * ROWS * C;
      g.strokeStyle = 'rgba(40,90,20,.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x + 2, y); g.lineTo(x + 3, y - 4); g.stroke();
    }
    const FL = ['#fff', '#ffe066', '#c9a2ff'];
    for (let k = 0; k < 26; k++) {
      const x = OX + 6 + hash(k * 11 + 7) * (COLS * C - 12), y = OY + 6 + hash(k * 13 + 9) * (ROWS * C - 12);
      g.fillStyle = FL[k % 3];
      for (let p = 0; p < 5; p++) { const a = p * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.6, 0, 7); g.fill(); }
      g.fillStyle = '#f2a11f'; g.beginPath(); g.arc(x, y, 1.2, 0, 7); g.fill();
    }
    // vinova loza iznad zida (ukras u zaglavlju)
    g.strokeStyle = '#5b3b1d'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, OY - 26);
    for (let x = 0; x <= W; x += 40) g.quadraticCurveTo(x + 20, OY - 34 + (x / 40 % 2) * 10, x + 40, OY - 26);
    g.stroke();
    for (let x = 16; x < W; x += 52) {
      g.fillStyle = '#4f8a2a'; g.beginPath(); g.ellipse(x, OY - 33, 9, 6, -0.5, 0, 7); g.fill();
      g.fillStyle = '#3d7020'; g.beginPath(); g.ellipse(x + 13, OY - 22, 8, 5, 0.6, 0, 7); g.fill();
    }
    return c;
  }
  function drawGrapes(ctx, x, y, t, s) {
    s = s || 1;
    const b = Math.sin(t / 14) * 1.2;
    ctx.save(); ctx.translate(x, y + b); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(1, 11 - b, 8, 2.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b4a22'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(1, -12); ctx.stroke();
    ctx.fillStyle = '#4f9a2c'; ctx.beginPath(); ctx.ellipse(5, -10, 5, 3, -0.4, 0, 7); ctx.fill();
    const P = [[-4, -4], [0, -5], [4, -4], [-2, 0], [2, 0], [-4, 2.5], [4, 2.5], [0, 4], [-1.5, 7.5], [1.5, 7.5]];
    for (const [px, py] of P) {
      ctx.fillStyle = '#6b2d8c'; ctx.beginPath(); ctx.arc(px, py, 3.1, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(px - 1, py - 1, 1, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawFig(ctx, f, t) {
    const x = cx(f.x), y = cy(f.y), left = f.ttl / FIG_TTL;
    // prsten koji se smanjuje (koliko još vremena)
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke();
    const p = 1 + Math.sin(t / 5) * 0.06;
    ctx.save(); ctx.translate(x, y + 1); ctx.scale(p, p);
    ctx.fillStyle = '#7a3e5c';
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.bezierCurveTo(9, -5, 10, 8, 0, 8.5); ctx.bezierCurveTo(-10, 8, -9, -5, 0, -9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.ellipse(-3, 0, 2, 4, 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = '#4f8a2a'; ctx.fillRect(-1.2, -12, 2.4, 4);
    ctx.restore();
  }
  function drawStone(ctx, s, a) {
    const x = cx(s.x), y = cy(s.y), k = hash(s.x * 31 + s.y * 7);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(a, a);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(2, 7, 11, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a9487';
    ctx.beginPath(); ctx.moveTo(-10, 5); ctx.quadraticCurveTo(-11, -6 - k * 3, -2, -9); ctx.quadraticCurveTo(9, -9, 10, 0); ctx.quadraticCurveTo(11, 7, 0, 8); ctx.quadraticCurveTo(-8, 8, -10, 5); ctx.fill();
    ctx.fillStyle = '#b8b2a5'; ctx.beginPath(); ctx.ellipse(-2, -4, 5, 2.5, -0.3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(60,55,45,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(5, 3); ctx.stroke();
    ctx.restore();
  }
  function drawSnake(ctx, pts, dir, t, dead) {
    if (!pts.length) return;
    const line = (w, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
      ctx.stroke();
    };
    ctx.save(); ctx.translate(2, 3); line(20, 'rgba(0,0,0,.18)'); ctx.restore();
    line(21, dead ? '#5b5f3a' : '#22551f');
    line(17, dead ? '#8a8f5a' : '#3f9a35');
    line(6, dead ? '#a5a774' : '#5cb84a');
    // šare: žuti rombovi uzduž leđa
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i], [px, py] = pts[i - 1];
      const a = Math.atan2(y - py, x - px);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = i % 2 ? '#e9d24b' : '#d3b83a';
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(0, -3.2); ctx.lineTo(4, 0); ctx.lineTo(0, 3.2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // glava
    const [hx, hy] = pts[0];
    const a = pts.length > 1 ? Math.atan2(hy - pts[1][1], hx - pts[1][0]) : [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir];
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
    // jezik (palucka svakih nekoliko trenutaka)
    if (!dead && (t % 70) < 14) {
      const L = 8 + Math.sin(t / 2) * 2;
      ctx.strokeStyle = '#d6283a'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(11 + L, 0); ctx.lineTo(14 + L, -3); ctx.moveTo(11 + L, 0); ctx.lineTo(14 + L, 3); ctx.stroke();
    }
    ctx.fillStyle = dead ? '#5b5f3a' : '#22551f'; ctx.beginPath(); ctx.ellipse(2, 0, 13, 11.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = dead ? '#8a8f5a' : '#45a43a'; ctx.beginPath(); ctx.ellipse(2, 0, 11, 9.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(0, -3, 6, 3, 0, 0, 7); ctx.fill();
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(5, s * 5.5, 3.6, 0, 7); ctx.fill();
      if (dead) {
        ctx.strokeStyle = '#222'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(3.5, s * 5.5 - 1.6); ctx.lineTo(6.5, s * 5.5 + 1.6); ctx.moveTo(6.5, s * 5.5 - 1.6); ctx.lineTo(3.5, s * 5.5 + 1.6); ctx.stroke();
      } else {
        ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.ellipse(6, s * 5.5, 1.2, 2.6, 0, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(12, -2, 0.9, 0, 7); ctx.arc(12, 2, 0.9, 0, 7); ctx.fill();
    ctx.restore();
  }

  function play(host, opts) {
    opts = opts || {};
    const isTouch = matchMedia('(pointer: coarse)').matches;
    host.innerHTML = `<div class="sk-wrap zm-wrap">
      <canvas class="sk-cv" aria-label="Zmija"></canvas>
      <div class="sk-top"><button class="sk-btn sk-x" data-sk="exit" aria-label="Izađi">✕</button><button class="sk-btn sk-p" data-sk="pause" aria-label="Pauza">❚❚</button></div>
      <div class="zm-pad hid"><button class="zm-k" data-d="0" aria-label="Gore">▲</button><button class="zm-k" data-d="3" aria-label="Lijevo">◀</button><button class="zm-k" data-d="1" aria-label="Desno">▶</button><button class="zm-k" data-d="2" aria-label="Dolje">▼</button></div>
      <div class="sk-ov hid"></div>
    </div>`;
    const wrap = host.querySelector('.sk-wrap'), cv = host.querySelector('canvas'), ctx = cv.getContext('2d');
    const ov = host.querySelector('.sk-ov'), pad = host.querySelector('.zm-pad');
    const bg = bgCanvas();
    let g = null, log = [], prev = null, scale = 1, raf = 0, last = 0, acc = 0, paused = false, dead = false, stopped = false;
    let fx = [], msgs = [], shake = 0, frameT = 0, overAt = 0, stoneT = new Map();
    const beep = (f, d, ty) => { if (opts.sound && opts.beep) opts.beep(f, d, ty); };

    const PAD_H = 200;
    function fit() {
      const r = wrap.getBoundingClientRect();
      const cw = Math.max(200, r.width), ch = Math.max(300, r.height);
      let s = Math.min(cw / W, ch / H), padOn = false;
      if (isTouch) {
        const s2 = Math.min(cw / W, (ch - PAD_H) / H);
        if (s2 >= s * 0.8) { s = s2; padOn = true; } // ima mjesta za gumbe ispod livade
      }
      scale = s;
      pad.classList.toggle('hid', !padOn);
      cv.style.marginBottom = padOn ? Math.max(0, Math.min(PAD_H, ch - H * s)) + 'px' : '0';
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = Math.round(W * scale) + 'px'; cv.style.height = Math.round(H * scale) + 'px';
      cv.width = Math.round(W * scale * dpr); cv.height = Math.round(H * scale * dpr);
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    }
    function start() {
      const seed = (Math.random() * 4294967295) >>> 0 || 1;
      g = newGame(seed); log = []; prev = g.body.map(p => ({ x: p.x, y: p.y }));
      fx = []; msgs = []; dead = false; paused = false; ov.classList.add('hid'); stoneT = new Map();
      last = performance.now(); acc = 0;
      if (opts.onStart) opts.onStart(seed); // server pamti sjeme i početak igre (ponovno odigra zapis)
    }
    function say(t, col, size, life) { msgs.push({ t, y: OY + 120, life: life || 80, size: size || 28, col: col || '#fff' }); }
    function burst(x, y, n, cols) {
      for (let k = 0; k < n; k++) fx.push({ x, y, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.8) * 4, life: 28, c: cols[k % cols.length] });
    }
    function handle(ev) {
      if (ev.e === 'eat') {
        beep(660 + Math.min(12, ev.n % 13) * 30, 0.06, 'triangle');
        burst(cx(ev.x), cy(ev.y), 8, ['#8b3fb0', '#c08ae0', '#5b2678']);
        if (ev.n % 10 === 0) say(`${ev.n} grozdova!`, '#ffe45c', 28, 80);
      } else if (ev.e === 'fig') {
        say('+' + FIG_PTS + ' smokva', '#ffd2ea', 26, 60);
        beep(880, 0.07, 'sine'); setTimeout(() => beep(1320, 0.08, 'sine'), 70);
        burst(cx(ev.x), cy(ev.y), 14, ['#ffd2ea', '#7a3e5c', '#fff']);
      } else if (ev.e === 'figNew') beep(990, 0.05, 'sine');
      else if (ev.e === 'stone') { stoneT.set(ev.x + ',' + ev.y, frameT); beep(220, 0.08, 'square'); }
      else if (ev.e === 'over') {
        shake = 10; beep(160, 0.3, 'sawtooth');
        const h = g.body[0]; burst(cx(h.x), cy(h.y), 16, ['#fff', '#e9d24b', '#3f9a35']);
      }
    }
    function frame(now) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last); last = now;
      frameT++;
      if (!paused && !dead && g.started) {
        acc += dt;
        let iv = interval(g.eaten);
        while (acc >= iv) {
          acc -= iv;
          prev = g.body.map(p => ({ x: p.x, y: p.y }));
          step(g);
          for (const ev of g.events) handle(ev);
          g.events.length = 0;
          if (g.over) { dead = true; acc = 0; setTimeout(over, 700); break; }
          iv = interval(g.eaten);
        }
      }
      draw();
    }
    // točke tijela između prošlog i ovog koraka (glatko gmizanje)
    function points() {
      if (!g.started || dead) return g.body.map(p => [cx(p.x), cy(p.y)]);
      const f = Math.min(1, acc / interval(g.eaten)), out = [];
      for (let i = 0; i < g.body.length; i++) {
        const a = prev[Math.min(i, prev.length - 1)], b = g.body[i];
        out.push([cx(a.x + (b.x - a.x) * f), cy(a.y + (b.y - a.y) * f)]);
      }
      // rep ostaje na mjestu dok zmija raste
      return out;
    }
    function draw() {
      ctx.save();
      if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.88; if (shake < 0.5) shake = 0; }
      ctx.drawImage(bg, 0, 0, W, H);
      for (const s of g.stones) {
        const t0 = stoneT.get(s.x + ',' + s.y), a = t0 == null ? 1 : Math.min(1, (frameT - t0) / 20);
        drawStone(ctx, s, a);
      }
      if (g.food) drawGrapes(ctx, cx(g.food.x), cy(g.food.y), frameT);
      if (g.fig) drawFig(ctx, g.fig, frameT);
      drawSnake(ctx, points(), g.dir, frameT, dead);
      for (const p of fx) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.life--;
        ctx.globalAlpha = Math.max(0, p.life / 28); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1; fx = fx.filter(p => p.life > 0);
      ctx.restore();
      hud();
    }
    function hud() {
      ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
      const out = (t, x, y, font, col, align) => {
        ctx.font = font; ctx.textAlign = align || 'left'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.45)';
        ctx.strokeText(t, x, y); ctx.fillStyle = col || '#fff'; ctx.fillText(t, x, y);
      };
      out(String(score(g)), 22, 50, '900 40px system-ui, sans-serif', '#fff');
      drawGrapes(ctx, 26, 66, 0, 0.75);
      out(String(g.eaten), 38, 71, 'bold 14px system-ui, sans-serif', '#e8dcff');
      out('Brzina ' + Math.round(sps(g.eaten) * 10) / 10, 80, 71, 'bold 13px system-ui, sans-serif', '#d9f2c4');
      if (opts.best) out('Rekord ' + opts.best, W / 2, 50, 'bold 15px system-ui, sans-serif', '#ffe9a8', 'center');
      for (const m of msgs) {
        m.life--; m.y -= 0.3;
        ctx.globalAlpha = Math.min(1, m.life / 25);
        out(m.t, W / 2, m.y, `900 ${m.size}px system-ui, sans-serif`, m.col, 'center');
      }
      ctx.globalAlpha = 1; msgs = msgs.filter(m => m.life > 0);
      if (!g.started) {
        const y0 = OY + ROWS * C * 0.3;
        ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(ctx, W / 2 - 180, y0, 360, 112, 16); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 24px system-ui, sans-serif';
        ctx.fillText(isTouch ? 'Povuci prstom za smjer' : 'Strelice ili WASD za smjer', W / 2, y0 + 36);
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText('Jedi grozdove 🍇, smokva donosi +' + FIG_PTS + '.', W / 2, y0 + 62);
        ctx.fillText('Ne udaraj u zid, kamenje ni u svoj rep!', W / 2, y0 + 82);
        ctx.fillText(isTouch ? '(ili gumbi ispod livade)' : 'P za pauzu', W / 2, y0 + 101);
      }
    }
    function over() {
      if (stopped) return;
      const res = { score: score(g), food: g.eaten, fig: g.figN, len: g.body.length, ms: Math.round(g.ms), seed: g.seed, log: encode(log), moves: g.moves };
      const best = opts.best || 0, rec = res.score > best && res.score > 0;
      const why = { zid: 'Udarila je u suhozid.', kamen: 'Udarila je u kamen.', rep: 'Ugrizla je svoj rep.', puno: 'Livada je puna!' }[g.why] || '';
      ov.innerHTML = `<div class="sk-card">
        <h2>${rec ? '🏆 Novi rekord!' : 'Kraj!'}</h2>
        <p class="muted">${why}</p>
        <div class="sk-res"><div><b>${res.score}</b><small>bodova</small></div><div><b>${res.food}</b><small>grozdova</small></div><div><b>${res.fig}</b><small>smokava</small></div></div>
        <p class="muted">${rec ? (best ? `Prijašnji rekord: ${best}` : 'Prvi rezultat je zapisan.') : `Tvoj rekord: ${best}`}</p>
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
        ov.innerHTML = `<div class="sk-card"><h2>Pauza</h2><p class="muted">Bodovi: ${score(g)} · ${g.eaten} grozdova</p><div class="row"><button data-sk="resume">Nastavi</button><button class="ghost" data-sk="exit">Izađi</button></div></div>`;
        ov.classList.remove('hid');
      } else { ov.classList.add('hid'); last = performance.now(); }
    }
    // ---------- upravljanje: strelice / WASD, potez prstom, gumbi ----------
    function go(d) {
      if (dead || paused || !ov.classList.contains('hid')) return;
      if (turn(g, d)) { log.push([g.moves, d]); if (log.length === 1) last = performance.now(); }
    }
    let sw = null;
    wrap.addEventListener('pointerdown', e => {
      const k = e.target.closest('.zm-k');
      if (k) { e.preventDefault(); go(+k.dataset.d); return; }
      if (!e.target.closest('button') && canRestart()) { e.preventDefault(); start(); return; }
      if (e.target.closest('button') || !ov.classList.contains('hid')) return;
      e.preventDefault();
      sw = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    wrap.addEventListener('pointermove', e => {
      if (!sw || e.pointerId !== sw.id) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y, min = Math.max(14, 18 * scale);
      if (Math.abs(dx) < min && Math.abs(dy) < min) return;
      go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
      sw.x = e.clientX; sw.y = e.clientY; // isti potez može skrenuti više puta
    });
    const endSw = e => { if (sw && e.pointerId === sw.id) sw = null; };
    wrap.addEventListener('pointerup', endSw); wrap.addEventListener('pointercancel', endSw);
    const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
    const onKey = e => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!dead && g.started) setPause(!paused); return; }
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        if (canRestart()) return start();
        if (paused) return setPause(false);
        return;
      }
      if (e.code in KEYS) { e.preventDefault(); if (canRestart()) return; go(KEYS[e.code]); }
    };
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-sk]'); if (!b) return;
      const a = b.dataset.sk;
      if (a === 'exit') { api.stop(); if (opts.onExit) opts.onExit(); }
      else if (a === 'pause') { if (g.started) setPause(!paused); }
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
      go,
    };
    play.last = api; // za testove u pregledniku
    return api;
  }

  const api = Object.assign({ NAME: 'Zmija' }, Engine, { play });
  if (typeof module !== 'undefined') module.exports = api;
  else window.Zmija = api;
})();
