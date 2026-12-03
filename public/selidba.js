/* Selidba na novu adresu: stara adresa (npr. briskula-k9bc.onrender.com) više ne
   prikazuje igru nego ovom skriptom prenese spremljene postavke i prijavu (brk_* iz
   localStorage, koji je vezan uz adresu) na novu adresu, u dijelu URL-a iza '#'
   (taj dio se ne šalje poslužitelju). Nova adresa ih uvozi samo ako je došao s
   ove stare adrese i ako tamo još nema ništa spremljeno (vidi app.js, "selidba"). */
(function () {
  'use strict';
  const meta = document.querySelector('meta[name="brk-nova-adresa"]');
  const host = meta && meta.content;
  if (!host || !/^[a-z0-9.-]+$/i.test(host)) return;
  let data = '';
  try {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('brk_')) o[k] = localStorage.getItem(k);
    }
    if (Object.keys(o).length) data = btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  } catch { }
  const url = 'https://' + host + '/' + location.search + (data ? '#selidba=' + data : '');
  const a = document.getElementById('dalje');
  if (a) a.href = 'https://' + host + '/' + location.search;
  location.replace(url);
})();
