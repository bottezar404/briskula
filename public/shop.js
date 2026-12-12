// Trgovina i dukati: popis predmeta (isti na serveru i u pregledniku).
// Dukati se zarađuju igranjem (pobjede nose najviše), a troše na ukrase:
//   fr – okvir oko avatara, bd – značka uz avatar, ti – titula ispod imena (to vide svi),
//   tb – boja stola, kb – poleđina karata (to vidiš samo ti).
// Cijene i zarada su samo ovdje: server provjerava kupnju prema ovom popisu.
// v1.38.0: cijene podignute (~1,6×) i dodani skupi predmeti, da dukati imaju na što ići; kupljeno ostaje.
(function () {
  const SLOTS = [
    { id: 'fr', name: 'Okviri', icon: '⭕', desc: 'Okvir oko tvog avatara. Vide ga svi igrači.' },
    { id: 'bd', name: 'Značke', icon: '🏅', desc: 'Sličica uz tvoj avatar u igri, sobi i chatu. Vide je svi.' },
    { id: 'ti', name: 'Titule', icon: '📜', desc: 'Titula uz tvoje ime u sobi, chatu i kod prijatelja.' },
    { id: 'tb', name: 'Stolovi', icon: '🟩', desc: 'Boja stola i pozadine. Vidiš je samo ti.' },
    { id: 'kb', name: 'Karte', icon: '🂠', desc: 'Izgled poleđine karata. Vidiš ga samo ti.' },
  ];
  // id je jedinstven na cijelom popisu; v = što se prikazuje (emoji za značku, tekst za titulu)
  const ITEMS = [
    { id: 'fr_srebro', slot: 'fr', name: 'Srebrni', price: 120 },
    { id: 'fr_zlato', slot: 'fr', name: 'Zlatni', price: 250 },
    { id: 'fr_more', slot: 'fr', name: 'Jadransko more', price: 350 },
    { id: 'fr_maslina', slot: 'fr', name: 'Maslinov vijenac', price: 400 },
    { id: 'fr_neon', slot: 'fr', name: 'Neon', price: 500 },
    { id: 'fr_vatra', slot: 'fr', name: 'Vatreni', price: 700 },
    { id: 'fr_duga', slot: 'fr', name: 'Duga', price: 1000 },
    { id: 'fr_kralj', slot: 'fr', name: 'Kraljevski', price: 1300 },
    { id: 'fr_dijamant', slot: 'fr', name: 'Dijamantni', price: 2000 },
    { id: 'fr_galaksija', slot: 'fr', name: 'Galaksija', price: 3000 },
    { id: 'fr_sampion', slot: 'fr', name: 'Šampionski', price: 5000 },

    { id: 'bd_sidro', slot: 'bd', name: 'Sidro', v: '⚓', price: 80 },
    { id: 'bd_riba', slot: 'bd', name: 'Riba', v: '🐟', price: 80 },
    { id: 'bd_maslina', slot: 'bd', name: 'Maslina', v: '🫒', price: 120 },
    { id: 'bd_bevanda', slot: 'bd', name: 'Bevanda', v: '🍷', price: 150 },
    { id: 'bd_joker', slot: 'bd', name: 'Joker', v: '🃏', price: 150 },
    { id: 'bd_zvijezda', slot: 'bd', name: 'Zvijezda', v: '⭐', price: 200 },
    { id: 'bd_sunce', slot: 'bd', name: 'Sunce', v: '☀️', price: 200 },
    { id: 'bd_vatra', slot: 'bd', name: 'Vatra', v: '🔥', price: 250 },
    { id: 'bd_sesir', slot: 'bd', name: 'Šešir', v: '🎩', price: 250 },
    { id: 'bd_galeb', slot: 'bd', name: 'Galeb', v: '🕊️', price: 250 },
    { id: 'bd_hobotnica', slot: 'bd', name: 'Hobotnica', v: '🐙', price: 350 },
    { id: 'bd_lav', slot: 'bd', name: 'Lav', v: '🦁', price: 400 },
    { id: 'bd_dijamant', slot: 'bd', name: 'Dijamant', v: '💎', price: 700 },
    { id: 'bd_kruna', slot: 'bd', name: 'Kruna', v: '👑', price: 1000 },
    { id: 'bd_pehar', slot: 'bd', name: 'Pehar', v: '🏆', price: 1600 },
    { id: 'bd_morskipas', slot: 'bd', name: 'Morski pas', v: '🦈', price: 600 },
    { id: 'bd_jednorog', slot: 'bd', name: 'Jednorog', v: '🦄', price: 2000 },
    { id: 'bd_zmaj', slot: 'bd', name: 'Zmaj', v: '🐉', price: 3000 },
    { id: 'bd_raketa', slot: 'bd', name: 'Raketa', v: '🚀', price: 4000 },
    { id: 'bd_vreca', slot: 'bd', name: 'Vreća dukata', v: '💰', price: 6000 },

    { id: 'ti_sjor', slot: 'ti', name: 'Šjor', price: 150 },
    { id: 'ti_barba', slot: 'ti', name: 'Barba', price: 250 },
    { id: 'ti_ribar', slot: 'ti', name: 'Ribar', price: 250 },
    { id: 'ti_kapetan', slot: 'ti', name: 'Kapetan', price: 500 },
    { id: 'ti_pokeras', slot: 'ti', name: 'Pokeraš', price: 500 },
    { id: 'ti_znalac', slot: 'ti', name: 'Znalac', price: 500 },
    { id: 'ti_briskula', slot: 'ti', name: 'Majstor briškule', price: 700 },
    { id: 'ti_treseta', slot: 'ti', name: 'Kralj trešete', price: 700 },
    { id: 'ti_legenda', slot: 'ti', name: 'Legenda', price: 1600 },
    { id: 'ti_car', slot: 'ti', name: 'Car Dalmacije', price: 2500 },
    { id: 'ti_admiral', slot: 'ti', name: 'Admiral', price: 3000 },
    { id: 'ti_ban', slot: 'ti', name: 'Ban', price: 4000 },
    { id: 'ti_besmrtni', slot: 'ti', name: 'Besmrtni', price: 6000 },
    { id: 'ti_milijunas', slot: 'ti', name: 'Milijunaš', price: 10000 },

    { id: 'tb_more', slot: 'tb', name: 'Plavi', price: 250 },
    { id: 'tb_bordo', slot: 'tb', name: 'Bordo', price: 250 },
    { id: 'tb_drvo', slot: 'tb', name: 'Drveni', price: 400 },
    { id: 'tb_ljubicasti', slot: 'tb', name: 'Ljubičasti', price: 400 },
    { id: 'tb_noc', slot: 'tb', name: 'Ponoć', price: 500 },
    { id: 'tb_smaragd', slot: 'tb', name: 'Smaragdni', price: 1200 },
    { id: 'tb_zlatni', slot: 'tb', name: 'Zlatni', price: 2500 },

    { id: 'kb_crvena', slot: 'kb', name: 'Crvena', price: 250 },
    { id: 'kb_zelena', slot: 'kb', name: 'Zelena', price: 250 },
    { id: 'kb_crna', slot: 'kb', name: 'Crno-zlatna', price: 700 },
    { id: 'kb_ljubicasta', slot: 'kb', name: 'Ljubičasta', price: 600 },
    { id: 'kb_zlatna', slot: 'kb', name: 'Zlatna', price: 2500 },
  ];
  const BY_ID = Object.create(null); // bez prototipa: BY_ID.constructor ne smije biti "predmet"
  for (const it of ITEMS) BY_ID[it.id] = it;

  // koliko dukata nosi što (server dodjeljuje, preglednik samo prikazuje)
  const EARN = {
    start: 100,       // novi račun (stari računi dobiju i 5 po dosadašnjoj pobjedi, najviše 1000)
    perOldWin: 5, oldMax: 1000,
    daily: 40,        // prva prijava u danu
    onlineWin: 50, onlineDraw: 25, onlineLoss: 15, // online partija (barem dva čovjeka za stolom)
    tourWin: 80,      // dodatno za pobjedu u turniru
    kvizWin: 30, kvizPlay: 10,                    // online kviz (krug u stalnoj sobi)
    kvizDay: 200,     // prvo mjesto na dnevnoj ljestvici kviza (dodjela u ponoć)
    botWin: { easy: 5, normal: 10, hard: 15 }, botLoss: 3, botDay: 250, // protiv botova: najviše botDay na dan
    skokPer: 20, skokMax: 20, // Skakavac: 1 dukat za svakih 20 katova (najviše 20 po igri, u dnevnoj granici za botove)
    galebPer: 10, galebMax: 15, // Galeb: 1 dukat za svakih 10 jarbola (najviše 15 po igri, u dnevnoj granici za botove)
    zmijaPer: 10, zmijaMax: 15, // Zmija: 1 dukat za svakih 10 grozdova (najviše 15 po igri, u dnevnoj granici za botove)
    kriz: 30,         // riješena dnevna križaljka (jednom na dan)
  };

  const api = { CUR: 'Dukati', cur: n => n % 10 === 1 && n % 100 !== 11 ? 'dukat' : 'dukata', SLOTS, ITEMS, BY_ID, EARN };
  if (typeof module !== 'undefined') module.exports = api;
  else window.Shop = api;
})();
