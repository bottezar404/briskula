/* Kamen, škare, papir – pravila (dijeli se između preglednika i servera)
 *
 * Igraju dvoje. U svakom krugu oba igrača istodobno (tajno) odaberu kamen, škare ili papir.
 * Kamen tupi škare, škare režu papir, papir zamata kamen. Isti odabir = krug je neriješen.
 * Partiju dobiva tko prvi skupi WIN (3) dobivena kruga.
 *
 * Potezi su tekst: 'k' (kamen), 's' (škare), 'p' (papir) ili 'resign' (predaja).
 * Faze: 'play' (biraju), 'collect' (oba su odabrala: odabiri se otkriju, pauza do sljedećeg kruga), 'over'.
 * Dok se bira, protivnikov odabir se ne vidi (viewFor pokazuje samo je li već odabrao).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KspEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIN = 3;
  const MOVES = ['k', 's', 'p'];
  const NAMES = { k: 'Kamen', s: 'Škare', p: 'Papir' };
  const ICONS = { k: '✊', s: '✌️', p: '✋' };
  const BEATS = { k: 's', s: 'p', p: 'k' }; // što koji odabir pobjeđuje
  // pobjednik kruga: 0, 1 ili -1 (neriješeno)
  const winner = (a, b) => a === b ? -1 : BEATS[a] === b ? 0 : 1;
  // odabir koji pobjeđuje zadani
  const counter = m => MOVES.find(x => BEATS[x] === m);

  function newGame(mode, opts) {
    opts = opts || {};
    const names = opts.names || [];
    const players = [0, 1].map(i => ({ name: names[i] || 'Igrač ' + (i + 1), bot: !!(opts.bots && opts.bots[i]) }));
    const dealer = opts.dealer != null && opts.dealer >= 0 ? opts.dealer % 2 : 0;
    return {
      kind: 'ksp', mode: 2, players, win: WIN, picks: [null, null], score: [0, 0], rounds: [],
      phase: 'play', turn: -1, n: 0, last: null, trickNo: 0, trick: [], log: [], result: null, dealer, first: dealer,
    };
  }

  function legal(st, p) {
    if (st.phase !== 'play' || (p !== 0 && p !== 1) || st.picks[p]) return null;
    return MOVES.slice();
  }

  function finish(st, w, reason) {
    st.phase = 'over';
    st.result = {
      winners: [w], draw: false, reason, rounds: st.rounds.length,
      scores: [0, 1].map(i => ({ team: i, players: [i], points: st.score[i] })), hands: [],
    };
    return true;
  }

  /** odabir igrača p: 'k' / 's' / 'p' ili 'resign'. Vraća true ako je potez valjan. */
  function play(st, p, mv) {
    if (p !== 0 && p !== 1) return false;
    if (mv === 'resign') return st.phase === 'play' || st.phase === 'collect' ? finish(st, 1 - p, 'predaja') : false;
    if (st.phase !== 'play' || st.picks[p] || !MOVES.includes(mv)) return false;
    st.picks[p] = mv;
    st.n++;
    if (!st.picks[1 - p]) return true;
    // oba su odabrala: otkrij
    const a = st.picks.slice(), w = winner(a[0], a[1]);
    if (w >= 0) st.score[w]++;
    st.trickNo++;
    st.last = { a, w, n: st.trickNo };
    st.rounds.push({ a, w });
    st.log.push({ a, w });
    if (st.log.length > 50) st.log.shift();
    if (w >= 0 && st.score[w] >= st.win) return finish(st, w, 'bodovi');
    st.phase = 'collect';
    return true;
  }
  // nakon otkrivanja: novi krug
  function collect(st) {
    if (st.phase !== 'collect') return false;
    st.picks = [null, null];
    st.phase = 'play';
    return true;
  }
  function nextHand() { return false; }

  function viewFor(st, p) {
    const open = st.phase !== 'play';
    return {
      kind: 'ksp', mode: 2, you: p, win: st.win,
      players: st.players.map(pl => ({ name: pl.name, bot: pl.bot })),
      // tijekom biranja vidi se samo vlastiti odabir; ostali samo "odabrao/la je"
      mine: p === 0 || p === 1 ? st.picks[p] : null,
      picked: st.picks.map(x => !!x),
      picks: open ? st.picks.slice() : [null, null],
      score: st.score.slice(), rounds: st.rounds.map(r => ({ a: r.a.slice(), w: r.w })),
      phase: st.phase, turn: -1, n: st.n, last: st.last, trickNo: st.trickNo, trick: [], result: st.result, dealer: st.dealer, first: st.first,
      legal: legal(st, p),
    };
  }

  return { WIN, MOVES, NAMES, ICONS, BEATS, winner, counter, newGame, legal, play, collect, nextHand, viewFor };
});
