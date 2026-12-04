/* Četiri u nizu – botovi (dijeli se između preglednika i servera)
 * choose(view, level) vraća stupac kao tekst ('0'–'6').
 *  easy   – plitko razmišlja (2 poteza) i često odigra nasumično, ali uzme pobjedu kad je vidi
 *  normal – alfa-beta pretraga 5 poteza unaprijed, uvijek blokira protivnikovu pobjedu
 *  hard   – postupno sve dublja pretraga (do 12 poteza) dok ima vremena
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./niz.js'));
  else root.NizBot = factory(root.NizEngine);
})(typeof self !== 'undefined' ? self : this, function (Z) {
  'use strict';
  const { COLS, ROWS, CELLS, LINES, idx, dropRow, winAt } = Z;
  const ORDER = [3, 2, 4, 1, 5, 0, 6]; // sredina prva: bolji potezi ranije = brža pretraga
  const WIN = 1e6;

  // procjena pozicije za igrača me: otvoreni nizovi s 2 i 3 žetona, žetoni u srednjem stupcu
  function evaluate(b, me) {
    let s = 0;
    for (const l of LINES) {
      let m = 0, o = 0;
      for (const x of l) { const v = b[x]; if (v === me) m++; else if (v >= 0) o++; }
      if (m && o) continue;
      if (m === 3) s += 6; else if (m === 2) s += 2;
      else if (o === 3) s -= 7; else if (o === 2) s -= 2;
    }
    for (let r = 0; r < ROWS; r++) { const v = b[idx(r, 3)]; if (v === me) s += 3; else if (v >= 0) s -= 3; }
    return s;
  }

  function search(b, me, depth, deadline) {
    let nodes = 0, stop = false;
    const tick = () => { if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true; return stop; };
    // negamax: vrijednost pozicije za igrača p koji je na potezu
    function nega(p, d, ply, alpha, beta, filled) {
      if (filled >= CELLS) return 0;
      if (d === 0 || tick()) { const e = evaluate(b, p); return e; }
      let best = -Infinity;
      for (const c of ORDER) {
        const r = dropRow(b, c);
        if (r < 0) continue;
        const s = idx(r, c);
        b[s] = p;
        const v = winAt(b, s) ? WIN - ply : -nega(1 - p, d - 1, ply + 1, -beta, -alpha, filled + 1);
        b[s] = -1;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }
    const filled = b.filter(x => x >= 0).length;
    const res = [];
    for (const c of ORDER) {
      const r = dropRow(b, c);
      if (r < 0) continue;
      const s = idx(r, c);
      b[s] = me;
      const v = winAt(b, s) ? WIN : -nega(1 - me, depth - 1, 1, -Infinity, Infinity, filled + 1);
      b[s] = -1;
      res.push({ c, v });
      if (stop) break;
    }
    return { res, stop };
  }

  const LEVELS = {
    easy: { depth: 2, random: 0.4 },
    normal: { depth: 5, random: 0 },
    hard: { depth: 12, random: 0, deep: true },
  };
  const isNode = typeof window === 'undefined';

  function choose(v, level) {
    const L = LEVELS[level] || LEVELS.normal;
    const legal = v.legal || [];
    if (legal.length <= 1) return legal[0] || '3';
    const me = v.you >= 0 ? v.you : v.turn;
    const b = v.board.slice();
    const pick = res => {
      const top = Math.max(...res.map(x => x.v));
      // među jednako dobrim potezima nasumičan (bliži sredini češće), da partije ne budu iste
      const best = res.filter(x => x.v === top);
      return String(best[Math.floor(Math.random() * best.length)].c);
    };
    if (!L.deep) {
      const { res } = search(b, me, L.depth, Date.now() + 2000);
      // lagani bot: pobjedu u jednom potezu uvijek vidi, a inače ponekad igra nasumično
      if (L.random && !res.some(x => x.v >= WIN) && Math.random() < L.random) return legal[Math.floor(Math.random() * legal.length)];
      return pick(res);
    }
    // teški: sve dublje dok ima vremena; nedovršena dubina se ne koristi
    const deadline = Date.now() + (isNode ? 350 : 700);
    let best = search(b, me, 4, Date.now() + 5000).res;
    for (let d = 6; d <= L.depth; d += 2) {
      const { res, stop } = search(b, me, d, deadline);
      if (stop) break;
      best = res;
      if (res.some(x => Math.abs(x.v) > WIN - 100)) break; // pronađena pobjeda ili sigurni poraz
    }
    return pick(best);
  }

  return { choose, evaluate };
});
