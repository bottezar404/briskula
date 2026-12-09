/* Kamen, škare, papir – bot.
 * Bot ne vidi protivnikov trenutni odabir (samo prošle krugove) pa ne može varati.
 *  easy:   potpuno nasumično
 *  normal: većinom nasumično, ponekad kontrira protivnikov najčešći odabir iz zadnjih krugova
 *  hard:   ima nekoliko teorija o protivniku (ponavlja, ide u krug, kontrira moj zadnji, nakon pobjede
 *          ostaje…), prati koja bi do sada najčešće pogodila i kontrira njoj; uz malo slučajnosti
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ksp.js'));
  else root.KspBot = factory(root.KspEngine);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  const rnd = () => K.MOVES[Math.floor(Math.random() * 3)];
  // odabir s najviše glasova (izjednačeno: nasumično među najboljima)
  function top(votes) {
    const best = Math.max(...K.MOVES.map(m => votes[m] || 0));
    if (best <= 0) return null;
    const c = K.MOVES.filter(m => (votes[m] || 0) === best);
    return c[Math.floor(Math.random() * c.length)];
  }

  // jednostavne "teorije" o tome što će protivnik odigrati, iz krugova do sada (h = njegovi, m = moji odabiri)
  const NEXT = { k: 's', s: 'p', p: 'k' }; // redoslijed k → s → p
  const PREV = { k: 'p', s: 'k', p: 's' };
  const THEORIES = [
    (h) => h[h.length - 1], // ponavlja zadnji odabir
    (h, m) => K.counter(m[m.length - 1]), // igra ono što bi pobijedilo moj zadnji
    (h, m) => K.BEATS[m[m.length - 1]], // igra ono što gubi od mog zadnjeg (kopira gubitnika)
    (h) => NEXT[h[h.length - 1]], // ide u krug k → s → p
    (h) => PREV[h[h.length - 1]], // ide u krug unatrag
    (h, m, rs, me) => { // nakon pobjede ostaje, nakon poraza prelazi na ono što bi pobijedilo moj
      const r = rs[rs.length - 1];
      return r.w === 1 - me ? h[h.length - 1] : K.counter(m[m.length - 1]);
    },
    (h) => { // nakon svog prošlog odabira obično igra… (Markov)
      const v = { k: 0, s: 0, p: 0 }, last = h[h.length - 1];
      for (let i = 1; i < h.length; i++) if (h[i - 1] === last) v[h[i]]++;
      return top(v);
    },
    (h) => { const v = { k: 0, s: 0, p: 0 }; for (const x of h) v[x]++; return top(v); }, // najčešći
  ];

  // predviđanje protivnikovog sljedećeg odabira: teorija koja bi do sada najčešće pogodila
  function predict(rounds, me) {
    const op = 1 - me;
    const his = rounds.map(r => r.a[op]), mine = rounds.map(r => r.a[me]);
    if (his.length < 2) return null;
    const score = THEORIES.map(() => 0);
    for (let i = 1; i < his.length; i++) {
      const wgt = 1 + i / his.length; // noviji krugovi vrijede više
      THEORIES.forEach((t, k) => {
        const g = t(his.slice(0, i), mine.slice(0, i), rounds.slice(0, i), me);
        if (g === his[i]) score[k] += wgt; else if (g) score[k] -= wgt * 0.5;
      });
    }
    const best = Math.max(...score);
    if (best <= 0) return null;
    const cand = THEORIES.map((t, k) => score[k] === best ? t(his, mine, rounds, me) : null).filter(Boolean);
    const v = { k: 0, s: 0, p: 0 };
    cand.forEach(x => v[x]++);
    return top(v);
  }

  function choose(view, level) {
    const L = view.legal || [];
    if (!L.length) return 'resign';
    const me = view.you, rounds = view.rounds || [];
    if (level === 'easy') return rnd();
    if (level === 'normal') {
      if (Math.random() < 0.65 || rounds.length < 2) return rnd();
      const f = { k: 0, s: 0, p: 0 };
      for (const r of rounds.slice(-5)) f[r.a[1 - me]]++;
      const m = top(f);
      return m ? K.counter(m) : rnd();
    }
    // hard
    const guess = predict(rounds, me);
    if (!guess || Math.random() < 0.2) return rnd();
    return K.counter(guess);
  }

  return { choose, predict };
});
