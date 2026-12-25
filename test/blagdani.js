// Blagdanski ukrasi: gase se točno 20.1.2027. u ponoć po Zagrebu, a čestitka se mijenja s Novom godinom.
const assert = require('assert');
const { season, greeting } = require('../public/blagdani.js');
const t = s => Date.parse(s + '+01:00');
assert.ok(season(t('2026-12-25T12:00:00')));
assert.ok(season(t('2027-01-19T23:59:59')));
assert.ok(!season(t('2027-01-20T00:00:00')));
assert.ok(!season(t('2027-12-25T12:00:00')), 'ne vraća se sam sljedeće godine');
assert.match(greeting(t('2026-12-31T23:59:59')), /Božić/);
assert.match(greeting(t('2027-01-01T00:00:00')), /^🎆 Sretna nova 2027/);
assert.strictEqual(greeting(t('2027-01-07T00:00:00')), '');
console.log('blagdani ok');
