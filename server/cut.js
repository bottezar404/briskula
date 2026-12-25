/* cut(s, n): prvih n znakova kao potpuno novi tekst.
 * Sigurnost: slice() i trim() u V8-u mogu držati cijeli izvorni tekst u memoriji, pa bi npr. ime od 20 znakova
 * iz poruke od 250 kB trajno zauzelo 250 kB. Koristi ga za svaki tekst iz preglednika koji server pamti. */
'use strict';
module.exports = (s, n) => Buffer.from(s.slice(0, n), 'utf16le').toString('utf16le');
