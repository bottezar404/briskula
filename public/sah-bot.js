/* Šah – bot (dijeli se između preglednika i servera)
 * choose(view, level) vraća potez ('e2e4', 'e7e8q'), ili 'draw' / 'decline' kao odgovor na ponudu remija.
 *  easy   – često odigra nasumičan potez, inače gleda samo jedan potez unaprijed (s puno "šuma")
 *  normal – pretraga 2 poteza + mirne zamjene na kraju, malo šuma
 *  hard   – iterativna pretraga (do 5 poteza) u zadanom vremenu
 * Ocjena: materijal + tablice položaja figura (Michniewski, "Simplified evaluation function").
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sah.js'));
  else root.SahBot = factory(root.SahEngine);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  // tablice su napisane od 8. reda (gore) prema 1. (dolje), za bijelog
  const T = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    ke: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };
  const MATE = 100000;

  /** ocjena pozicije s gledišta strane na potezu */
  function evaluate(pos) {
    const b = pos.b;
    let s = 0, heavy = 0;
    for (let i = 0; i < 64; i++) { const x = b[i]; if (x && x !== 'K' && x !== 'k' && x !== 'P' && x !== 'p') heavy += VAL[x.toLowerCase()]; }
    const endgame = heavy <= 1300;
    for (let i = 0; i < 64; i++) {
      const x = b[i];
      if (!x) continue;
      const w = x === x.toUpperCase(), t = x.toLowerCase();
      const idx = w ? (7 - (i >> 3)) * 8 + (i & 7) : i;
      const v = VAL[t] + (t === 'k' && endgame ? T.ke : T[t])[idx];
      s += w ? v : -v;
    }
    return pos.side === 'w' ? s : -s;
  }

  // poredak poteza: promocije i uzimanja (vrijedna figura jeftinom) prvo
  const score = m => (m.promo ? 800 + VAL[m.promo] : 0) + (m.cap ? 10 * VAL[m.cap.toLowerCase()] - VAL[m.pc.toLowerCase()] + 1000 : 0);
  function order(ms, first) {
    for (const m of ms) m.o = score(m) + (first && m.from === first.from && m.to === first.to && m.promo === first.promo ? 1e6 : 0);
    return ms.sort((a, b) => b.o - a.o);
  }

  function search(pos, opts) {
    let nodes = 0, stop = false;
    const deadline = opts.deadline || Infinity;
    const tick = () => { if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true; return stop; };
    function quiesce(p, alpha, beta, qd) {
      if (tick()) return 0;
      const stand = evaluate(p);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (qd > 6) return stand;
      for (const m of order(S.pseudo(p, true))) {
        const n = S.legalAfter(p, m);
        if (!n) continue;
        const v = -quiesce(n, -beta, -alpha, qd + 1);
        if (stop) return 0;
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }
    function nega(p, depth, alpha, beta, ply, keys) {
      if (tick()) return 0;
      if (ply && p.half >= 100) return 0; // remi (50 poteza)
      const check = S.inCheck(p);
      if (check && depth < 1) depth = 1; // šah: pogledaj još jedan potez
      if (depth <= 0) return quiesce(p, alpha, beta, 0);
      let best = -Infinity, any = false;
      for (const m of order(S.pseudo(p))) {
        const n = S.legalAfter(p, m);
        if (!n) continue;
        any = true;
        // ponavljanje pozicije (iz partije ili iz ove varijante) = remi
        const k = depth > 1 ? S.posKey(n) : null;
        const rep = k && keys.has(k);
        if (k && !rep) keys.add(k);
        const v = rep ? 0 : -nega(n, depth - 1, -beta, -alpha, ply + 1, keys);
        if (k && !rep) keys.delete(k);
        if (stop) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      if (!any) return check ? -MATE + ply : 0;
      return best;
    }
    // korijen: ocjena svakog poteza (s iterativnim produbljivanjem)
    const root = S.legalMoves(pos);
    const keys = new Set(opts.history || []);
    let results = root.map(m => ({ m, v: 0 })), bestPrev = null;
    for (let d = 1; d <= opts.depth; d++) {
      const cur = [];
      let alpha = -Infinity;
      for (const r of order(root.slice(), bestPrev)) {
        const n = S.make(pos, r);
        const k = S.posKey(n);
        const rep = keys.has(k);
        keys.add(k);
        // širi prozor za šum (da se slični potezi stvarno usporede)
        const v = rep ? 0 : -nega(n, d - 1, -Infinity, -(alpha - 2 * (opts.noise || 0) - 1), 1, keys);
        if (!rep) keys.delete(k);
        if (stop) break;
        cur.push({ m: r, v });
        if (v > alpha) alpha = v;
      }
      if (stop && d > 1) break; // nedovršena dubina: ostaju rezultati prethodne
      if (cur.length === root.length || !stop) results = cur;
      results.sort((a, b) => b.v - a.v);
      bestPrev = results[0] && results[0].m;
      if (stop || Math.abs(results[0].v) > MATE - 100) break;
    }
    return { results, nodes };
  }

  const isNode = typeof window === 'undefined';
  const LEVELS = {
    easy: { depth: 1, noise: 140, random: 0.3, ms: 200 },
    normal: { depth: 2, noise: 30, random: 0, ms: isNode ? 250 : 500 },
    hard: { depth: 5, noise: 6, random: 0, ms: isNode ? 450 : 1000 },
  };

  function choose(v, level) {
    const L = LEVELS[level] || LEVELS.normal;
    const pos = S.fromFen(v.fen);
    // ponuda remija od protivnika: prihvati ako gubi ili je pozicija mrtva
    if (v.offer >= 0 && v.offer !== v.you) {
      const rs = search(pos, { depth: 2, deadline: Date.now() + 150 }).results;
      const ev = rs.length ? (pos.side === v.players[v.you].color ? 1 : -1) * rs[0].v : 0;
      return ev < -250 || (Math.abs(ev) < 60 && v.san.length > 60) ? 'draw' : 'decline';
    }
    const legal = v.legal || [];
    if (!legal.length) return null;
    if (legal.length === 1) return legal[0];
    if (L.random && Math.random() < L.random) {
      // i lak bot rado uzme figuru koja visi
      return legal[Math.floor(Math.random() * legal.length)];
    }
    const { results } = search(pos, { depth: L.depth, deadline: Date.now() + L.ms, noise: L.noise });
    const best = results[0].v;
    // šum: nasumično između poteza koji su gotovo jednako dobri
    const ok = results.filter(r => r.v >= best - L.noise * Math.random() * 2);
    const pick = ok[Math.floor(Math.random() * ok.length)] || results[0];
    return S.uci(pick.m);
  }

  return { choose, evaluate, search, LEVELS };
});
