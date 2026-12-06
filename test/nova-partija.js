// Nova partija nakon što netko izađe iz sobe (prijedlog #28).
// Kad igrač izađe nakon partije, njegovo mjesto u sobi postane prazno (null).
// Ekran rezultata se tada rušio (s.name na null), pa gumb "Nova partija" nije radio.
// Pokreni: node test/nova-partija.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '../public/app.js'), 'utf8');

// nijedan ekran rezultata ne čita ime izravno iz mjesta (koje može biti prazno)
assert.ok(!/r\.seats\.map\(\(s, i\) => esc\(s\.name\)/.test(src), 'ime iz praznog mjesta ruši ekran rezultata');
assert.ok(!/esc\(r\.seats\[x\.p\]\.name\)/.test(src), 'turnir: ime iz praznog mjesta');

// seatNm: izvuci funkciju i provjeri da radi i za prazno mjesto
const m = src.match(/function seatNm\(r, i\) \{[\s\S]*?\n  \}/);
assert.ok(m, 'seatNm postoji');
const seatNm = new Function(m[0] + '; return seatNm;')();
const r = { seats: [{ name: 'Ana' }, null], game: { players: [{ name: 'Ana' }, { name: 'Ivo' }] } };
assert.strictEqual(seatNm(r, 0), 'Ana');
assert.strictEqual(seatNm(r, 1), 'Ivo', 'prazno mjesto: ime iz partije');
assert.strictEqual(seatNm({ seats: [null], game: null }, 0), '–');

// "Nova partija" online popuni prazna mjesta botovima (inače server javi "Sva mjesta moraju biti popunjena")
assert.ok(/rematch\(\) \{ this\.send\(\{ type: 'start', fillBots: true \}\); \}/.test(src), 'rematch šalje fillBots');
console.log('nova partija ok');
