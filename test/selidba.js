// Selidba na novu adresu (CANONICAL_HOST): stara adresa daje stranicu selidbe,
// nova adresa, /health, /api i datoteke rade normalno.
'use strict';
process.env.PORT = 0;
process.env.CANONICAL_HOST = 'games.example.com';
const assert = require('assert');
const http = require('http');
const server = require('../server/index.js');
const get = (port, p, host) => new Promise((res, rej) => {
  http.get({ port, path: p, headers: { Host: host } }, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => { r.body = b; res(r); }); }).on('error', rej);
});
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  const port = server.address().port;
  const OLD = 'briskula-k9bc.onrender.com', NEW = 'games.example.com';
  for (const p of ['/', '/index.html', '/?soba=ABCDE', '/neka-ruta']) {
    const r = await get(port, p, OLD);
    assert.strictEqual(r.statusCode, 200, p);
    assert.ok(r.body.includes('content="games.example.com"') && r.body.includes('/selidba.js'), 'stranica selidbe ' + p);
    assert.ok(r.headers['content-security-policy'], 'i selidba ima CSP');
  }
  for (const p of ['/', '/?soba=ABCDE']) {
    const r = await get(port, p, NEW);
    assert.ok(r.body.includes('app.js') && !r.body.includes('selidba.js'), 'nova adresa prikazuje igru ' + p);
  }
  assert.ok((await get(port, '/', 'localhost:' + port)).body.includes('app.js'), 'localhost bez selidbe');
  assert.strictEqual((await get(port, '/health', OLD)).body, 'ok', '/health na staroj adresi');
  const js = await get(port, '/app.js', OLD);
  assert.ok(js.statusCode === 200 && js.headers['content-type'].includes('javascript'), 'datoteke na staroj adresi');
  const api = await get(port, '/api/prijedlozi', OLD);
  assert.ok(!api.body.includes('selidba.js'), '/api ne seli');
  const evil = await get(port, '/', 'evil.com"><script>');
  assert.ok(!evil.body.includes('evil'), 'Host se ne ubacuje u stranicu');
  console.log('selidba ok');
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
