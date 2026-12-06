// Briškula: dijeljenje je pošteno – asovi i trice (i briškule) jednako često dolaze svakom mjestu,
// bez obzira tko dijeli (provjera nakon prijedloga "uvijek dobije asa i tricu").
const assert = require('assert');
const E = require('../public/engine.js');
const N = 30000;
for (const mode of [2, 3, 4]) {
  const big = Array(mode).fill(0), trumps = Array(mode).fill(0);
  let dealer = 0;
  for (let i = 0; i < N; i++) {
    dealer = (dealer + 1) % mode;
    const g = E.newGame(mode, { dealer });
    g.players.forEach((p, k) => p.hand.forEach(c => {
      if (E.rankOf(c) === 1 || E.rankOf(c) === 3) { big[k]++; if (E.suitOf(c) === g.trumpSuit) trumps[k]++; }
    }));
  }
  const deck = mode === 3 ? 39 : 40, want = 3 * 8 / deck; // 8 asova i trica u špilu, 3 karte u ruci
  big.forEach((x, k) => assert(Math.abs(x / N - want) < 0.025, `mjesto ${k}: ${(x / N).toFixed(3)} asova/trica, očekivano ${want.toFixed(3)}`));
  const tr = trumps.map(x => x / N), avg = tr.reduce((a, b) => a + b) / mode;
  tr.forEach((x, k) => assert(Math.abs(x - avg) < 0.02, `mjesto ${k}: briškule as/trica ${x.toFixed(3)}`));
  console.log(`dijeljenje u ${mode}: as/trica po mjestu ${big.map(x => (x / N).toFixed(3)).join(' ')} (očekivano ${want.toFixed(3)})`);
}

// Cijela partija u dvoje (prijedlog #26 "karinja me sa svim briškulama"): svaki igrač u prosjeku dobije
// jednako briškula (5 od 10) i jednako asova/trica briškule, bez obzira tko dijeli i tko igra prvi.
{
  const B = require('../public/bot.js');
  const G = 3000, tr = [0, 0], big = [0, 0];
  for (let i = 0; i < G; i++) {
    const st = E.newGame(2, { dealer: i % 2 });
    const got = [new Set(st.players[0].hand), new Set(st.players[1].hand)];
    while (st.phase !== 'over') {
      if (st.phase === 'collect') { E.collect(st); st.players.forEach((p, k) => p.hand.forEach(c => got[k].add(c))); continue; }
      E.play(st, st.turn, B.choose(E.viewFor(st, st.turn), 'easy'));
    }
    got.forEach((s, k) => s.forEach(c => { if (E.suitOf(c) === st.trumpSuit) { tr[k]++; if ([1, 3].includes(E.rankOf(c))) big[k]++; } }));
  }
  tr.forEach((x, k) => assert(Math.abs(x / G - 5) < 0.15, `mjesto ${k}: ${(x / G).toFixed(2)} briškula po partiji, očekivano 5`));
  big.forEach((x, k) => assert(Math.abs(x / G - 1) < 0.08, `mjesto ${k}: ${(x / G).toFixed(2)} asa/trice briškule po partiji, očekivano 1`));
  console.log(`cijela partija u dvoje: briškula po igraču ${tr.map(x => (x / G).toFixed(2)).join(' ')}, as/trica briškule ${big.map(x => (x / G).toFixed(2)).join(' ')}`);
}
