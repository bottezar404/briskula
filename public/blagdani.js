// Blagdanski izgled: snijeg, bor, lampice i čestitka. Sam se gasi 20.1.2027. u ponoć (po Zagrebu).
// Sve je u jednom sloju ISPOD sadržaja (z-index -1), pa ne smeta kartama ni klikovima.
// Nakon isteka modul ne radi ništa, a u nekom sljedećem PR-u može se i obrisati.
(function () {
  const KRAJ = Date.parse('2027-01-20T00:00:00+01:00');
  const NOVA = Date.parse('2027-01-01T00:00:00+01:00');
  const TRI_KRALJA = Date.parse('2027-01-07T00:00:00+01:00');
  const season = (t = Date.now()) => t < KRAJ;
  const greeting = (t = Date.now()) => t < NOVA ? '🎄 Sretan Božić i nova 2027. godina!' : t < TRI_KRALJA ? '🎆 Sretna nova 2027. godina!' : '';
  if (typeof module !== 'undefined' && module.exports) { module.exports = { season, greeting, KRAJ }; return; }

  let want = true, layer = null, cv = null, ctx = null, raf = 0, timer = 0, last = 0, flakes = [], W = 0, H = 0, sprite = null;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const active = () => want && season();

  // grana s lampicama: jedan komad širok 240 px koji se ponavlja
  function garland() {
    const y = x => 7 + 13 * Math.sin(Math.PI * x / 240);
    let needles = '', bulbs = '';
    for (let x = 0; x <= 240; x += 4) {
      const c = ['#2f8f4e', '#1f6b3a', '#3aa35c'][x / 4 % 3], l = 6 + x * 7 % 4;
      needles += `<path d="M${x} ${y(x).toFixed(1)}l-4 ${l}M${x} ${y(x).toFixed(1)}l4 ${l}M${x} ${y(x).toFixed(1)}l-3 -5" stroke="${c}"/>`;
    }
    ['#ff5a4d', '#ffd54a', '#5ac8ff', '#ff5a4d', '#7be07b', '#ffd54a'].forEach((c, i) => {
      const x = 20 + i * 40, t = y(x) + 9;
      bulbs += `<g class="bl-b bl-b${i % 3}"><circle cx="${x}" cy="${t.toFixed(1)}" r="8" fill="${c}" opacity=".28"/><circle cx="${x}" cy="${t.toFixed(1)}" r="4" fill="${c}"/><circle cx="${x - 1.3}" cy="${(t - 1.3).toFixed(1)}" r="1.2" fill="#fff" opacity=".8"/></g>`;
    });
    return `<svg width="240" height="38" viewBox="0 0 240 38"><g stroke-width="1.8" stroke-linecap="round" fill="none">${needles}</g>${bulbs}</svg>`;
  }
  const TREE = `<svg class="bl-tree" viewBox="0 0 200 260"><rect x="88" y="214" width="24" height="34" fill="#6b4526"/>
    <path d="M100 118 178 222H22Z" fill="#17603a"/><path d="M100 74 162 166H38Z" fill="#1e7446"/><path d="M100 32 144 112H56Z" fill="#278a55"/>
    <path d="M100 32 116 61q-8 6-16 0t-16 0ZM56 112q22 10 44 2t44-2l-7-12q-18 8-37 4t-37-4ZM38 166q30 12 62 3t62-3l-8-12q-26 9-54 5t-54-5Z" fill="#fff" opacity=".85"/>
    <path d="m100 10 6 14 15 1-11 10 3 15-13-8-13 8 3-15-11-10 15-1Z" fill="#ffd54a"/>
    <g class="bl-b bl-b0" fill="#ff5a4d"><circle cx="86" cy="86" r="6"/><circle cx="130" cy="146" r="7"/><circle cx="60" cy="200" r="7"/></g>
    <g class="bl-b bl-b1" fill="#ffd54a"><circle cx="112" cy="94" r="5"/><circle cx="76" cy="142" r="7"/><circle cx="138" cy="204" r="7"/></g>
    <g class="bl-b bl-b2" fill="#5ac8ff"><circle cx="102" cy="138" r="6"/><circle cx="98" cy="196" r="7"/></g>
    <g><path d="M128 218h44v32h-44z" fill="#c8352c"/><path d="M146 218h8v32h-8z" fill="#ffd54a"/><path d="M150 218q-18-16-14-2t14 2q18-16 14-2t-14 2" fill="none" stroke="#ffd54a" stroke-width="4"/>
    <path d="M36 226h34v24H36z" fill="#2a6fb0"/><path d="M50 226h6v24h-6z" fill="#fff"/></g></svg>`;
  const SNOWMAN = `<svg class="bl-man" viewBox="0 0 160 220"><path d="M42 122 12 96m8 7-3-14M118 122l30-28m-8 8 2-14" stroke="#6b4526" stroke-width="5" stroke-linecap="round" fill="none"/>
    <circle cx="80" cy="166" r="50" fill="#f4f8fc"/><circle cx="80" cy="108" r="36" fill="#fff"/><circle cx="80" cy="62" r="26" fill="#fff"/>
    <path d="M56 82q24 14 48 0l3 10q-27 15-54 0Z" fill="#c8352c"/><path d="m92 90 13 34-13 4-9-35Z" fill="#a82a22"/>
    <path d="M46 42h68v7H46zM58 8h44v36H58z" fill="#23282f"/><path d="M58 32h44v8H58z" fill="#c8352c"/>
    <g fill="#23282f"><circle cx="71" cy="58" r="3.2"/><circle cx="90" cy="58" r="3.2"/><circle cx="80" cy="112" r="3.5"/><circle cx="80" cy="128" r="3.5"/><circle cx="80" cy="156" r="4"/></g>
    <path d="m80 64 24 6-24 4Z" fill="#f08a2c"/></svg>`;

  function build() {
    layer = document.createElement('div');
    layer.id = 'blag'; layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `<div class="bl-gar">${garland().repeat(Math.ceil(Math.max(screen.width, screen.height, innerWidth) / 240) + 1)}</div>
      ${TREE}${SNOWMAN}<svg class="bl-hill" viewBox="0 0 1200 60" preserveAspectRatio="none"><path d="M0 60V32Q170 2 380 28T760 24T1200 30V60Z" fill="#eaf2f8"/></svg><canvas></canvas>`;
    document.body.appendChild(layer);
    cv = layer.querySelector('canvas'); ctx = cv.getContext('2d');
    sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
    const c = sprite.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 32, 32);
    size();
  }
  const flake = any => ({ x: Math.random() * W, y: any ? Math.random() * H : -12, r: 2 + Math.random() * 4.5, p: Math.random() * 6.3, a: .3 + Math.random() * .4 });
  function size() {
    if (!cv) return;
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    const n = Math.round(Math.min(110, Math.max(30, W * H / 11000)));
    flakes = Array.from({ length: n }, () => flake(true));
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 32) return; // oko 30 sličica u sekundi je dosta i štedi bateriju
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    ctx.clearRect(0, 0, W, H);
    flakes.forEach((f, i) => {
      f.y += (14 + f.r * 9) * dt; f.p += dt; f.x += Math.sin(f.p) * 12 * dt;
      if (f.y > H + 10) f = flakes[i] = flake(false);
      ctx.globalAlpha = f.a; ctx.drawImage(sprite, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    });
  }
  // snijeg stoji kad se ne vidi: kartica u pozadini ili igra preko cijelog ekrana
  function sync() {
    const on = active();
    document.body.classList.toggle('blag', on);
    if (!on) {
      cancelAnimationFrame(raf); raf = 0;
      if (layer) { layer.remove(); layer = cv = ctx = null; }
      document.querySelectorAll('.bl-msg').forEach(e => e.remove());
      if (!season()) { clearInterval(timer); timer = 0; }
      return;
    }
    if (!layer) build();
    const run = !document.hidden && !calm.matches && !document.querySelector('.sk-wrap, .fm, .kz');
    if (run && !raf) raf = requestAnimationFrame(frame);
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (calm.matches) ctx.clearRect(0, 0, W, H);
  }
  window.Blagdani = {
    season,
    on: active, // i Stancija po ovome crta ukrase i snijeg (public/farma-svijet.js)
    set(v) { want = !!v; sync(); },
    msgHtml() { const m = active() ? greeting() : ''; return m ? `<p class="bl-msg">${m}</p>` : ''; },
  };
  if (!season()) return;
  window.addEventListener('resize', size);
  document.addEventListener('visibilitychange', sync);
  timer = setInterval(sync, 1000);
})();
