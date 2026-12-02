/* Kviz „Znalac” – slike za odgovore (dijeli se između preglednika i servera)
 *
 * Sve slike su nacrtane ovdje kao jednostavan SVG (bez vanjskih datoteka): zastave
 * (pojednostavljene, bez sitnih detalja grbova), prometni znakovi, geometrijski likovi
 * i znakovi francuskih karata. U pitanjima se slika piše kao odgovor '#oznaka',
 * npr. 'Koja je zastava Francuske?|#fr|#it|#ie|#be'.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KvizSlike = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = 30, H = 20; // zastave: 3:2
  const svgWrap = (body, vb) => `<svg viewBox="${vb || `0 0 ${W} ${H}`}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${body}</svg>`;
  const rect = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  // vodoravne pruge (w = težine pruga)
  const hs = (cs, w) => { w = w || cs.map(() => 1); const t = w.reduce((a, b) => a + b, 0); let y = 0; return cs.map((c, i) => { const h = H * w[i] / t, r = rect(0, y, W, h + 0.05, c); y += h; return r; }).join(''); };
  // okomite pruge
  const vs = cs => cs.map((c, i) => rect(W * i / cs.length, 0, W / cs.length + 0.05, H, c)).join('');
  // nordijski križ (inner = uži križ druge boje)
  const nordic = (bg, cr, inner) => rect(0, 0, W, H, bg) + rect(8, 0, 4, H, cr) + rect(0, 8, W, 4, cr) + (inner ? rect(9, 0, 2, H, inner) + rect(0, 9, W, 2, inner) : '');
  const star = (cx, cy, r, c, rot) => {
    const p = [];
    for (let i = 0; i < 10; i++) { const a = (rot || 0) + Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r * 0.382 : r; p.push((cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2)); }
    return `<polygon points="${p.join(' ')}" fill="${c}"/>`;
  };
  // pojednostavljeni grbovi
  const hrShield = (x, y, s) => { // šahovnica 5×5, prvo polje crveno
    let o = '';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) o += rect(x + c * s, y + r * s, s + 0.02, s + 0.02, (r + c) % 2 ? '#fff' : '#FF0000');
    return o + `<path d="M${x} ${y + 5 * s} q${2.5 * s} ${1.6 * s} ${5 * s} 0" fill="#FF0000"/>`;
  };

  const RED = '#D52B1E', WHITE = '#fff';
  const FLAGS = {
    fr: ['Francuska', vs(['#0055A4', WHITE, '#EF4135'])],
    it: ['Italija', vs(['#009246', WHITE, '#CE2B37'])],
    ie: ['Irska', vs(['#169B62', WHITE, '#FF883E'])],
    ci: ['Obala Bjelokosti', vs(['#F77F00', WHITE, '#009E60'])],
    be: ['Belgija', vs(['#000', '#FDDA24', '#EF3340'])],
    ro: ['Rumunjska', vs(['#002B7F', '#FCD116', '#CE1126'])],
    ml: ['Mali', vs(['#14B53A', '#FCD116', '#CE1126'])],
    td: ['Čad', vs(['#002664', '#FECB00', '#C60C30'])],
    mc: ['Monako', hs(['#CE1126', WHITE])],
    sn: ['Senegal', vs(['#00853F', '#FDEF42', '#E31B23']) + star(15, 10, 3.2, '#00853F')],
    gn: ['Gvineja', vs(['#CE1126', '#FCD116', '#009460'])],
    ng: ['Nigerija', vs(['#008751', WHITE, '#008751'])],
    pe: ['Peru', vs(['#D91023', WHITE, '#D91023'])],
    de: ['Njemačka', hs(['#000', '#DD0000', '#FFCE00'])],
    nl: ['Nizozemska', hs(['#AE1C28', WHITE, '#21468B'])],
    lu: ['Luksemburg', hs(['#EF3340', WHITE, '#00A3E0'])],
    at: ['Austrija', hs(['#C8102E', WHITE, '#C8102E'])],
    lv: ['Latvija', hs(['#9E3039', WHITE, '#9E3039'], [2, 1, 2])],
    hu: ['Mađarska', hs(['#CE2939', WHITE, '#477050'])],
    bg: ['Bugarska', hs([WHITE, '#00966E', '#D62612'])],
    ru: ['Rusija', hs([WHITE, '#0039A6', RED])],
    pl: ['Poljska', hs([WHITE, '#DC143C'])],
    id: ['Indonezija', hs(['#CE1126', WHITE])],
    ua: ['Ukrajina', hs(['#0057B7', '#FFD700'])],
    ee: ['Estonija', hs(['#0072CE', '#000', WHITE])],
    lt: ['Litva', hs(['#FDB913', '#006A44', '#C1272D'])],
    co: ['Kolumbija', hs(['#FCD116', '#003893', '#CE1126'], [2, 1, 1])],
    ga: ['Gabon', hs(['#009E60', '#FCD116', '#3A75C4'])],
    sl: ['Sijera Leone', hs(['#1EB53A', WHITE, '#0072C6'])],
    ye: ['Jemen', hs(['#CE1126', WHITE, '#000'])],
    th: ['Tajland', hs(['#A51931', '#F4F5F8', '#2D2A4A', '#F4F5F8', '#A51931'], [1, 1, 2, 1, 1])],
    bo: ['Bolivija', hs(['#D52B1E', '#F9E300', '#007934'])],
    mu: ['Mauricijus', hs(['#EA2839', '#1A206D', '#FFD500', '#00A551'])],
    se: ['Švedska', nordic('#006AA7', '#FECC00')],
    dk: ['Danska', nordic('#C8102E', WHITE)],
    no: ['Norveška', nordic('#BA0C2F', WHITE, '#00205B')],
    fi: ['Finska', nordic(WHITE, '#002F6C')],
    is: ['Island', nordic('#02529C', WHITE, '#DC1E35')],
    jp: ['Japan', rect(0, 0, W, H, WHITE) + `<circle cx="15" cy="10" r="6" fill="#BC002D"/>`],
    bd: ['Bangladeš', rect(0, 0, W, H, '#006A4E') + `<circle cx="13.5" cy="10" r="6" fill="#F42A41"/>`],
    pw: ['Palau', rect(0, 0, W, H, '#4AADD6') + `<circle cx="13" cy="10" r="6" fill="#FFDE00"/>`],
    ch: ['Švicarska', rect(0, 0, W, H, '#DA291C') + rect(13, 4, 4, 12, WHITE) + rect(9, 8, 12, 4, WHITE)],
    gr: ['Grčka', [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => rect(0, i * H / 9, W, H / 9 + 0.05, i % 2 ? WHITE : '#0D5EAF')).join('') + rect(0, 0, 11.1, 11.1, '#0D5EAF') + rect(4.44, 0, 2.22, 11.1, WHITE) + rect(0, 4.44, 11.1, 2.22, WHITE)],
    cz: ['Češka', hs([WHITE, '#D7141A']) + `<polygon points="0,0 15,10 0,20" fill="#11457E"/>`],
    jm: ['Jamajka', rect(0, 0, W, H, '#009B3A') + `<polygon points="0,0 15,10 0,20" fill="#000"/><polygon points="30,0 15,10 30,20" fill="#000"/>` +
      `<path d="M0 0 L30 20 M30 0 L0 20" stroke="#FED100" stroke-width="3"/>`],
    gb: ['Ujedinjeno Kraljevstvo', rect(0, 0, W, H, '#012169') + `<path d="M0 0 L30 20 M30 0 L0 20" stroke="${WHITE}" stroke-width="4"/>` +
      `<path d="M0 0 L30 20 M30 0 L0 20" stroke="#C8102E" stroke-width="1.4"/>` + rect(12.5, 0, 5, H, WHITE) + rect(0, 7.5, W, 5, WHITE) + rect(13.5, 0, 3, H, '#C8102E') + rect(0, 8.5, W, 3, '#C8102E')],
    kw: ['Kuvajt', hs(['#007A3D', WHITE, '#CE1126']) + `<polygon points="0,0 7.5,6.67 7.5,13.33 0,20" fill="#000"/>`],
    ae: ['Ujedinjeni Arapski Emirati', hs(['#00732F', WHITE, '#000']) + rect(0, 0, 7.5, H, '#FF0000')],
    bs: ['Bahami', hs(['#00778B', '#FFC72C', '#00778B']) + `<polygon points="0,0 13,10 0,20" fill="#000"/>`],
    tr: ['Turska', rect(0, 0, W, H, '#E30A17') + `<circle cx="11" cy="10" r="5" fill="${WHITE}"/><circle cx="12.25" cy="10" r="4" fill="#E30A17"/>` + star(17, 10, 2.4, WHITE, -Math.PI / 2)],
    vn: ['Vijetnam', rect(0, 0, W, H, '#DA251D') + star(15, 10.4, 6, '#FFFF00')],
    cn: ['Kina', rect(0, 0, W, H, '#EE1C25') + star(5, 5, 3, '#FFFF00') + star(10, 2, 1, '#FFFF00') + star(12, 4, 1, '#FFFF00') + star(12, 7, 1, '#FFFF00') + star(10, 9, 1, '#FFFF00')],
    hr: ['Hrvatska', hs(['#FF0000', WHITE, '#171796']) + hrShield(12.5, 5.2, 1)],
    si: ['Slovenija', hs([WHITE, '#005DA4', '#ED1C24']) + `<path d="M6 3.5 h5 v4.2 q0 2.6 -2.5 3.6 q-2.5 -1 -2.5 -3.6 z" fill="#005DA4" stroke="#ED1C24" stroke-width="0.5"/><path d="M6.4 8.6 l1.2 -1.6 l0.9 1 l0.9 -1 l1.2 1.6 z" fill="${WHITE}"/>`],
    sk: ['Slovačka', hs([WHITE, '#0B4EA2', '#EE1C25']) + `<path d="M5.5 4 h6 v5 q0 3 -3 4.3 q-3 -1.3 -3 -4.3 z" fill="#EE1C25" stroke="${WHITE}" stroke-width="0.5"/>` +
      rect(8.1, 5.2, 0.8, 5.5, WHITE) + rect(7, 6.4, 3, 0.7, WHITE) + rect(6.6, 7.8, 3.8, 0.7, WHITE) + `<path d="M5.9 11.3 q1.3 -1.5 2.6 0 q1.3 -1.5 2.6 0 l-0.3 0.8 q-2.3 1.3 -4.6 0 z" fill="#0B4EA2"/>`],
  };

  // prometni znakovi (viewBox 0 0 40 40)
  const SV = '0 0 40 40';
  const oct = (r, cx, cy) => { const p = []; for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; p.push((cx + r * Math.cos(a)).toFixed(2) + ',' + (cy + r * Math.sin(a)).toFixed(2)); } return p.join(' '); };
  const SIGNS = {
    stop: ['Obvezno zaustavljanje (STOP)', `<polygon points="${oct(19, 20, 20)}" fill="${WHITE}"/><polygon points="${oct(17.5, 20, 20)}" fill="#C8102E"/><text x="20" y="24.5" font-size="11" font-weight="700" font-family="Arial,sans-serif" text-anchor="middle" fill="${WHITE}">STOP</text>`],
    prednost: ['Raskrižje s cestom s prednošću prolaska', `<polygon points="2,5 38,5 20,36" fill="#C8102E"/><polygon points="8.5,8.7 31.5,8.7 20,28.5" fill="${WHITE}"/>`],
    glavna: ['Cesta s prednošću prolaska', `<polygon points="20,1 39,20 20,39 1,20" fill="${WHITE}" stroke="#333" stroke-width="0.6"/><polygon points="20,8 32,20 20,32 8,20" fill="#FFC72C"/>`],
    zabrana: ['Zabrana prometa u oba smjera', `<circle cx="20" cy="20" r="18" fill="#C8102E"/><circle cx="20" cy="20" r="13.5" fill="${WHITE}"/>`],
    jedan: ['Zabrana prometa u jednom smjeru', `<circle cx="20" cy="20" r="18" fill="#C8102E"/>${rect(8, 17, 24, 6, WHITE)}`],
    parkzab: ['Zabrana parkiranja', `<circle cx="20" cy="20" r="18" fill="#C8102E"/><circle cx="20" cy="20" r="14" fill="#0050A0"/><path d="M10.1 10.1 L29.9 29.9" stroke="#C8102E" stroke-width="3.5"/>`],
    zaust: ['Zabrana zaustavljanja i parkiranja', `<circle cx="20" cy="20" r="18" fill="#C8102E"/><circle cx="20" cy="20" r="14" fill="#0050A0"/><path d="M10.1 10.1 L29.9 29.9 M29.9 10.1 L10.1 29.9" stroke="#C8102E" stroke-width="3.5"/>`],
    parking: ['Parkiralište', `${rect(2, 2, 36, 36, '#0050A0')}<text x="20" y="30" font-size="27" font-weight="700" font-family="Arial,sans-serif" text-anchor="middle" fill="${WHITE}">P</text>`],
    opasnost: ['Opasnost na cesti', `<polygon points="20,3 38,35 2,35" fill="#C8102E"/><polygon points="20,10 31.5,31 8.5,31" fill="${WHITE}"/>${rect(18.8, 15, 2.4, 9, '#000')}${rect(18.8, 26, 2.4, 2.4, '#000')}`],
    pjesaci: ['Obilježeni pješački prijelaz', `${rect(2, 2, 36, 36, '#0050A0')}<polygon points="20,6 35,33 5,33" fill="${WHITE}"/>${[0, 1, 2, 3].map(i => rect(10 + i * 5.4, 27, 3, 4, '#000')).join('')}<circle cx="21" cy="14" r="2" fill="#000"/><path d="M20.5 16.5 l-2 6 l-2.5 3.5 M20.5 16.5 l1.5 5.5 l2.5 3.5" stroke="#000" stroke-width="1.6" fill="none"/>`],
  };

  // geometrijski likovi (viewBox 0 0 40 40)
  const poly = (n, r, rot) => { const p = []; for (let i = 0; i < n; i++) { const a = (rot || -Math.PI / 2) + i * 2 * Math.PI / n; p.push((20 + r * Math.cos(a)).toFixed(2) + ',' + (21 + r * Math.sin(a)).toFixed(2)); } return `<polygon points="${p.join(' ')}" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`; };
  const SHAPES = {
    trokut: ['Trokut', poly(3, 17)],
    kvadrat: ['Kvadrat', poly(4, 17, -Math.PI / 4)],
    peterokut: ['Peterokut', poly(5, 17)],
    sesterokut: ['Šesterokut', poly(6, 17)],
    sedmerokut: ['Sedmerokut', poly(7, 17)],
    osmerokut: ['Osmerokut', poly(8, 17, -Math.PI / 8)],
    romb: ['Romb', `<polygon points="20,3 31,21 20,39 9,21" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
    trapez: ['Trapez', `<polygon points="12,10 28,10 37,32 3,32" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
    paralelogram: ['Paralelogram', `<polygon points="12,10 38,10 28,32 2,32" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
    pravokutnik: ['Pravokutnik', `<polygon points="3,11 37,11 37,31 3,31" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
    elipsa: ['Elipsa', `<ellipse cx="20" cy="21" rx="18" ry="11" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
    krug: ['Krug', `<circle cx="20" cy="21" r="17" fill="#E5C77A" stroke="#7a5a1a" stroke-width="1"/>`],
  };

  // znakovi francuskih karata (viewBox 0 0 40 40)
  const SUITS = {
    herc: ['Herc', `<path d="M20 35 C 6 24 3 17 3 12 C 3 6 8 3 12 3 C 16 3 19 6 20 9 C 21 6 24 3 28 3 C 32 3 37 6 37 12 C 37 17 34 24 20 35 Z" fill="#D21E2B"/>`],
    karo: ['Karo', `<path d="M20 2 L34 20 L20 38 L6 20 Z" fill="#D21E2B"/>`],
    pik: ['Pik', `<path d="M20 3 C 34 14 37 19 37 24 C 37 29 33 31 29.5 31 C 26 31 23 29 21.5 27 C 22 31 24 34 27 37 H13 C 16 34 18 31 18.5 27 C 17 29 14 31 10.5 31 C 7 31 3 29 3 24 C 3 19 6 14 20 3 Z" fill="#111"/>`],
    tref: ['Tref', `<circle cx="20" cy="11" r="7.5" fill="#111"/><circle cx="11" cy="23" r="7.5" fill="#111"/><circle cx="29" cy="23" r="7.5" fill="#111"/>${rect(18, 18, 4, 8, '#111')}<path d="M20 22 C 20 29 18 33 14 37 H26 C 22 33 20 29 20 22 Z" fill="#111"/>`],
  };


  // predmeti i simboli za ostale kategorije (viewBox 0 0 40 40)
  const pg = (cx, cy, r, rot) => { const p = []; for (let i = 0; i < 5; i++) { const a = (rot || -Math.PI / 2) + i * 2 * Math.PI / 5; p.push((cx + r * Math.cos(a)).toFixed(2) + ',' + (cy + r * Math.sin(a)).toFixed(2)); } return p.join(' '); };
  const ln = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const K = '#222';
  const ITEMS = {
    // sport
    nogomet: ['Nogometna lopta', `<circle cx="20" cy="20" r="17" fill="${WHITE}" stroke="${K}" stroke-width="1.2"/><polygon points="${pg(20, 20, 5.5)}" fill="${K}"/>` +
      [0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5, x = 20 + 13.2 * Math.cos(a), y = 20 + 13.2 * Math.sin(a); return ln(`M${(20 + 5.5 * Math.cos(a)).toFixed(2)} ${(20 + 5.5 * Math.sin(a)).toFixed(2)} L${(20 + 10 * Math.cos(a)).toFixed(2)} ${(20 + 10 * Math.sin(a)).toFixed(2)}`, K, 1) + `<polygon points="${pg(x, y, 3.4, a + Math.PI)}" fill="${K}"/>`; }).join('')],
    kosarka: ['Košarkaška lopta', `<circle cx="20" cy="20" r="17" fill="#E8742A" stroke="${K}" stroke-width="1.2"/>` + ln('M20 3 V37 M3 20 H37 M9 6.5 Q17 20 9 33.5 M31 6.5 Q23 20 31 33.5', K, 1.3)],
    tenis: ['Teniska loptica', `<circle cx="20" cy="20" r="16" fill="#CFE23A" stroke="#8f9c22" stroke-width="1"/>` + ln('M8 9 Q17 20 8 31 M32 9 Q23 20 32 31', WHITE, 2.2)],
    ragbi: ['Ragbi lopta', `<g transform="rotate(-35 20 20)"><ellipse cx="20" cy="20" rx="17.5" ry="10" fill="#8B4A22" stroke="#4a2410" stroke-width="1"/>` + ln('M13 20 H27 M15 18.3 V21.7 M18 18.3 V21.7 M21 18.3 V21.7 M24 18.3 V21.7', WHITE, 1.2) + '</g>'],
    odbojka: ['Odbojkaška lopta', `<circle cx="20" cy="20" r="17" fill="${WHITE}" stroke="${K}" stroke-width="1.2"/>` +
      [0, 1, 2].map(k => `<g transform="rotate(${k * 120} 20 20)">${ln('M20 20 C 13 14 12 8 17 3.4', k === 1 ? '#F6C700' : '#1E5AA8', 3.4)}${ln('M20 20 C 25 15 30 14 36.5 15.5', K, 0.8)}</g>`).join('')],
    golf: ['Loptica za golf', `<polygon points="17.5,29 22.5,29 21,38 19,38" fill="#C9A26B"/><circle cx="20" cy="17" r="13" fill="${WHITE}" stroke="#999" stroke-width="1"/>` +
      [[15, 11], [20, 9], [25, 11], [12, 16], [17, 15], [22, 15], [27, 16], [14, 21], [19, 20], [24, 20], [28, 21], [17, 25], [22, 25]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#d2d2d2"/>`).join('')],
    bejzbol: ['Bejzbolska loptica', `<circle cx="20" cy="20" r="16" fill="${WHITE}" stroke="#999" stroke-width="1"/>` + ln('M9 8 Q16 20 9 32 M31 8 Q24 20 31 32', '#C8102E', 1.1) +
      `<path d="M9 8 Q16 20 9 32 M31 8 Q24 20 31 32" stroke="#C8102E" stroke-width="3.2" stroke-dasharray="0.8 2.2" fill="none"/>`],
    pak: ['Hokejaški pak', `<ellipse cx="20" cy="25" rx="16" ry="6" fill="#111"/>${rect(4, 19, 32, 6, '#111')}<ellipse cx="20" cy="19" rx="16" ry="6" fill="#2d2d2d" stroke="#555" stroke-width="0.6"/>`],
    badminton: ['Loptica za badminton', `<polygon points="14.5,29 25.5,29 35,5 5,5" fill="${WHITE}" stroke="#888" stroke-width="0.8"/>` + ln('M16.5 29 L10.5 5 M20 29 V5 M23.5 29 L29.5 5', '#bbb', 0.7) +
      rect(14.3, 27, 11.4, 2.2, '#C8102E') + `<path d="M14.5 29.5 H25.5 A5.5 5.5 0 0 1 14.5 29.5 Z" fill="#EDE3CC" stroke="#888" stroke-width="0.8"/>`],
    cunj: ['Kuglački čunj', `<path d="M20 3 C 24 3 25 7 23.5 11 C 22.5 13 23 15 26 20 C 29 25 28 33 25 37 H15 C 12 33 11 25 14 20 C 17 15 17.5 13 16.5 11 C 15 7 16 3 20 3 Z" fill="${WHITE}" stroke="#888" stroke-width="1"/>` +
      rect(16.3, 11.6, 7.4, 1.3, '#C8102E') + rect(16.6, 14, 6.8, 1.3, '#C8102E')],
    stolni: ['Reket i loptica za stolni tenis', `<rect x="23.5" y="22" width="5" height="14" rx="1.5" fill="#B5844A" transform="rotate(-40 26 29)"/><circle cx="16" cy="16" r="12" fill="#C8102E" stroke="#7a0a12" stroke-width="1"/><circle cx="33" cy="8" r="3.4" fill="#F59A23"/>`],
    // glazba: note i predznaci
    cijela: ['Cijela nota', `<ellipse cx="20" cy="20" rx="12" ry="8" fill="${K}"/><ellipse cx="20" cy="20" rx="5" ry="6.8" fill="${WHITE}" transform="rotate(-35 20 20)"/>`],
    polovinka: ['Polovinka', `<ellipse cx="16" cy="31" rx="5.6" ry="3.8" fill="${WHITE}" stroke="${K}" stroke-width="1.8" transform="rotate(-22 16 31)"/>` + ln('M21.2 29.5 V5', K, 1.8)],
    cetvrtinka: ['Četvrtinka', `<ellipse cx="16" cy="31" rx="5.6" ry="3.8" fill="${K}" transform="rotate(-22 16 31)"/>` + ln('M21.2 29.5 V5', K, 1.8)],
    osminka: ['Osminka', `<ellipse cx="16" cy="31" rx="5.6" ry="3.8" fill="${K}" transform="rotate(-22 16 31)"/>` + ln('M21.2 29.5 V5', K, 1.8) + `<path d="M21 5 Q23 11 29 14 Q31.5 18.5 28 23 Q29 17 21 12 Z" fill="${K}"/>`],
    sesnaestinka: ['Šesnaestinka', `<ellipse cx="16" cy="31" rx="5.6" ry="3.8" fill="${K}" transform="rotate(-22 16 31)"/>` + ln('M21.2 29.5 V5', K, 1.8) +
      `<path d="M21 5 Q23 11 29 14 Q31.5 18.5 28 23 Q29 17 21 12 Z" fill="${K}"/><path d="M21 12 Q23 18 29 21 Q31.5 25.5 28 30 Q29 24 21 19 Z" fill="${K}"/>`],
    povisilica: ['Povisilica (♯)', ln('M16 6 V35 M24 4 V33', K, 1.8) + `<polygon points="10,15 30,11 30,15.5 10,19.5" fill="${K}"/><polygon points="10,26 30,22 30,26.5 10,30.5" fill="${K}"/>`],
    snizilica: ['Snizilica (♭)', ln('M14 3 V35', K, 2.2) + ln('M14 35 C 22 30 30 24 26 19 C 23 16 17 18.5 14 22', K, 2.8)],
    razrjesilica: ['Razrješilica (♮)', ln('M14 4 V29 M26 11 V36', K, 1.8) + `<polygon points="14,14 26,11 26,15.5 14,18.5" fill="${K}"/><polygon points="14,25 26,22 26,26.5 14,29.5" fill="${K}"/>`],
    // glazba: instrumenti
    gitara: ['Gitara', `<circle cx="20" cy="29" r="9" fill="#C98A3E" stroke="#6b4316" stroke-width="1"/><circle cx="20" cy="18.5" r="7" fill="#C98A3E" stroke="#6b4316" stroke-width="1"/><circle cx="20" cy="29" r="8.4" fill="#C98A3E"/>` +
      rect(18.6, 3, 2.8, 19, '#5a3a1a') + rect(17.6, 0.8, 4.8, 4.5, '#3a2410') + `<circle cx="20" cy="24" r="3" fill="#3a2410"/>` + rect(16, 31, 8, 1.7, '#3a2410')],
    bubanj: ['Bubanj', `<ellipse cx="20" cy="29" rx="15" ry="5" fill="#A50E1E"/>${rect(5, 16, 30, 13, '#C8102E')}` + ln('M5 17 L10 28 L15 17 L20 28 L25 17 L30 28 L35 17', '#f1d9a0', 1) +
      `<ellipse cx="20" cy="16" rx="15" ry="5" fill="#f2f2f2" stroke="#666" stroke-width="0.8"/>` + ln('M9 2 L21 13 M31 2 L19 13', '#B5844A', 2)],
    klavir: ['Klavir (klavijatura)', `<rect x="2" y="8" width="36" height="24" fill="${WHITE}" stroke="${K}" stroke-width="1.2"/>` +
      [1, 2, 3, 4, 5, 6].map(k => ln(`M${(2 + 36 / 7 * k).toFixed(2)} 8 V32`, K, 0.8)).join('') + [1, 2, 4, 5, 6].map(k => rect(2 + 36 / 7 * k - 1.7, 8, 3.4, 14, K)).join('')],
    truba: ['Truba', `<rect x="8" y="17" width="18" height="9" rx="4.5" fill="none" stroke="#C99A22" stroke-width="2.6"/>${rect(4, 13.5, 25, 4, '#E0B43A')}<path d="M28 15.5 L38 8 L38 26 L28 17.5 Z" fill="#E0B43A" stroke="#8a6a10" stroke-width="0.8"/>` +
      rect(13, 7.5, 2.6, 6.5, '#C99A22') + rect(17, 7.5, 2.6, 6.5, '#C99A22') + rect(21, 7.5, 2.6, 6.5, '#C99A22') + rect(1.5, 13, 3, 5, '#8a6a10')],
    flauta: ['Flauta', `<g transform="rotate(-22 20 20)"><rect x="1" y="17.5" width="38" height="5" rx="2" fill="#C0C4CA" stroke="#6d7178" stroke-width="0.8"/>` +
      `<circle cx="7" cy="20" r="1.3" fill="#333"/>` + [15, 19, 23, 27, 31].map(x => `<circle cx="${x}" cy="20" r="1.1" fill="#333"/>`).join('') + '</g>'],
    // film i TV
    klapa: ['Filmska klapa', `<g transform="rotate(-14 4 15)">${rect(4, 9, 32, 6, K)}${[0, 1, 2, 3].map(i => `<polygon points="${7 + i * 8},9 ${11 + i * 8},9 ${8.5 + i * 8},15 ${4.5 + i * 8},15" fill="${WHITE}"/>`).join('')}</g>` +
      rect(4, 15, 32, 21, K) + [0, 1, 2, 3].map(i => `<polygon points="${7 + i * 8},15 ${11 + i * 8},15 ${8.5 + i * 8},19 ${4.5 + i * 8},19" fill="${WHITE}"/>`).join('') +
      rect(7, 23, 26, 0.8, WHITE) + rect(7, 28, 26, 0.8, WHITE) + rect(20, 23, 0.8, 11, WHITE)],
    vrpca: ['Filmska vrpca', rect(6, 1, 28, 38, K) + [0, 1, 2, 3, 4, 5, 6, 7].map(k => rect(8, 3 + k * 4.5, 2, 2.4, WHITE) + rect(30, 3 + k * 4.5, 2, 2.4, WHITE)).join('') +
      [0, 1, 2].map(k => rect(12.5, 3 + k * 12, 15, 10, '#8EC5E6')).join('')],
    kokice: ['Kokice', [[12, 11], [17, 8], [22, 9], [27, 11], [15, 13], [20, 12], [25, 13], [19, 5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#FFF3C4" stroke="#E0B43A" stroke-width="0.7"/>`).join('') +
      `<polygon points="9,14 31,14 28,38 12,38" fill="${WHITE}" stroke="#C8102E" stroke-width="0.8"/>` + [1, 3].map(k => `<polygon points="${9 + 4.4 * k},14 ${9 + 4.4 * (k + 1)},14 ${12 + 3.2 * (k + 1)},38 ${12 + 3.2 * k},38" fill="#C8102E"/>`).join('')],
    kamera: ['Filmska kamera', `<circle cx="11" cy="10" r="6" fill="#555" stroke="${K}" stroke-width="1"/><circle cx="23" cy="9" r="7" fill="#555" stroke="${K}" stroke-width="1"/><circle cx="11" cy="10" r="1.6" fill="${K}"/><circle cx="23" cy="9" r="1.8" fill="${K}"/>` +
      `<rect x="4" y="16" width="24" height="16" rx="2" fill="#333"/><polygon points="28,20 37,15 37,33 28,28" fill="${K}"/>`],
    naocale3d: ['Naočale za 3D film', ln('M4 16 L1.5 9 M36 16 L38.5 9', K, 1.2) + `<rect x="3" y="14" width="34" height="12" rx="2" fill="#f5f5f5" stroke="${K}" stroke-width="1"/><rect x="6" y="16.5" width="12" height="7" rx="1.5" fill="#E0303A"/><rect x="22" y="16.5" width="12" height="7" rx="1.5" fill="#26B8D8"/>`],
    oskar: ['Kipić Oscara', `<circle cx="20" cy="5.5" r="3" fill="#D4A62A"/><path d="M17 9 H23 L22.5 15 L24 18 L22.5 21 L22 30 H18 L17.5 21 L16 18 L17.5 15 Z" fill="#D4A62A" stroke="#9a7414" stroke-width="0.5"/>` +
      ln('M17.2 14.5 L22.8 17 M22.8 14.5 L17.2 17', '#9a7414', 0.8) + rect(14, 30, 12, 3, '#333') + rect(12, 33, 16, 5, '#1a1a1a')],
    televizor: ['Televizor', ln('M20 12 L12 3 M20 12 L28 3', '#333', 1.2) + `<rect x="4" y="12" width="32" height="22" rx="3" fill="#8B5A2B"/><rect x="7" y="15" width="22" height="16" rx="2" fill="#8EC5E6"/>` +
      `<circle cx="32.5" cy="19" r="1.5" fill="#333"/><circle cx="32.5" cy="25" r="1.5" fill="#333"/>` + ln('M9 34 L7 38 M31 34 L33 38', '#5a3a1a', 1.6)],
    daljinski: ['Daljinski upravljač', `<rect x="13.5" y="2" width="13" height="36" rx="3" fill="#333"/><circle cx="20" cy="7.5" r="2.2" fill="#E0303A"/>` +
      [15, 19.5, 24, 28.5].map(y => [16.8, 20, 23.2].map(x => `<circle cx="${x}" cy="${y}" r="1.2" fill="#bbb"/>`).join('')).join('')],
    // povijest: građevine
    piramida: ['Piramida', `<polygon points="2,36 20,6 38,36" fill="#D9B26F" stroke="#8a6a30" stroke-width="0.8"/><polygon points="20,6 38,36 27,36" fill="#B8914F"/>` + ln('M1 36.5 H39', '#c9a46a', 1)],
    partenon: ['Partenon', `<polygon points="4,12 20,4 36,12" fill="#E8E0CF" stroke="#777" stroke-width="0.6"/>` + rect(4, 12, 32, 3, '#D8CFBA') +
      [0, 1, 2, 3, 4, 5].map(k => `<rect x="${(6 + k * 5.3).toFixed(1)}" y="15" width="2.6" height="16" fill="#E8E0CF" stroke="#999" stroke-width="0.4"/>`).join('') + rect(3, 31, 34, 2.5, '#D8CFBA') + rect(2, 33.5, 36, 2.5, '#C9BFA8')],
    koloseum: ['Koloseum', `<rect x="3" y="8" width="34" height="28" fill="#D8B483" stroke="#8a6a30" stroke-width="0.8"/>` +
      [0, 1, 2].map(r => [0, 1, 2, 3, 4, 5, 6].map(c => `<rect x="${(5 + c * 4.6).toFixed(1)}" y="${11 + r * 8.5}" width="2.8" height="5.5" rx="1.4" fill="#6B4C25"/>`).join('')).join('') +
      `<polygon points="26,7 38,7 38,17 33,13 29,10" fill="${WHITE}"/>`],
    eiffel: ['Eiffelov toranj', `<path d="M19.3 2 H20.7 L22.7 14 L25.7 23 L32 37 H27 Q20 27 13 37 H8 L14.3 23 L17.3 14 Z" fill="#6B5A45"/>` + rect(15.5, 13.5, 9, 1.6, '#4A3D2F') + rect(12.5, 22.5, 15, 1.8, '#4A3D2F')],
    pisa: ['Kosi toranj u Pisi', `<g transform="rotate(8 20 38)"><rect x="13" y="6" width="14" height="31" fill="#F1ECE0" stroke="#999" stroke-width="0.6"/>` +
      [0, 1, 2, 3, 4, 5].map(k => rect(12.4, 10 + k * 4.5, 15.2, 1, '#C9C2B0')).join('') + `<rect x="15" y="2.5" width="10" height="3.5" fill="#F1ECE0" stroke="#999" stroke-width="0.6"/></g>`],
    bigben: ['Big Ben', `<polygon points="14,9 20,0.5 26,9" fill="#4A5A3A"/><rect x="14" y="9" width="12" height="29" fill="#C8A46A" stroke="#7A5F30" stroke-width="0.6"/>` +
      ln('M17 21 V37 M20 21 V37 M23 21 V37', '#9a7a42', 0.6) + `<circle cx="20" cy="14.5" r="4.3" fill="${WHITE}" stroke="#333" stroke-width="0.8"/>` + ln('M20 14.5 V11.5 M20 14.5 L22.2 15.6', '#333', 0.8)],
    stonehenge: ['Stonehenge', ln('M1 35.5 H39', '#7fa65a', 2) + [[4, 16, 5, 19], [13, 16, 5, 19], [22, 14, 5, 21], [31, 14, 5, 21]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#9A9A9A" stroke="#555" stroke-width="0.6"/>`).join('') +
      `<rect x="3" y="12" width="16" height="4" fill="#8a8a8a" stroke="#555" stroke-width="0.6"/><rect x="21" y="10" width="16" height="4" fill="#8a8a8a" stroke="#555" stroke-width="0.6"/>`],
    kineskizid: ['Kineski zid', `<path d="M0 30 Q10 16 20 23 T40 15 V40 H0 Z" fill="#8FBF6A"/>` + ln('M0 30 Q10 16 20 23 T40 15', '#B08A5A', 6) +
      `<path d="M0 26.3 Q10 12.3 20 19.3 T40 11.3" stroke="#B08A5A" stroke-width="2.4" stroke-dasharray="2 2" fill="none"/>` + rect(16.5, 12.5, 7, 9, '#A07A4A')],
    // hrvatska
    kravata: ['Kravata', `<polygon points="9,2 17,4 18.5,9.5 12,7" fill="${WHITE}" stroke="#999" stroke-width="0.6"/><polygon points="31,2 23,4 21.5,9.5 28,7" fill="${WHITE}" stroke="#999" stroke-width="0.6"/>` +
      `<polygon points="16.5,4 23.5,4 22,9.5 18,9.5" fill="#A50E1E"/><polygon points="18,9.5 22,9.5 26.5,30 20,37.5 13.5,30" fill="#C8102E" stroke="#7a0a12" stroke-width="0.6"/>` + ln('M17 16 L23 13 M16 22 L24 18 M15.5 28 L25 23.5', '#FFD24A', 0.8)],
    olovka: ['Mehanička olovka', `<g transform="rotate(-45 20 20)">${rect(5, 17, 25, 6, '#2E5AA8')}<polygon points="30,17 36,19.3 36,20.7 30,23" fill="#ccc"/>${ln('M36 20 H38.5', '#333', 1)}${rect(9, 14.6, 10, 1.8, '#bbb')}${rect(2.5, 17.6, 2.8, 4.8, '#bbb')}</g>`],
    padobran: ['Padobran', `<path d="M3 17 Q20 -4 37 17 Q33 14 29 17 Q24.5 14 20 17 Q15.5 14 11 17 Q7 14 3 17 Z" fill="#E0303A" stroke="#7a0a12" stroke-width="0.8"/>` +
      ln('M3 17 L19.5 30 M11 17 L19.8 30 M20 17 V30 M29 17 L20.2 30 M37 17 L20.5 30', '#555', 0.6) + `<circle cx="20" cy="30.5" r="2" fill="#333"/>${rect(19, 32.5, 2, 5.5, '#333')}`],
    torpedo: ['Torpedo', `<path d="M5 20 Q5 15.5 11 15.5 H30 L33.5 17 V23 L30 24.5 H11 Q5 24.5 5 20 Z" fill="#6C7680" stroke="#333" stroke-width="0.8"/>` +
      `<polygon points="29,15.5 32.5,10.5 34,10.5 33,17" fill="#444"/><polygon points="29,24.5 32.5,29.5 34,29.5 33,23" fill="#444"/>${rect(34, 15, 2, 10, '#444')}` + ln('M12 17.5 V22.5', '#444', 0.8) +
      `<circle cx="3" cy="13" r="1.2" fill="none" stroke="#5AA0D0" stroke-width="0.7"/><circle cx="1.6" cy="17" r="0.9" fill="none" stroke="#5AA0D0" stroke-width="0.7"/>`],
    licitar: ['Licitarsko srce', `<path d="M20 36 C 6 25 3 18 3 12.5 C 3 6.5 8 3.5 12 3.5 C 16 3.5 19 6.5 20 9.5 C 21 6.5 24 3.5 28 3.5 C 32 3.5 37 6.5 37 12.5 C 37 18 34 25 20 36 Z" fill="#D21E2B"/>` +
      `<path d="M20 31.5 C 9 23 7 18 7 13 C 7 9 10 7.5 12.5 7.5 C 15.5 7.5 18.5 10 20 13.5 C 21.5 10 24.5 7.5 27.5 7.5 C 30 7.5 33 9 33 13 C 33 18 31 23 20 31.5 Z" fill="none" stroke="${WHITE}" stroke-width="1" stroke-dasharray="1.5 1"/>` +
      `<circle cx="20" cy="18" r="4.5" fill="#cfe6f2" stroke="${WHITE}" stroke-width="1.2"/><circle cx="12" cy="13" r="1.5" fill="#3BB54A"/><circle cx="28" cy="13" r="1.5" fill="#3BB54A"/><circle cx="20" cy="26" r="1.5" fill="#FFD24A"/>`],
    sahovnica: ['Šahovnica (hrvatski grb)', hrShield(8, 4, 4.8)],
    dalmatinac: ['Dalmatinski pas (dalmatinac)', ln('M9 20 Q4 16 5 11', '#222', 1.4) + [10.5, 14.5, 24, 28].map(x => rect(x, 24, 2.6, 12, WHITE)).join('') +
      `<ellipse cx="19" cy="22" rx="11" ry="6" fill="${WHITE}" stroke="${K}" stroke-width="0.8"/>` + [10.5, 14.5, 24, 28].map(x => `<rect x="${x}" y="27" width="2.6" height="9" fill="${WHITE}" stroke="${K}" stroke-width="0.6"/>`).join('') +
      `<circle cx="31" cy="13" r="5.2" fill="${WHITE}" stroke="${K}" stroke-width="0.8"/><ellipse cx="35.5" cy="15" rx="3" ry="2" fill="${WHITE}" stroke="${K}" stroke-width="0.6"/><circle cx="38" cy="14.5" r="0.9" fill="${K}"/>` +
      `<ellipse cx="28.5" cy="13" rx="1.8" ry="3.5" fill="${K}" transform="rotate(20 28.5 13)"/><circle cx="32.2" cy="11.5" r="0.8" fill="${K}"/>` +
      [[13, 19], [17, 24], [21, 19.5], [24.5, 24], [15, 22.5], [26.5, 20], [11.5, 24.5], [19.5, 26]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${K}"/>`).join('')],
    // film: predmeti poznati iz filmova (v1.40.0)
    prsten: ['Zlatni prsten', `<ellipse cx="20" cy="22" rx="13" ry="11" fill="none" stroke="#D4A62A" stroke-width="4.5"/><ellipse cx="20" cy="22" rx="13" ry="11" fill="none" stroke="#F3D774" stroke-width="1.2"/>`],
    mac: ['Svjetlosni mač', `<g transform="rotate(-40 20 20)">${rect(18, 1, 4, 25, '#5FD3FF')}${rect(18.8, 1, 2.4, 25, '#E8FBFF')}${rect(17, 26, 6, 11, '#9aa0a8')}${rect(17, 28, 6, 1.2, '#333')}${rect(17, 31, 6, 1.2, '#333')}</g>`],
    munja: ['Munja (ožiljak)', `<polygon points="23,2 9,22 18,22 14,38 31,15 21,15 27,2" fill="#C8102E"/>`],
    cipele: ['Crvene cipele', `<path d="M3 30 Q4 21 11 21 Q15 25 24 26 L33 26 Q38 27 37 32 L36 34 H8 Q5 34 3 30 Z" fill="#C8102E" stroke="#7a0a12" stroke-width="0.8"/>` + rect(30, 34, 3, 4, '#7a0a12') + [[12, 26], [18, 28], [26, 29], [31, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="#ffd0d0"/>`).join('')],
    peraja: ['Peraja morskog psa', `<path d="M8 30 Q18 22 24 4 Q27 18 34 30 Z" fill="#5B6B78"/>` + ln('M1 31 Q5 28 9 31 T17 31 T25 31 T33 31 T41 31', '#2E7FC1', 2.4) + ln('M1 36 Q5 33 9 36 T17 36 T25 36 T33 36 T41 36', '#2E7FC1', 2)],
    sesir: ['Šešir (fedora)', `<ellipse cx="20" cy="27" rx="18" ry="5" fill="#7A5230"/><path d="M9 27 Q9 12 14 10 Q20 13 26 10 Q31 12 31 27 Z" fill="#8B5E36"/>` + rect(9.4, 21, 21.2, 3.4, '#3a2410')],
    pero: ['Bijelo pero', `<path d="M33 4 Q14 8 9 31 Q24 26 33 4 Z" fill="${WHITE}" stroke="#999" stroke-width="0.8"/>` + ln('M33 4 Q20 16 6 36', '#999', 1)],
    kovceg: ['Aktovka', `<rect x="3" y="12" width="34" height="23" rx="2" fill="#1a1a1a"/>` + ln('M15 12 V8 H25 V12', '#1a1a1a', 2.2) + rect(9, 21, 4, 3, '#D4A62A') + rect(27, 21, 4, 3, '#D4A62A') + ln('M3 18 H37', '#444', 0.6)],
    tablete: ['Crvena i plava tableta', `<g transform="rotate(-30 12 20)"><rect x="4" y="15" width="16" height="9" rx="4.5" fill="#C8102E"/></g><g transform="rotate(-30 28 22)"><rect x="20" y="17" width="16" height="9" rx="4.5" fill="#1F6FE0"/></g>`],
    kisobran: ['Kišobran', `<path d="M3 20 Q20 0 37 20 Q33 17 28.5 20 Q24 17 20 20 Q16 17 11.5 20 Q7 17 3 20 Z" fill="#1a1a1a"/>` + ln('M20 6 V33 Q20 37 16.5 37 Q13.5 37 13.5 34', '#5a3a1a', 2)],
    rukavice: ['Boksačke rukavice', `<path d="M7 24 Q4 8 15 7 Q24 6 24 15 Q25 22 21 26 V32 H9 V27 Q7 26 7 24 Z" fill="#C8102E" stroke="#7a0a12" stroke-width="0.8"/>` + rect(9, 30, 12, 5, WHITE) + `<path d="M19 26 Q16 22 21 19" stroke="#7a0a12" stroke-width="0.8" fill="none"/>` +
      `<path d="M20 28 Q17 12 27 11 Q35 10 35 19 Q36 25 33 29 V35 H22 V31 Q20 30 20 28 Z" fill="#E0303A" stroke="#7a0a12" stroke-width="0.8" opacity="0.92"/>`],
    bicikl: ['Bicikl', `<circle cx="10" cy="27" r="7.5" fill="none" stroke="${K}" stroke-width="1.8"/><circle cx="30" cy="27" r="7.5" fill="none" stroke="${K}" stroke-width="1.8"/>` + ln('M10 27 L16 16 H27 L30 27 M16 16 L20 27 L27 16 M15 13 H19 M27 16 L25.5 11 H29', '#C8102E', 1.8)],
    // opće znanje: simboli
    play: ['Pokreni (play)', `<polygon points="12,8 32,20 12,32" fill="${K}"/>`],
    pauza: ['Pauza', rect(11, 8, 6, 24, K) + rect(23, 8, 6, 24, K)],
    stoptipka: ['Zaustavi (stop)', rect(10, 10, 20, 20, K)],
    snimanje: ['Snimanje', `<circle cx="20" cy="20" r="11" fill="#D21E2B"/>`],
    naprijed: ['Premotavanje naprijed', `<polygon points="5,10 19,20 5,30" fill="${K}"/><polygon points="20,10 34,20 20,30" fill="${K}"/>`],
    power: ['Uključi / isključi', ln('M13.5 11 A11.5 11.5 0 1 0 26.5 11', K, 3.4) + ln('M20 5 V19', K, 3.4)],
    wifi: ['Wi-Fi (bežična mreža)', [6, 12, 18].map(r => ln(`M${(20 - r * 0.7071).toFixed(2)} ${(33 - r * 0.7071).toFixed(2)} A${r} ${r} 0 0 1 ${(20 + r * 0.7071).toFixed(2)} ${(33 - r * 0.7071).toFixed(2)}`, K, 3)).join('') + `<circle cx="20" cy="33" r="2.6" fill="${K}"/>`],
    bluetooth: ['Bluetooth', `<rect x="9" y="2" width="22" height="36" rx="11" fill="#1F6FE0"/>` + ln('M14 13.5 L26 25.5 L20 31.5 V8.5 L26 14.5 L14 26.5', WHITE, 2.4)],
    baterija: ['Baterija', `<rect x="4" y="12" width="29" height="16" rx="2" fill="none" stroke="${K}" stroke-width="2"/>${rect(33, 16.5, 3.5, 7, K)}` + [0, 1, 2].map(k => rect(7 + k * 8.3, 15, 6.5, 10, '#3BB54A')).join('')],
    zvucnik: ['Glasnoća (zvučnik)', `<polygon points="5,15 11,15 19,8 19,32 11,25 5,25" fill="${K}"/>` + ln('M23.5 15 Q26.5 20 23.5 25 M28 11 Q33.5 20 28 29', K, 2.3)],
  };

  const ALL = {};
  for (const [k, [name, body]] of Object.entries(FLAGS)) ALL[k] = { name, svg: svgWrap(rect(0, 0, W, H, '#ccc') + body), kind: 'flag' };
  for (const [k, [name, body]] of Object.entries(SIGNS)) ALL[k] = { name, svg: svgWrap(body, SV), kind: 'sign' };
  for (const [k, [name, body]] of Object.entries(SHAPES)) ALL[k] = { name, svg: svgWrap(body, SV), kind: 'shape' };
  for (const [k, [name, body]] of Object.entries(SUITS)) ALL[k] = { name, svg: svgWrap(body, SV), kind: 'suit' };
  for (const [k, [name, body]] of Object.entries(ITEMS)) { if (ALL[k]) throw new Error('slika već postoji: ' + k); ALL[k] = { name, svg: svgWrap(body, SV), kind: 'item' }; }

  const isImg = o => typeof o === 'string' && o[0] === '#' && !!ALL[o.slice(1)];
  return {
    ALL,
    isImg,
    has: id => !!ALL[id],
    svg: id => (ALL[id] ? ALL[id].svg : ''),
    kind: id => (ALL[id] ? ALL[id].kind : null),
    /** tekst odgovora: za sliku njezin naziv (npr. u povijesti partija) */
    label: o => (isImg(o) ? ALL[o.slice(1)].name : String(o)),
  };
});
