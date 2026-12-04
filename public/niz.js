/* Četiri u nizu – pravila (dijeli se između preglednika i servera)
 *
 * Uspravna ploča: 7 stupaca × 6 redova. Igrači naizmjence ubacuju žeton u stupac, a žeton
 * padne na najniže slobodno mjesto. Pobjeđuje tko prvi složi 4 svoja žetona u nizu:
 * vodoravno, okomito ili dijagonalno. Kad se ploča napuni bez niza, partija je neriješena.
 *
 * Ploča je niz od 42 polja: indeks = red * 7 + stupac, red 0 = dno. Vrijednost: -1 prazno, inače
 * broj igrača (0 ili 1). Boja 0 (crveni) uvijek igra prvi; boje se izmjenjuju svake partije.
 * Potezi su tekst: '0'–'6' (stupac) ili 'resign' (predaja, npr. izlazak iz online partije).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NizEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 7, ROWS = 6, CELLS = COLS * ROWS, N = 4;
  const COLOR_NAMES = ['Crveni', 'Plavi'];
  const idx = (row, col) => row * COLS + col;

  // svi mogući nizovi od 4 polja (69 komada) – za provjeru pobjede i za procjenu kod bota
  const LINES = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const er = r + dr * (N - 1), ec = c + dc * (N - 1);
      if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
      LINES.push(Array.from({ length: N }, (_, k) => idx(r + dr * k, c + dc * k)));
    }
  }
  // za svako polje: nizovi koji ga sadrže (brža provjera nakon poteza)
  const LINES_AT = Array.from({ length: CELLS }, () => []);
  LINES.forEach(l => l.forEach(s => LINES_AT[s].push(l)));

  // najniže slobodno polje u stupcu ili -1 ako je stupac pun
  function dropRow(board, col) {
    for (let r = 0; r < ROWS; r++) if (board[idx(r, col)] < 0) return r;
    return -1;
  }
  const openCols = board => { const out = []; for (let c = 0; c < COLS; c++) if (board[idx(ROWS - 1, c)] < 0) out.push(c); return out; };

  // dobitni niz kroz polje s (sva polja istog igrača u nizu, može biti i 5–7 zaredom) ili null
  function winAt(board, s) {
    const p = board[s];
    if (p < 0) return null;
    const cells = new Set();
    for (const l of LINES_AT[s]) if (l.every(x => board[x] === p)) l.forEach(x => cells.add(x));
    return cells.size ? [...cells].sort((a, b) => a - b) : null;
  }

  function newGame(mode, opts) {
    opts = opts || {};
    const names = opts.names || [];
    // "djelitelj" igra prvi (crveni); u sobi se izmjenjuje svake partije pa se mijenjaju i boje
    const first = opts.dealer != null && opts.dealer >= 0 ? opts.dealer % 2 : Math.floor(Math.random() * 2);
    const players = [0, 1].map(i => ({ name: names[i] || 'Igrač ' + (i + 1), bot: !!(opts.bots && opts.bots[i]), color: i === first ? 0 : 1 }));
    return {
      kind: 'niz', mode: 2, players, board: Array(CELLS).fill(-1),
      turn: first, first, phase: 'play', n: 0, last: null, line: null,
      trickNo: 0, trick: [], log: [], result: null, dealer: first,
    };
  }

  function legal(st, p) {
    if (st.phase !== 'play' || st.turn !== p) return null;
    return openCols(st.board).map(String);
  }

  function finish(st, winner, reason) {
    st.phase = 'over';
    const discs = [0, 1].map(p => st.board.filter(x => x === p).length);
    st.result = {
      winners: winner >= 0 ? [winner] : [], draw: winner < 0, reason, line: st.line, moves: st.n,
      scores: [0, 1].map(i => ({ team: i, players: [i], points: discs[i] })), hands: [],
    };
    return true;
  }

  /** potez igrača p: stupac '0'–'6' ili 'resign'. Vraća true ako je potez valjan. */
  function play(st, p, mv) {
    if (st.phase !== 'play' || (p !== 0 && p !== 1)) return false;
    if (mv === 'resign') return finish(st, 1 - p, 'predaja');
    if (st.turn !== p || !/^[0-6]$/.test(String(mv))) return false;
    const col = +mv, row = dropRow(st.board, col);
    if (row < 0) return false;
    const s = idx(row, col);
    st.board[s] = p;
    st.n++; st.trickNo++;
    st.last = { p, col, row, s, n: st.n };
    st.log.push({ p, c: col });
    if (st.log.length > 50) st.log.shift();
    const line = winAt(st.board, s);
    if (line) { st.line = line; return finish(st, p, 'niz'); }
    if (st.n >= CELLS) return finish(st, -1, 'puno');
    st.turn = 1 - p;
    return true;
  }
  function collect() { return false; }
  function nextHand() { return false; }

  function viewFor(st, p) {
    return {
      kind: 'niz', mode: 2, you: p,
      players: st.players.map(pl => ({ name: pl.name, bot: pl.bot, color: pl.color })),
      board: st.board.slice(), turn: st.turn, first: st.first, phase: st.phase, n: st.n,
      last: st.last, line: st.line, trickNo: st.trickNo, trick: [], result: st.result, dealer: st.dealer,
      legal: legal(st, p),
    };
  }

  return { COLS, ROWS, CELLS, N, COLOR_NAMES, LINES, LINES_AT, idx, dropRow, openCols, winAt, newGame, legal, play, collect, nextHand, viewFor };
});
