/* Šah – pravila (dijeli se između preglednika i servera)
 *
 * Ploča je niz od 64 polja: indeks = red * 8 + stupac, red 0 = 1. red (bijeli dolje), stupac 0 = a.
 * Figure: 'P','N','B','R','Q','K' bijele, mala slova crne, '' prazno polje.
 * Potezi su tekst u UCI obliku: 'e2e4', 'e7e8q' (promocija), 'e1g1' (rokada kraljem za 2 polja).
 * Uz poteze: 'resign' (predaja), 'draw' (ponudi remi / prihvati ponuđeni), 'decline' (odbij remi).
 *
 * Pravila: sve po FIDE – rokada (ne iz šaha, ne preko napadnutog polja), en passant, promocija u
 * bilo koju figuru, mat, pat, remi zbog nedovoljnog materijala, pravila 50 poteza i trostrukog
 * ponavljanja pozicije (oba remija se proglašavaju automatski).
 * Sat (online): svaki igrač ima zadano vrijeme za cijelu partiju + dodatak po potezu; kome istekne, gubi
 * (osim ako protivnik nema čime matirati – onda je remi).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SahEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FILES = 'abcdefgh';
  const sqName = s => FILES[s & 7] + ((s >> 3) + 1);
  const sqOf = n => FILES.indexOf(n[0]) + (+n[1] - 1) * 8;
  const isW = pc => pc !== '' && pc === pc.toUpperCase();
  const colorOf = pc => pc === '' ? '' : isW(pc) ? 'w' : 'b';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // satovi: minute po igraču + dodatak u sekundama po potezu
  const CLOCKS = { 3: 2, 5: 3, 10: 5, 15: 10 };
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  const N_OFF = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const K_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const B_DIR = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const R_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // unaprijed izračunati skokovi i zrake za svako polje (brže generiranje poteza)
  const jumps = offs => Array.from({ length: 64 }, (_, s) => offs.map(([df, dr]) => [(s & 7) + df, (s >> 3) + dr]).filter(([f, r]) => f >= 0 && f < 8 && r >= 0 && r < 8).map(([f, r]) => r * 8 + f));
  const rays = dirs => Array.from({ length: 64 }, (_, s) => dirs.map(([df, dr]) => {
    const out = []; let f = (s & 7) + df, r = (s >> 3) + dr;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) { out.push(r * 8 + f); f += df; r += dr; }
    return out;
  }).filter(a => a.length));
  const NJ = jumps(N_OFF), KJ = jumps(K_OFF), BR = rays(B_DIR), RR = rays(R_DIR);

  // ---------- pozicija ----------
  function fromFen(fen) {
    const [pl, side, cas, ep, half, full] = String(fen || START).trim().split(/\s+/);
    const b = Array(64).fill('');
    let r = 7, f = 0;
    for (const ch of pl) {
      if (ch === '/') { r--; f = 0; } else if (/\d/.test(ch)) f += +ch; else { b[r * 8 + f] = ch; f++; }
    }
    return { b, side: side === 'b' ? 'b' : 'w', castle: cas && cas !== '-' ? cas : '', ep: ep && ep !== '-' ? sqOf(ep) : -1, half: +half || 0, full: +full || 1 };
  }
  function toFen(pos) {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) { const pc = pos.b[r * 8 + f]; if (!pc) e++; else { if (e) s += e; e = 0; s += pc; } }
      if (e) s += e;
      if (r) s += '/';
    }
    return `${s} ${pos.side} ${pos.castle || '-'} ${pos.ep >= 0 ? sqName(pos.ep) : '-'} ${pos.half} ${pos.full}`;
  }
  const kingSq = (b, side) => b.indexOf(side === 'w' ? 'K' : 'k');

  /** je li polje s napadnuto figurama strane by */
  function attacked(b, s, by) {
    const w = by === 'w';
    // pješaci
    const pr = (s >> 3) + (w ? -1 : 1), f = s & 7;
    if (pr >= 0 && pr < 8) {
      const P = w ? 'P' : 'p';
      if (f > 0 && b[pr * 8 + f - 1] === P) return true;
      if (f < 7 && b[pr * 8 + f + 1] === P) return true;
    }
    const N = w ? 'N' : 'n', K = w ? 'K' : 'k', B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
    for (const t of NJ[s]) if (b[t] === N) return true;
    for (const t of KJ[s]) if (b[t] === K) return true;
    for (const ray of BR[s]) for (const t of ray) { const pc = b[t]; if (pc) { if (pc === B || pc === Q) return true; break; } }
    for (const ray of RR[s]) for (const t of ray) { const pc = b[t]; if (pc) { if (pc === R || pc === Q) return true; break; } }
    return false;
  }
  const inCheck = (pos, side) => { const k = kingSq(pos.b, side || pos.side); return k >= 0 && attacked(pos.b, k, (side || pos.side) === 'w' ? 'b' : 'w'); };

  /** pseudo-legalni potezi: { from, to, pc, cap, promo, ep, castle } */
  function pseudo(pos, capsOnly) {
    const { b, side } = pos, w = side === 'w', out = [];
    const own = pc => pc !== '' && (pc === pc.toUpperCase()) === w;
    const foe = pc => pc !== '' && (pc === pc.toUpperCase()) !== w;
    for (let s = 0; s < 64; s++) {
      const pc = b[s];
      if (!pc || !own(pc)) continue;
      const t = pc.toLowerCase();
      if (t === 'p') {
        const dir = w ? 8 : -8, r = s >> 3, f = s & 7, last = w ? 6 : 1;
        const push = (to, cap, ep) => {
          if (r === last) for (const pr of 'qrbn') out.push({ from: s, to, pc, cap, promo: pr, ep: false });
          else out.push({ from: s, to, pc, cap, promo: '', ep: !!ep });
        };
        const one = s + dir;
        if (!capsOnly || r === last) {
          if (b[one] === '') {
            push(one, '');
            if (!capsOnly && r === (w ? 1 : 6) && b[one + dir] === '') out.push({ from: s, to: one + dir, pc, cap: '', promo: '', ep: false, dbl: true });
          }
        }
        for (const df of [-1, 1]) {
          if (f + df < 0 || f + df > 7) continue;
          const to = one + df;
          if (foe(b[to])) push(to, b[to]);
          else if (to === pos.ep) push(to, w ? 'p' : 'P', true);
        }
      } else if (t === 'n' || t === 'k') {
        for (const to of (t === 'n' ? NJ : KJ)[s]) {
          const x = b[to];
          if (x === '' ? !capsOnly : foe(x)) out.push({ from: s, to, pc, cap: x, promo: '' });
        }
        if (t === 'k' && !capsOnly) castles(pos, s, out);
      } else {
        const rs = t === 'b' ? BR[s] : t === 'r' ? RR[s] : BR[s].concat(RR[s]);
        for (const ray of rs) for (const to of ray) {
          const x = b[to];
          if (x === '') { if (!capsOnly) out.push({ from: s, to, pc, cap: '', promo: '' }); continue; }
          if (foe(x)) out.push({ from: s, to, pc, cap: x, promo: '' });
          break;
        }
      }
    }
    return out;
  }
  function castles(pos, s, out) {
    const { b, side, castle } = pos, w = side === 'w', home = w ? 4 : 60, by = w ? 'b' : 'w';
    if (s !== home || !castle) return;
    const R = w ? 'R' : 'r';
    if (castle.includes(w ? 'K' : 'k') && b[home + 1] === '' && b[home + 2] === '' && b[home + 3] === R
      && !attacked(b, home, by) && !attacked(b, home + 1, by) && !attacked(b, home + 2, by)) out.push({ from: home, to: home + 2, pc: b[home], cap: '', promo: '', castle: 'k' });
    if (castle.includes(w ? 'Q' : 'q') && b[home - 1] === '' && b[home - 2] === '' && b[home - 3] === '' && b[home - 4] === R
      && !attacked(b, home, by) && !attacked(b, home - 1, by) && !attacked(b, home - 2, by)) out.push({ from: home, to: home - 2, pc: b[home], cap: '', promo: '', castle: 'q' });
  }

  const CASTLE_LOSS = { 0: 'Q', 4: 'KQ', 7: 'K', 56: 'q', 60: 'kq', 63: 'k' };
  /** nova pozicija nakon poteza (stara ostaje nepromijenjena) */
  function make(pos, m) {
    const b = pos.b.slice(), w = pos.side === 'w';
    b[m.to] = m.promo ? (w ? m.promo.toUpperCase() : m.promo) : m.pc;
    b[m.from] = '';
    if (m.ep) b[m.to + (w ? -8 : 8)] = '';
    if (m.castle) {
      const rf = m.castle === 'k' ? m.from + 3 : m.from - 4, rt = m.castle === 'k' ? m.from + 1 : m.from - 1;
      b[rt] = b[rf]; b[rf] = '';
    }
    let castle = pos.castle;
    if (castle) for (const sq of [m.from, m.to]) { const l = CASTLE_LOSS[sq]; if (l) for (const ch of l) castle = castle.replace(ch, ''); }
    const pawn = m.pc === 'P' || m.pc === 'p';
    return { b, side: w ? 'b' : 'w', castle, ep: m.dbl ? (m.from + m.to) >> 1 : -1, half: pawn || m.cap ? 0 : pos.half + 1, full: pos.full + (w ? 0 : 1) };
  }
  // je li potez legalan (vlastiti kralj nije u šahu nakon njega)
  function legalAfter(pos, m) { const n = make(pos, m); return inCheck(n, pos.side) ? null : n; }
  function legalMoves(pos) { return pseudo(pos).filter(m => legalAfter(pos, m)); }
  const uci = m => sqName(m.from) + sqName(m.to) + (m.promo || '');

  // ključ pozicije za ponavljanje (en passant samo ako se stvarno može uzeti)
  function posKey(pos) {
    let ep = '-';
    if (pos.ep >= 0 && pseudo(pos, true).some(m => m.ep && legalAfter(pos, m))) ep = pos.ep;
    return pos.b.map(x => x || '.').join('') + pos.side + (pos.castle || '-') + ep;
  }

  /** nedovoljan materijal za mat (obje strane) */
  function insufficient(b) {
    const pcs = [];
    for (let s = 0; s < 64; s++) { const x = b[s]; if (x && x !== 'K' && x !== 'k') pcs.push([x, s]); }
    if (!pcs.length) return true;
    if (pcs.some(([x]) => /[pqrPQR]/.test(x))) return false;
    if (pcs.length === 1) return true; // kralj i lovac/skakač protiv kralja
    // samo lovci, svi na poljima iste boje
    if (pcs.every(([x]) => x === 'b' || x === 'B')) { const c = pcs.map(([, s]) => ((s >> 3) + (s & 7)) & 1); return c.every(v => v === c[0]); }
    return false;
  }
  // može li strana side uopće matirati (za istek vremena: protiv golog kralja nema pobjede)
  // (samo kralj = ne; jedna laka figura = samo ako i protivnik ima još nešto osim kralja, pa mat postoji)
  function canMate(b, side) {
    const w = side === 'w', mine = [];
    let theirs = 0;
    for (let s = 0; s < 64; s++) {
      const x = b[s];
      if (!x || x === 'K' || x === 'k') continue;
      if (isW(x) === w) mine.push(x.toLowerCase()); else theirs++;
    }
    if (mine.some(x => x === 'p' || x === 'q' || x === 'r') || mine.length >= 2) return true;
    return mine.length === 1 && theirs > 0;
  }

  /** zapis poteza (SAN), npr. Nf3, exd5, O-O, e8=Q+ */
  function san(pos, m, legal) {
    let s;
    if (m.castle) s = m.castle === 'k' ? 'O-O' : 'O-O-O';
    else {
      const t = m.pc.toUpperCase();
      if (t === 'P') s = (m.cap ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
      else {
        const amb = (legal || legalMoves(pos)).filter(x => x.pc === m.pc && x.to === m.to && x.from !== m.from);
        let d = '';
        if (amb.length) {
          if (!amb.some(x => (x.from & 7) === (m.from & 7))) d = FILES[m.from & 7];
          else if (!amb.some(x => (x.from >> 3) === (m.from >> 3))) d = String((m.from >> 3) + 1);
          else d = sqName(m.from);
        }
        s = t + d + (m.cap ? 'x' : '') + sqName(m.to);
      }
    }
    const n = make(pos, m);
    if (inCheck(n)) s += legalMoves(n).length ? '+' : '#';
    return s;
  }

  // ---------- partija ----------
  function newGame(mode, opts) {
    opts = opts || {};
    const names = opts.names || [];
    // bijeli = "djelitelj" (u sobi se izmjenjuje svaku partiju)
    const white = opts.dealer != null && opts.dealer >= 0 ? opts.dealer % 2 : Math.floor(Math.random() * 2);
    const players = [0, 1].map(i => ({ name: names[i] || 'Igrač ' + (i + 1), bot: !!(opts.bots && opts.bots[i]), color: i === white ? 'w' : 'b' }));
    const pos = fromFen(opts.fen);
    const st = {
      kind: 'sah', mode: 2, players, pos, turn: pos.side === 'w' ? white : 1 - white, white,
      phase: 'play', moves: [], san: [], keys: {}, last: null, offer: -1, offerAt: [-99, -99],
      trickNo: 0, trick: [], log: [], result: null, dealer: white, clock: null, now: opts.now || Date.now,
    };
    if (opts.clock && CLOCKS[opts.clock]) {
      const base = opts.clock * 60000 * (opts.clockScale || 1);
      st.clock = { min: opts.clock, base, inc: CLOCKS[opts.clock] * 1000 * (opts.clockScale || 1), left: [base, base], at: st.now() };
    }
    st.legal = legalMoves(pos);
    st.keys[posKey(pos)] = 1;
    return st;
  }
  const colorIdx = (st, c) => st.players[0].color === c ? 0 : 1;

  /** koliko je vremena ostalo (ms) igraču p, sada */
  function timeLeft(st, p) {
    const c = st.clock;
    if (!c) return null;
    return Math.max(0, c.left[p] - (st.phase === 'play' && st.turn === p ? st.now() - c.at : 0));
  }

  function finish(st, winner, reason) {
    st.phase = 'over'; st.offer = -1;
    if (st.clock) { st.clock.left = [timeLeft(st, 0), timeLeft(st, 1)]; st.clock.at = st.now(); }
    const draw = winner < 0;
    st.result = {
      winners: draw ? [0, 1] : [winner], draw, reason, moves: st.san.length,
      place: draw ? [0, 1] : [winner, 1 - winner],
      scores: [0, 1].map(i => ({ team: i, players: [i], points: draw ? 0.5 : i === winner ? 1 : 0 })),
      hands: [],
    };
    st.log.push({ a: 'end', reason, winner });
    return true;
  }

  /** istek vremena: vraća true ako je partija time gotova */
  function flag(st) {
    if (st.phase !== 'play' || !st.clock || timeLeft(st, st.turn) > 0) return false;
    const p = st.turn, other = 1 - p;
    st.clock.left[p] = 0;
    return finish(st, canMate(st.pos.b, st.players[other].color) ? other : -1, 'vrijeme');
  }

  function legal(st, p) {
    if (st.phase !== 'play' || st.turn !== p) return null;
    return st.legal.map(uci);
  }

  /** potez igrača p; vraća true ako je valjan */
  function play(st, p, mv) {
    if (st.phase !== 'play' || !(p === 0 || p === 1)) return false;
    mv = String(mv);
    const other = 1 - p;
    if (mv === 'resign') { st.log.push({ p, a: 'resign' }); return finish(st, other, 'predaja'); }
    if (mv === 'draw') {
      if (st.offer === other) { st.log.push({ p, a: 'accept' }); return finish(st, -1, 'dogovor'); }
      // jedna ponuda po potezu (da se ne zatrpava protivnika)
      if (st.offer === p || st.san.length - st.offerAt[p] < 2) return false;
      st.offer = p; st.offerAt[p] = st.san.length; st.trickNo++;
      st.log.push({ p, a: 'offer' });
      return true;
    }
    if (mv === 'decline') {
      if (st.offer !== other) return false;
      st.offer = -1; st.trickNo++;
      st.log.push({ p, a: 'decline' });
      return true;
    }
    if (st.turn !== p) return false;
    if (flag(st)) return true; // vrijeme je isteklo prije poteza
    const m = st.legal.find(x => uci(x) === mv);
    if (!m) return false;
    const pos = st.pos;
    const s = san(pos, m, st.legal);
    st.pos = make(pos, m);
    st.san.push(s); st.moves.push(mv);
    st.last = { from: m.from, to: m.to, p, san: s, cap: m.cap || '', n: st.san.length };
    st.trickNo++;
    st.log.push({ p, a: 'move', m: mv, san: s });
    if (st.log.length > 40) st.log.shift();
    if (st.offer === other) st.offer = -1; // potez = odbijena ponuda
    if (st.clock) {
      const now = st.now();
      st.clock.left[p] = Math.max(0, st.clock.left[p] - (now - st.clock.at)) + st.clock.inc;
      st.clock.at = now;
    }
    st.turn = other;
    st.legal = legalMoves(st.pos);
    const k = posKey(st.pos);
    st.keys[k] = (st.keys[k] || 0) + 1;
    if (!st.legal.length) return finish(st, inCheck(st.pos) ? p : -1, inCheck(st.pos) ? 'mat' : 'pat');
    if (insufficient(st.pos.b)) return finish(st, -1, 'materijal');
    if (st.keys[k] >= 3) return finish(st, -1, 'ponavljanje');
    if (st.pos.half >= 100) return finish(st, -1, '50');
    return true;
  }
  function collect() { return false; }
  function nextHand() { return false; }

  // pojedene figure (za prikaz): što nedostaje u odnosu na početni komplet
  function captured(b) {
    const full = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, have = {};
    for (const x of b) if (x) have[x] = (have[x] || 0) + 1;
    const out = { w: [], b: [] }; // out.w = bijele figure koje su pojedene
    for (const t of 'QRBNP') {
      for (let k = (have[t] || 0); k < full[t]; k++) out.w.push(t);
      for (let k = (have[t.toLowerCase()] || 0); k < full[t]; k++) out.b.push(t.toLowerCase());
    }
    return out;
  }
  function material(b) { let s = 0; for (const x of b) if (x) s += (isW(x) ? 1 : -1) * VAL[x.toLowerCase()]; return s; }

  function viewFor(st, p) {
    const pos = st.pos;
    return {
      kind: 'sah', mode: 2, you: p,
      players: st.players.map((pl, i) => ({ name: pl.name, bot: pl.bot, color: pl.color, time: timeLeft(st, i) })),
      board: pos.b.slice(), side: pos.side, castle: pos.castle, ep: pos.ep, half: pos.half, full: pos.full, fen: toFen(pos),
      turn: st.turn, phase: st.phase, white: st.white,
      check: inCheck(pos) ? kingSq(pos.b, pos.side) : -1, // i kod mata
      last: st.last, san: st.san.slice(), offer: st.offer,
      canOffer: p >= 0 && st.phase === 'play' && st.offer < 0 && st.san.length - st.offerAt[p] >= 2,
      clock: st.clock ? { min: st.clock.min, inc: st.clock.inc } : null,
      captured: captured(pos.b), material: material(pos.b),
      trickNo: st.trickNo, trick: [], result: st.result, dealer: st.dealer,
      legal: legal(st, p),
    };
  }

  return { FILES, START, CLOCKS, VAL, sqName, sqOf, fromFen, toFen, attacked, inCheck, pseudo, make, legalAfter, legalMoves, uci, san, posKey, insufficient, canMate, captured, material, newGame, timeLeft, flag, legal, play, collect, nextHand, viewFor, isW, colorOf, kingSq };
});
