/* Križić-kružić – botovi (dijeli se između preglednika i servera)
 * choose(view, level) vraća polje kao tekst ('0'–'8').
 *  easy   – uzme pobjedu kad je vidi, ponekad blokira, inače igra nasumično
 *  normal – igra savršeno, ali svaki treći potez (kad ništa ne gori) odigra nasumično
 *  hard   – savršena igra (minimax): nikad ne gubi
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./xo.js'));
  else root.XoBot = factory(root.XoEngine);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';
  const { CELLS, winAt, empty } = X;

  // minimax: vrijednost pozicije za igrača p koji je na potezu (brža pobjeda / sporiji poraz je bolji)
  const memo = new Map();
  function value(b, p, ply) {
    const key = b.join(',') + p;
    if (memo.has(key)) { const v = memo.get(key); return v > 0 ? v - ply : v < 0 ? v + ply : 0; }
    let best = -Infinity;
    const free = empty(b);
    if (!free.length) return 0;
    for (const s of free) {
      b[s] = p;
      const v = winAt(b, s) ? 100 - ply : free.length === 1 ? 0 : -value(b, 1 - p, ply + 1);
      b[s] = -1;
      if (v > best) best = v;
    }
    memo.set(key, best > 0 ? best + ply : best < 0 ? best - ply : 0);
    return best;
  }
  function scored(b, me) {
    return empty(b).map(s => {
      b[s] = me;
      const v = winAt(b, s) ? 100 : empty(b).length === 0 ? 0 : -value(b, 1 - me, 1);
      b[s] = -1;
      return { s, v };
    });
  }
  // polje na kojem igrač p odmah pobjeđuje (ili -1)
  function winning(b, p) {
    for (const s of empty(b)) { b[s] = p; const w = winAt(b, s); b[s] = -1; if (w) return s; }
    return -1;
  }
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function choose(v, level) {
    const legal = v.legal || [];
    if (legal.length <= 1) return legal[0] || '4';
    const me = v.you >= 0 ? v.you : v.turn;
    const b = v.board.slice();
    const win = winning(b, me);
    if (win >= 0) return String(win);
    const block = winning(b, 1 - me);
    if (level === 'easy') {
      if (block >= 0 && Math.random() < 0.6) return String(block);
      return rnd(legal);
    }
    if (level !== 'hard' && block < 0 && Math.random() < 0.33) return rnd(legal);
    const res = scored(b, me);
    const top = Math.max(...res.map(x => x.v));
    return String(rnd(res.filter(x => x.v === top)).s);
  }

  return { choose };
});
