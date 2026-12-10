/* Stancija: 8-bitna pozadinska glazba (Web Audio, bez datoteka).
 * Originalna melodija u 6/8: dalmatinski dio s pjevanjem u tercama
 * i istarski dio na istarskoj ljestvici (dva glasa u sekstama, kraj u oktavi).
 * FarmaGlazba.start() / stop() / cycle() → razina 0 (isključeno), 1 (tiho), 2 (glasno).
 * Mirni tempo, mekani zvuk, između dijelova razloženi akordi i kratke stanke.
 * Razina se pamti u localStorage 'brk_fmMus'. */
(function () {
  const LS = 'brk_fmMus';
  const VOL = [0, 0.03, 0.06];
  const STEP = 0.3; // osminka (s) – mirni tempo
  const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const midi = s => { const m = /^([A-G][#b]?)(\d)$/.exec(s); return m ? NOTE[m[1]] + 12 * (+m[2] + 1) : null; };
  // "A4:2 F#4 r:3" → [[midi|null, trajanje u osminkama], ...]
  const parse = s => s.trim().split(/\s+/).filter(t => t !== '|').map(t => { const [n, l] = t.split(':'); return [n === 'r' ? null : midi(n), +(l || 1)]; });

  // ---- skladba (originalna) ----
  const A = parse(`A4:2 F#4 G4:2 A4 | B4:3 A4:3 | G4:2 E4 F#4:2 G4 | A4:6 |
    D5:2 C#5 B4:2 A4 | B4:2 G4 E4:3 | F#4:2 E4 D4:2 E4 | D4:6`);
  const B = parse(`B4:2 Bb4 Ab4:2 G4 | Ab4:2 Bb4 B4:3 | Bb4:2 Ab4 G4:2 F4 | G4:3 E4:3 |
    G4:2 Ab4 Bb4:2 Ab4 | G4:2 F4 G4:3 | Ab4:2 G4 F4:2 G4 | E4:6`);
  const C = parse(`F#5:2 E5 D5:2 E5 | F#5:2 G5 A5:3 | G5:2 F#5 E5:2 D5 | E5:6 |
    A4:2 B4 D5:2 F#5 | E5:2 D5 B4:3 | A4:2 F#4 E4:2 F#4 | D4:6`);
  // drugi glas: terca niže u D-duru (klapa) / seksta niže u istarskom dijelu, kraj u oktavi
  const DMAJ = [2, 4, 6, 7, 9, 11, 1];
  const third = m => { if (m == null) return null; for (let y = m - 3; y >= m - 4; y--) if (DMAJ.indexOf(((y % 12) + 12) % 12) >= 0) return y; return m - 3; };
  const harm = (mel, fn) => mel.map(([m, l], i) => [i === mel.length - 1 ? (m == null ? null : m - 12) : fn(m), l]);
  const BASS = { A: 'D G E A D E A D', B: 'E E E E E E E E', C: 'D D G A D G A D', D: 'D B G A D B E A' };
  const bass = k => BASS[k].split(' ').flatMap(r => { const m = midi(r + '2'); return [[m, 4], [m + 7, 2]]; });
  // mirni dio: samo lagano razloženi akordi, bez melodije
  const ARP = 'D:0,4,7 B:-12,3,7 G:-12,4,7 A:-12,4,7 D:0,4,7 B:-12,3,7 E:0,3,7 A:-12,4,7'
    .split(' ').flatMap(c => { const [r, iv] = c.split(':'); const m = midi(r + '3'), x = iv.split(',').map(Number); return [[m + x[0], 2], [m + x[1], 2], [m + x[2], 2]]; });
  const SEC = {
    A: { lead: A, alt: null, bass: bass('A') },
    A2: { lead: A, alt: harm(A, third), bass: bass('A') },
    B: { lead: B, alt: harm(B, m => m == null ? null : m - 8), bass: bass('B') },
    C: { lead: C, alt: harm(C, third), bass: bass('C') },
    D: { lead: ARP, alt: null, bass: bass('D'), soft: true },
    R: { rest: 24 }, // kratka tišina da glazba ne dosadi
  };
  const SONG = ['A', 'D', 'A2', 'R', 'B', 'D', 'C', 'R'];

  // ---- zvuk ----
  let ctx = null, master = null, pulse = null, noise = null, timer = null, nextT = 0, pos = null, unlock = null;
  const level = () => { try { const v = localStorage.getItem(LS); return v == null ? 2 : Math.max(0, Math.min(2, +v || 0)); } catch { return 2; } };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function tone(m, t, d, type, vol) {
    if (m == null) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    if (type === 'pulse') o.setPeriodicWave(pulse); else o.type = type;
    o.frequency.value = hz(m);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.linearRampToValueAtTime(vol * 0.6, t + Math.max(0.06, d * 0.6));
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d);
  }
  function hit(t, hi) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noise; f.type = hi ? 'highpass' : 'lowpass'; f.frequency.value = hi ? 6000 : 400;
    g.gain.setValueAtTime(hi ? 0.05 : 0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + (hi ? 0.04 : 0.15));
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.15);
  }
  // zakaži sve note jednog dijela
  function section(k, t0) {
    const S = SEC[k];
    if (S.rest) return t0 + S.rest * STEP;
    const voice = (arr, type, vol, gap) => { let t = t0; arr.forEach(([m, l]) => { tone(m, t, l * STEP * gap, type, vol); t += l * STEP; }); };
    if (S.soft) voice(S.lead, 'triangle', 0.45, 1.6);
    else voice(S.lead, 'pulse', 0.32, 0.92);
    if (S.alt) voice(S.alt, 'triangle', 0.3, 0.9);
    voice(S.bass, 'triangle', 0.5, 0.95);
    if (!S.soft) for (let i = 0; i < 48; i += 6) hit(t0 + i * STEP, false); // samo tihi udarac na početku takta
    return t0 + 48 * STEP;
  }
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextT < ctx.currentTime + 0.05) nextT = ctx.currentTime + 0.1;
    while (nextT < ctx.currentTime + 2) { nextT = section(SONG[pos], nextT); pos = (pos + 1) % SONG.length; }
  }
  function onVis() { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().then(pump).catch(() => {}); }

  function start() {
    if (ctx || !level()) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = VOL[level()];
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 0.3; // mekši, manje oštar zvuk
    master.connect(lp); lp.connect(ctx.destination);
    const n = 32, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) re[i] = 2 * Math.sin(i * Math.PI * 0.5) / (i * Math.PI); // puls 50 % (mekši)
    pulse = ctx.createPeriodicWave(re, im);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    pos = 0; nextT = 0;
    // preglednik pušta zvuk tek nakon dodira/klika
    unlock = () => { if (ctx && ctx.state !== 'running') ctx.resume().then(pump).catch(() => {}); };
    ['pointerdown', 'keydown', 'touchend'].forEach(e => window.addEventListener(e, unlock, true));
    document.addEventListener('visibilitychange', onVis);
    timer = setInterval(pump, 250);
    unlock(); pump();
  }
  function stop() {
    clearInterval(timer); timer = null;
    if (unlock) ['pointerdown', 'keydown', 'touchend'].forEach(e => window.removeEventListener(e, unlock, true));
    document.removeEventListener('visibilitychange', onVis);
    if (ctx) { try { ctx.close(); } catch { } }
    ctx = null; unlock = null;
  }
  // 🔊 → 🔉 → 🔇 → 🔊
  function cycle() {
    const v = (level() + 2) % 3;
    try { localStorage.setItem(LS, String(v)); } catch { }
    if (!v) stop(); else if (!ctx) start(); else master.gain.setTargetAtTime(VOL[v], ctx.currentTime, 0.05);
    return v;
  }
  const icon = v => ['🔇', '🔉', '🔊'][v == null ? level() : v];
  const label = v => ['Glazba isključena', 'Glazba tiho', 'Glazba glasno'][v == null ? level() : v];
  window.FarmaGlazba = { start, stop, cycle, level, icon, label, playing: () => !!ctx && ctx.state === 'running', _song: { SEC, SONG, STEP } };
})();
