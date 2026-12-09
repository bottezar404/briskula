/* Križić-kružić – pravila (dijeli se između preglednika i servera)
 *
 * Ploča 3 × 3. Igrači naizmjence upisuju svoj znak (✕ ili ◯) u prazno polje. Pobjeđuje tko prvi
 * složi tri svoja znaka u redu, stupcu ili dijagonali. Kad se ploča popuni bez toga, neriješeno je.
 *
 * Ploča je niz od 9 polja: indeks = red * 3 + stupac (red 0 = gore). Vrijednost: -1 prazno, inače
 * broj igrača (0 ili 1). Križić (boja 0) uvijek igra prvi; znakovi se izmjenjuju svake partije.
 * Potezi su tekst: '0'–'8' (polje) ili 'resign' (predaja, npr. izlazak iz online partije).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XoEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SIZE = 3, CELLS = 9;
  const COLOR_NAMES = ['Križić', 'Kružić'];
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  // dobitna linija kroz polje s (ili null); ploča u kojoj je pobjeda moguća samo jednom potezom
  function winAt(board, s) {
    const p = board[s];
    if (p < 0) return null;
    const cells = new Set();
    for (const l of LINES) if (l.includes(s) && l.every(x => board[x] === p)) l.forEach(x => cells.add(x));
    return cells.size ? [...cells].sort((a, b) => a - b) : null;
  }
  const empty = board => { const out = []; for (let i = 0; i < CELLS; i++) if (board[i] < 0) out.push(i); return out; };

  function newGame(mode, opts) {
    opts = opts || {};
    const names = opts.names || [];
    // "djelitelj" igra prvi (križić); u sobi se izmjenjuje svake partije pa se mijenjaju i znakovi
    const first = opts.dealer != null && opts.dealer >= 0 ? opts.dealer % 2 : Math.floor(Math.random() * 2);
    const players = [0, 1].map(i => ({ name: names[i] || 'Igrač ' + (i + 1), bot: !!(opts.bots && opts.bots[i]), color: i === first ? 0 : 1 }));
    return {
      kind: 'xo', mode: 2, players, board: Array(CELLS).fill(-1),
      turn: first, first, phase: 'play', n: 0, last: null, line: null,
      trickNo: 0, trick: [], log: [], result: null, dealer: first,
    };
  }

  function legal(st, p) {
    if (st.phase !== 'play' || st.turn !== p) return null;
    return empty(st.board).map(String);
  }

  function finish(st, winner, reason) {
    st.phase = 'over';
    const marks = [0, 1].map(p => st.board.filter(x => x === p).length);
    st.result = {
      winners: winner >= 0 ? [winner] : [], draw: winner < 0, reason, line: st.line, moves: st.n,
      scores: [0, 1].map(i => ({ team: i, players: [i], points: marks[i] })), hands: [],
    };
    return true;
  }

  /** potez igrača p: polje '0'–'8' ili 'resign'. Vraća true ako je potez valjan. */
  function play(st, p, mv) {
    if (st.phase !== 'play' || (p !== 0 && p !== 1)) return false;
    if (mv === 'resign') return finish(st, 1 - p, 'predaja');
    if (st.turn !== p || !/^[0-8]$/.test(String(mv))) return false;
    const s = +mv;
    if (st.board[s] >= 0) return false;
    st.board[s] = p;
    st.n++; st.trickNo++;
    st.last = { p, s, n: st.n };
    st.log.push({ p, c: s });
    const line = winAt(st.board, s);
    if (line) { st.line = line; return finish(st, p, 'tri'); }
    if (st.n >= CELLS) return finish(st, -1, 'puno');
    st.turn = 1 - p;
    return true;
  }
  function collect() { return false; }
  function nextHand() { return false; }

  function viewFor(st, p) {
    return {
      kind: 'xo', mode: 2, you: p,
      players: st.players.map(pl => ({ name: pl.name, bot: pl.bot, color: pl.color })),
      board: st.board.slice(), turn: st.turn, first: st.first, phase: st.phase, n: st.n,
      last: st.last, line: st.line, trickNo: st.trickNo, trick: [], result: st.result, dealer: st.dealer,
      legal: legal(st, p),
    };
  }

  return { SIZE, CELLS, COLOR_NAMES, LINES, winAt, empty, newGame, legal, play, collect, nextHand, viewFor };
});
