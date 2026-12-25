// Veza prema bazi: certifikat se uvijek provjerava, i link to ne može isključiti. (bez spajanja na bazu)
const assert = require('assert');
const { X509Certificate } = require('crypto');
const { Client } = require('pg');
const { pgConfig } = require('../server/store.js');
// ono što pg stvarno koristi (parametri iz linka inače imaju prednost)
const params = (url, ca) => new Client(pgConfig(url, ca || '')).connectionParameters;

const SUPA = 'postgresql://postgres.abc:tajna@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
const FP = [
  '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA',
  '5F:9B:77:95:1A:7A:A1:30:3F:9B:58:EE:A9:BF:A8:9E:35:8C:FD:C1:5F:97:86:FF:10:D4:93:0A:72:2C:9A:E2',
];
for (const q of ['', '?sslmode=require', '?sslmode=no-verify', '?ssl=no-verify', '?ssl=true&sslmode=no-verify&application_name=x', '?application_name=x&ssl=0']) {
  const p = params(SUPA + q);
  assert.strictEqual(p.ssl.rejectUnauthorized, true, 'provjera mora ostati uključena: ' + q);
  assert.deepStrictEqual(p.ssl.ca.map(c => new X509Certificate(c).fingerprint256), FP, 'Supabase CA: ' + q);
  assert.strictEqual(p.host, 'aws-0-eu-central-1.pooler.supabase.com');
  assert.strictEqual(p.password, 'tajna');
  if (q.includes('application_name')) assert.strictEqual(p.application_name, 'x');
}
assert.strictEqual(params('postgresql://u:p@db.abc.supabase.co/postgres').ssl.ca.length, 2);

// ostale baze: javni CA-ovi; lažno slična imena ne dobivaju Supabase CA
for (const h of ['ep-x.eu-central-1.aws.neon.tech', 'supabase.com.zlo.hr', 'zlosupabase.com']) {
  const s = params(`postgresql://u:p@${h}/db?sslmode=require`).ssl;
  assert.strictEqual(s.rejectUnauthorized, true); assert.strictEqual(s.ca, undefined, h);
}
// dodatni CA se dodaje postojećima
const extra = pgConfig(SUPA, '').ssl.ca[0].replace(/\n/g, '\\n');
assert.strictEqual(params(SUPA, extra).ssl.ca.length, 3);
// lokalna baza bez SSL-a
assert.strictEqual(params('postgresql://u:p@localhost:5432/db').ssl, false);
console.log('baza: provjera certifikata ok');
