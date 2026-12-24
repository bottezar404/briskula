/* Kviz „Znalac” – ono što o kvizu smije znati i preglednik: naziv, trajanja, kategorije.
 *
 * Pitanja, odgovori, slike i pravila su samo na serveru (server/kviz*.js), da se točan odgovor
 * ne može pročitati u pregledniku. Ovdje nikad ne stavljaj pitanja ni odgovore.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KvizInfo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CATS = [
    { id: 'geo', name: 'Geografija', icon: '🌍' },
    { id: 'pov', name: 'Povijest', icon: '🏛️' },
    { id: 'spo', name: 'Sport', icon: '⚽' },
    { id: 'glz', name: 'Glazba', icon: '🎵' },
    { id: 'fil', name: 'Film i TV', icon: '🎬' },
    { id: 'zna', name: 'Znanost i priroda', icon: '🔬' },
    { id: 'hrv', name: 'Hrvatska', icon: '🇭🇷' },
    { id: 'opc', name: 'Opće znanje', icon: '💡' },
    { id: 'sti', name: 'Stihovi – domaće', icon: '🎤' },
    { id: 'stx', name: 'Stihovi – strane', icon: '🎸' },
  ];
  return {
    NAME: 'Znalac',
    QTIME: 15000, WTIME: 22000,   // vrijeme za pitanje: ponuđeni odgovori / na pisanje
    ROUNDS: 3, PER_ROUND: 5,      // partija
    KRUG: 15,                     // pitanja u krugu stalne sobe
    MAX_ANS: 40,                  // najdulji upisani odgovor
    CATS,
    catOf: id => CATS.find(c => c.id === id) || { id, name: id, icon: '❓' },
  };
});
