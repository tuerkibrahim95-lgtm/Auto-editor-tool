/* Schnittplatz: Gesang stimmen im einfachen Weg (docs/ABNAHME.md, I16 bis I29).
   Ein Regler für die Stärke (0 bis 100 %) und sofort hören, ohne das Video neu zu berechnen: Die App sucht eine Stelle im
   Lied, an der sie viel korrigiert, stimmt nur diesen Ausschnitt neu (unter einer Sekunde statt des ganzen Lieds) und spielt
   ihn in der Schleife, umschaltbar zwischen „Original“ (so aufgenommen) und „Bearbeitet“ (so klingt es im fertigen Video).
   Gerechnet wird mit denselben Teilen wie beim Sichern: derselbe Auftrag an den Arbeiter (SP.voxTeil), dieselbe Mischung
   (SP.schedule), dieselbe Lautheit (SP.master). Beide Fassungen sind gleich laut; sonst gewinnt immer die lautere.
   Dazu ein Bild der Tonhöhe: wie gesungen, wie gestimmt, mit den Tönen der Tonart als Linien. */
(function (root) {
  'use strict';

  /* ---------- Stärke: Stufen und Namen ---------- */
  // Die Stärke ist stufenlos. Die Namen sagen, was man in dem Bereich hört (gemessen in tools/smoke/gesang.mjs, I16):
  // bis 60 % rückt die Mitte der Töne näher an den Ton, bis 80 % sitzt sie genau, darüber werden auch Vibrato und
  // Schleifer geglättet, bei 100 % ist es der harte Effekt.
  const STUFEN = [
    { ab: 0, name: 'Aus', text: 'Die Töne bleiben, wie du sie singst. Abgemischt wird die Stimme trotzdem.' },
    { ab: 0.005, name: 'Natürlich', text: 'Kaum hörbar. Schiefe Töne rücken näher an ihren Ton.' },
    { ab: 0.595, name: 'Pop', text: 'Sauber gestimmt. Vibrato und Schleifer bleiben, wie du singst.' },
    { ab: 0.795, name: 'Deutlich', text: 'Hörbar gestimmt. Die Töne sitzen fest, das Vibrato wird ruhiger.' },
    { ab: 0.995, name: 'Effekt', text: 'Hart auf den Ton, ohne Vibrato. So kennt man Autotune aus vielen Liedern.' }
  ];
  const stufe = x => { let s = STUFEN[0]; for (const q of STUFEN) if (x >= q.ab) s = q; return s; };
  const klemme = (x, a, b) => (x < a ? a : x > b ? b : x);
  const gueltig = x => (typeof x === 'number' && isFinite(x) ? klemme(Math.round(x * 100) / 100, 0, 1) : null);
  const prozent = x => Math.round(x * 100) + ' %';
  // Eine Zeile für Listen: „75 %, Pop. …“
  const zeile = x => (x < 0.005 ? 'Aus. Die Töne bleiben, wie du singst.' : `${prozent(x)}, ${stufe(x).name}.`);

  /* ---------- Stellen im Lied ---------- */
  // Wo wird viel korrigiert? Fenster von rund neun Sekunden, die kurz vor einer Phrase beginnen und möglichst mit einer enden;
  // bewertet nach der Korrektur je 10 ms (höchstens 60 Cent, damit ein Ausreißer nicht alles bestimmt) und danach, wie viel
  // darin gesungen wird. Zeiten in Sekunden der Stimme. v: Untersuchung der Stimme (f0 und seg), shift: Korrektur je 10 ms.
  function stellen(v, shift, o = {}) {
    const n = v.f0.length, lang = o.lang || 9, W = Math.round(lang * 100), max = o.max || 3;
    if (n <= W + 300) return [{ a: 0, b: n / 100, ganz: true }];
    const cum = new Float64Array(n + 1), voi = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { const s = v.f0[i] > 0; cum[i + 1] = cum[i] + (s ? Math.min(60, Math.abs(shift ? shift[i] : 0)) + 4 : 0); voi[i + 1] = voi[i] + (s ? 1 : 0); }
    const seg = (v.seg || []).filter(q => q[1] - q[0] > 0.3), starts = seg.map(q => Math.max(0, Math.round(q[0] * 100) - 40)); if (!starts.length) starts.push(0);
    const cand = [];
    for (const i0 of starts) {
      // Ende: die letzte Phrase, die zwischen 5 s und gut 10 s nach dem Anfang endet (plus Ausklang), sonst die volle Länge
      let i1 = Math.min(n, i0 + W); for (const q of seg) { const e = Math.round(q[1] * 100) + 30; if (e >= i0 + 500 && e <= i0 + W + 150) i1 = Math.min(n, e); }
      if (i1 - i0 < 400) continue; const sing = (voi[i1] - voi[i0]) / (i1 - i0); if (sing < 0.2) continue;
      cand.push({ i0, i1, wert: (cum[i1] - cum[i0]) / (i1 - i0) });
    }
    cand.sort((x, y) => y.wert - x.wert);
    const out = []; for (const c of cand) { if (out.every(q => c.i1 <= q.i0 + 100 || c.i0 >= q.i1 - 100)) out.push(c); if (out.length >= max) break; }
    if (!out.length) out.push({ i0: starts[0], i1: Math.min(n, starts[0] + W) });
    return out.map(c => ({ a: c.i0 / 100, b: c.i1 / 100 }));
  }

  /* ---------- Bild der Tonhöhe ---------- */
  const NAME = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
  // Tonhöhe je 10 ms in Cent über C−1 (ein Halbton = 100; 6900 = A4), NaN ohne Stimme. shift: Korrektur in Cent oder null.
  function kurve(f0, shift, g0, g1, o = {}) {
    const n = Math.max(2, g1 - g0), vor = new Float32Array(n).fill(NaN), nach = new Float32Array(n).fill(NaN); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const f = f0[g0 + i]; if (!(f > 0)) continue; const c = 6900 + 1200 * Math.log2(f / 440), d = c + (shift ? shift[g0 + i] || 0 : 0); vor[i] = c; nach[i] = d; lo = Math.min(lo, c, d); hi = Math.max(hi, c, d); }
    if (!(hi > lo)) { lo = 6000; hi = 7200; }
    lo -= 130; hi += 130; if (hi - lo < 900) { const m = (hi + lo) / 2; lo = m - 450; hi = m + 450; }
    return { n, vor, nach, lo, hi, tun: o.tuning || 0, maske: o.maske || 4095 };
  }
  // Zeichnet: Linien für die Töne (die der Tonart kräftiger und mit Namen), wie gesungen, wie gestimmt, Abspielkopf.
  // o.welche: 'roh' oder 'fertig' (die Fassung, die gerade zu hören ist, steht vorn), o.pos: 0 bis 1 oder null.
  function malen(c, K, o = {}) {
    if (!c || !c.getContext) return false;
    const dpr = Math.min(3, root.devicePixelRatio || 1), w = c.clientWidth || 320, h = c.clientHeight || 160, W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); if (!K) return false;
    const cs = root.getComputedStyle ? root.getComputedStyle(c) : null, farbe = (n, d) => ((cs && cs.getPropertyValue(n)) || '').trim() || d;
    const gelb = farbe('--gelb', '#f2c230'), t1 = farbe('--t1', '#f2f2f3'), t3 = farbe('--t3', '#8b8f96');
    const li = 30, re = 6, ob = 8, un = 8, y = cent => h - un - (cent - K.lo) / (K.hi - K.lo) * (h - ob - un), x = i => li + (i / (K.n - 1)) * (w - li - re);
    // Tonlinien: jeder Halbton, die der Tonart kräftiger; Namen, wo Platz ist
    const je = (h - ob - un) / ((K.hi - K.lo) / 100); let letzter = Infinity;
    g.font = '11px system-ui, sans-serif'; g.textBaseline = 'middle';
    for (let M = Math.ceil((K.lo - K.tun) / 100); M * 100 + K.tun <= K.hi; M++) {
      const pc = ((M % 12) + 12) % 12, drin = (K.maske >> pc) & 1, yy = Math.round(y(M * 100 + K.tun)) + 0.5;
      g.globalAlpha = drin ? 0.3 : 0.1; g.strokeStyle = t3; g.lineWidth = 1; g.beginPath(); g.moveTo(li, yy); g.lineTo(w - re, yy); g.stroke();
      if (drin && letzter - yy >= 12 && je >= 5) { g.globalAlpha = 0.75; g.fillStyle = t3; g.fillText(NAME[pc], 2, yy); letzter = yy; }
    }
    const linie = (a, farbe2, breite, alpha) => {
      g.globalAlpha = alpha; g.strokeStyle = farbe2; g.lineWidth = breite; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); let an = false;
      for (let i = 0; i < K.n; i++) { const v = a[i]; if (!(v === v)) { an = false; continue; } if (an) g.lineTo(x(i), y(v)); else { g.moveTo(x(i), y(v)); an = true; } }
      g.stroke();
    };
    const roh = o.welche === 'roh';
    if (roh) { linie(K.nach, gelb, 1.5, 0.45); linie(K.vor, t1, 2.5, 1); } else { linie(K.vor, t1, 1.5, 0.5); linie(K.nach, gelb, 2.5, 1); }
    if (typeof o.pos === 'number') { const px = li + klemme(o.pos, 0, 1) * (w - li - re); g.globalAlpha = 0.9; g.strokeStyle = t1; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px, ob - 4); g.lineTo(px, h - un + 4); g.stroke(); }
    g.globalAlpha = 1; return true;
  }

  /* ---------- Vorschau: ein Ausschnitt, Original und bearbeitet ---------- */
  const SR = 48000, VOR = 0.8, BLENDE = 0.012;
  // Die Läufe des Lieds auf der Zeit des Videos (wie SP.schedule sie bildet: Stücke ohne entfernte Stelle am Stück)
  const laeufe = SP => { const R = []; for (const g of SP.tl.segs) { const l = R[R.length - 1]; if (g.cont && l) l.t1 = g.t1; else R.push({ asset: g.asset, a: g.a, t0: g.t0, t1: g.t1 }); } return R; };
  // Wo die Stelle (Sekunden a bis b der Stimme k) im Video liegt: [T0, T1] in einem Stück, ohne Schnitt dazwischen
  function imVideo(SP, k, a, b) {
    const m = SP.P.multi, p = SP.trackBase(k), rate = p.rate || 1, off = SP.trackOff(k), b0 = (a + off) / rate, b1 = (b + off) / rate; let best = null;
    for (const r of laeufe(SP)) { if (r.asset !== m.base) continue; const x = Math.max(b0, r.a), y = Math.min(b1, r.a + r.t1 - r.t0); if (y - x > (best ? best.T1 - best.T0 : 0)) best = { T0: r.t0 + x - r.a, T1: r.t0 + y - r.a, r }; }
    return best && best.T1 - best.T0 >= 2 ? best : null;
  }
  // Welche Bilder (10 ms) der Stimme k die Stelle braucht: mit Vorlauf und Rand, erweitert bis zur nächsten Pause (höchstens 4 s).
  // Der Tonhöhenwandler arbeitet je gesungenem Stück; so entsteht der Ausschnitt genau wie später im ganzen Lied.
  function bilder(SP, k, o, v, vor) {
    const B0 = o.r.a + o.T0 - vor - o.r.t0, B1 = o.r.a + o.T1 - o.r.t0, s0 = SP.trackSrc(k, B0), s1 = SP.trackSrc(k, B1), n = v.f0.length;
    let i0 = Math.max(0, Math.floor((Math.min(s0, s1) - 0.6) * 100)), i1 = Math.min(n, Math.ceil((Math.max(s0, s1) + 0.6) * 100));
    for (let q = 0; q < 400 && i0 > 0 && v.f0[i0] > 0; q++) i0--;
    for (let q = 0; q < 400 && i1 < n && v.f0[i1 - 1] > 0; q++) i1++;
    return [i0, i1];
  }
  const spitze = (L, R) => { let m = 0; for (const x of [L, R]) for (let i = 0; i < x.length; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > m) m = v; } return m; };
  const blenden = x => { const f = Math.min(Math.round(BLENDE * SR), x.length >> 1); for (let i = 0; i < f; i++) { const w = i / f; x[i] *= w; x[x.length - 1 - i] *= w; } };
  const puffer = (L, R) => { const b = new root.AudioBuffer({ length: L.length, numberOfChannels: 2, sampleRate: SR }); b.copyToChannel(L, 0); b.copyToChannel(R, 1); return b; };

  let offen = null;      // die eine offene Vorschau
  // Öffnet die Vorschau für das Projekt, das gerade offen ist. melde(): etwas hat sich geändert (Bildschirm auffrischen).
  function oeffne(SP, tune, melde = () => {}) {
    if (offen) offen.zu();
    const m = SP.P.multi; if (!m) return null;
    const med = k => SP.A.get(k.asset), V = m.tracks.filter(k => k.role === 'stimme' && SP.audible(k) && med(k) && med(k).audio);
    const w = SP.wordTrack(m), lead = w && V.includes(w) && SP.voxSingt(w) ? w : V.find(k => !k.harm && SP.voxSingt(k)) || null;
    // z: was der Bildschirm zeigt. roh und fertig sind die beiden Tonstücke (gleich lang, gleich laut).
    const z = { bereit: false, fehler: '', keine: !lead, stellen: [], i: 0, ort: null, tune: gueltig(tune) === null ? 0.75 : gueltig(tune), zeig: null, rechnet: false, roh: null, fertig: null, shift: null, dev: null, vorher: null, ms: 0, pegel: 1, pegelRoh: 1 };
    const P = { an: false, c: null, t0: 0, welche: 'fertig', q: { roh: null, fertig: null } };
    let zu = false, lauf = 0, wunsch = null, pumpt = false, rohMass = null, zielLauf = 0, zielOffen = null, zielPumpt = false, lv = null, soll = z.tune;
    const sag = was => { if (!zu) { try { melde(was); } catch (e) { /* der Bildschirm ist schon weg */ } } };
    const pech = e => { if (zu) return; console.error('Vorschau Gesang', e); z.fehler = 'Die Vorschau geht gerade nicht. Der Regler wirkt trotzdem.'; z.rechnet = false; sag('fehler'); };

    // Mischung der Stelle, 48 kHz Stereo. roh: Stimmen unbearbeitet; sonst mit den Tonstücken aus probe.
    async function mischen(o, roh, probe) {
      const vor = Math.max(0, Math.min(VOR, o.T0 - o.r.t0)), n = Math.round((o.T1 - o.T0) * SR), nv = Math.round(vor * SR), altR = SP.audioRaw, altP = SP.voxProbe; let oc, lat = 0;
      try {
        SP.audioRaw = !!roh; SP.voxProbe = roh ? null : probe; lat = SP.multiLat ? Math.round(SP.multiLat() * SR) : 0;
        oc = new root.OfflineAudioContext(2, nv + n + lat, SR); SP.schedule(oc, o.T0 - vor, 0, oc.destination, { until: o.T1 + 0.05 });
      } finally { SP.audioRaw = altR; SP.voxProbe = altP; }
      const b = await oc.startRendering(), a = nv + lat; return { L: b.getChannelData(0).slice(a, a + n), R: b.getChannelData(1).slice(a, a + n) };
    }
    // Die Stelle mit dieser Stärke: alle Stimmen des Ausschnitts neu, dann die Mischung, dann die Lautheit wie beim Sichern
    async function stimmen(tune, me) {
      const o = z.ort, t0 = root.performance.now(), probe = new Map(), vor = Math.max(0, Math.min(VOR, o.T0 - o.r.t0)); let shift = null, dev = null;
      await Promise.all(V.map(async k => {
        const v = med(k).va || (await SP.voiceAnalyse(med(k))); if (!v) return; const [i0, i1] = bilder(SP, k, o, v, vor); if (i1 - i0 < 10) return;
        const r = await SP.voxTeil(k, i0, i1, tune); if (!r) return; probe.set(k.id, r.buf); if (k === lead) { shift = r.shift; dev = r.dev; }
      }));
      if (zu || me !== lauf) return false;
      const f = await mischen(o, false, probe); if (zu || me !== lauf) return false;
      SP.master(f.L, f.R, { target: SP.P.audio.target, on: SP.P.audio.loud });
      // Original so laut wie das Bearbeitete (nur ein Faktor, kein Begrenzer); würde es dabei übersteuern, sind beide leiser
      if (rohMass && !rohMass.fest) { const lf = SP.lufs(f.L, f.R), lr = rohMass.lufs, g = lf > -60 && lr > -60 ? klemme(Math.pow(10, (lf - lr) / 20), 0.05, 20) : 1, pk = rohMass.spitze * g, d = pk > 0.98 ? 0.98 / pk : 1; z.pegelRoh = g * d; z.pegel = d; rohMass.fest = true; }
      blenden(f.L); blenden(f.R);
      z.fertig = puffer(f.L, f.R); z.shift = shift; z.dev = dev; z.tune = tune; if (z.zeig && Math.abs(z.zeig.tune - tune) < 0.004) z.zeig = null; z.ms = Math.round(root.performance.now() - t0); z.bereit = !!z.roh; z.fehler = '';
      if (P.an) tausche();
      return true;
    }
    async function pumpe() {
      if (pumpt) return; pumpt = true; z.rechnet = true; sag('rechnet');
      try { while (wunsch !== null && !zu) { const t = wunsch; wunsch = null; await stimmen(t, lauf); } } catch (e) { pech(e); } finally { pumpt = false; if (!zu) { z.rechnet = false; sag('fertig'); } }
    }
    // Eine Stelle wählen: erst das Original, dann das Bearbeitete
    async function stelle(i) {
      const me = ++lauf; halt(); z.i = i; z.ort = z.stellen[i]; z.roh = null; z.fertig = null; z.bereit = false; z.shift = null; rohMass = null; sag('stelle');
      try {
        const r = await mischen(z.ort, true, null); if (zu || me !== lauf) return;
        rohMass = { lufs: SP.lufs(r.L, r.R), spitze: spitze(r.L, r.R), fest: false }; blenden(r.L); blenden(r.R); z.roh = puffer(r.L, r.R);
        wunsch = soll; await pumpe();
      } catch (e) { pech(e); }
    }
    async function start() {
      SP.voxRuhe = true;
      try {
        if (!lead) { sag('keine'); return; }
        lv = med(lead).va || (await SP.voiceAnalyse(med(lead))); if (zu) return;
        const ref = await SP.voxZiel(lead, 0.75); if (zu) return;      // wo viel korrigiert wird, hängt nicht an der gewählten Stärke
        z.vorher = ref && ref.dev ? ref.dev[0] : null;                 // so weit liegen die Töne im Mittel neben dem Ton (Cent)
        let L = stellen(lv, ref && ref.shift).map(s => imVideo(SP, lead, s.a, s.b)).filter(Boolean);
        if (!L.length) { const r = laeufe(SP).find(q => q.asset === m.base && q.t1 - q.t0 >= 1.5); if (r) L = [{ T0: r.t0, T1: Math.min(r.t1, r.t0 + 9), r }]; }
        if (!L.length) { z.keine = true; sag('keine'); return; }
        z.stellen = L; await stelle(0);
      } catch (e) { pech(e); }
    }

    /* Abspielen: beide Fassungen laufen gleichzeitig in der Schleife, zu hören ist eine */
    const quelle = (c, buf, pegel, when, off) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(c.destination); s.start(when, off); return { s, g, pegel }; };
    function spiel() {
      if (P.an) return true; if (!z.roh || !z.fertig) return false;
      const c = SP.audioCtx(); if (c.state !== 'running') { try { c.resume(); } catch (e) { /* startet beim nächsten Tippen */ } }
      const when = c.currentTime + 0.06; P.c = c; P.t0 = when; P.q.roh = quelle(c, z.roh, z.pegelRoh, when, 0); P.q.fertig = quelle(c, z.fertig, z.pegel, when, 0);
      for (const n of ['roh', 'fertig']) P.q[n].g.gain.setValueAtTime(n === P.welche ? P.q[n].pegel : 0, when);
      P.an = true; sag('spielt'); return true;
    }
    function halt() {
      if (!P.an) return; const t = P.c.currentTime;
      for (const n of ['roh', 'fertig']) { const q = P.q[n]; if (!q) continue; try { q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, 0.01); q.s.stop(t + 0.08); } catch (e) { /* schon zu Ende */ } }
      P.q = { roh: null, fertig: null }; P.an = false; sag('haelt');
    }
    function welche(n) {
      P.welche = n === 'roh' ? 'roh' : 'fertig';
      if (P.an) { const t = P.c.currentTime; for (const k of ['roh', 'fertig']) { const q = P.q[k]; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(k === P.welche ? q.pegel : 0, t, 0.012); } }
      sag('welche');
    }
    // Neu gestimmt, während es läuft: an derselben Stelle der Schleife weiter, mit kurzer Blende
    function tausche() {
      const c = P.c, when = c.currentTime + 0.05, d = z.fertig.duration, off = (((when - P.t0) % d) + d) % d, alt = P.q.fertig, neu = quelle(c, z.fertig, z.pegel, when, off);
      neu.g.gain.setValueAtTime(0, when); neu.g.gain.linearRampToValueAtTime(P.welche === 'fertig' ? neu.pegel : 0, when + 0.04);
      try { alt.g.gain.cancelScheduledValues(when); alt.g.gain.setValueAtTime(P.welche === 'fertig' ? alt.pegel : 0, when); alt.g.gain.linearRampToValueAtTime(0, when + 0.04); alt.s.stop(when + 0.12); } catch (e) { /* schon zu Ende */ }
      P.q.fertig = neu;
    }
    const pos = () => { if (!P.an || !z.roh) return null; const c = P.c, d = z.roh.duration; return ((((c.currentTime - (c.outputLatency || 0) - P.t0) % d) + d) % d) / d; };

    /* Bild: die Hauptstimme an der Stelle, mit der Korrektur der gewählten oder gerade gezeigten Stärke */
    let bildK = null, bildSh, bildOrt = null;
    function bild() {
      if (!lv || !z.ort) return null; const o = z.ort, sh = z.zeig ? z.zeig.shift : z.shift; if (bildK && bildSh === sh && bildOrt === o) return bildK;
      const s0 = SP.trackSrc(lead, o.r.a + o.T0 - o.r.t0), s1 = SP.trackSrc(lead, o.r.a + o.T1 - o.r.t0);
      bildSh = sh; bildOrt = o; bildK = kurve(lv.f0, sh, Math.max(0, Math.round(s0 * 100)), Math.min(lv.f0.length, Math.round(s1 * 100)), { tuning: m.tuning || 0, maske: (m.key && m.key.scale) || 4095 });
      return bildK;
    }
    // Regler bewegt: nur das Ziel neu (für Bild und Zahl), das Tonstück folgt beim Loslassen
    async function zeige(tune) {
      const t = gueltig(tune); if (t === null || !lead) return; zielOffen = t; if (zielPumpt) return; zielPumpt = true;
      try { while (zielOffen !== null && !zu) { const x = zielOffen, me = ++zielLauf; zielOffen = null; const r = await SP.voxZiel(lead, x); if (zu || me !== zielLauf || !r) continue; z.zeig = { tune: x, shift: r.shift, dev: r.dev }; sag('bild'); } } catch (e) { /* das Bild bleibt, wie es war */ } finally { zielPumpt = false; }
    }
    // Regler losgelassen: Die Stelle mit dieser Stärke neu. Ist das Original noch nicht fertig, gilt die Stärke danach.
    function setze(tune) { const t = gueltig(tune); if (t === null) return; soll = t; if (!z.ort || !z.roh) return; z.fehler = ''; wunsch = t; pumpe(); }
    function naechste() { if (z.stellen.length > 1) stelle((z.i + 1) % z.stellen.length); }
    function schliessen() {
      if (zu) return; halt(); zu = true; lauf++; if (offen === api) offen = null;
      SP.voxRuhe = false; if (SP.voxVergiss) SP.voxVergiss(); if (SP.voxNach) SP.voxNach();
    }
    const verdeckt = () => { if (root.document && root.document.visibilityState === 'hidden') halt(); };
    if (root.document) root.document.addEventListener('visibilitychange', verdeckt);
    const api = {
      z, start, setze, zeige, naechste, spiel, halt, welche, pos, bild,
      // gezeigt: die Stärke, die der Regler zeigt (bewegt, oder zuletzt gewählt; gestimmt ist z.tune, sobald nichts mehr rechnet)
      spielt: () => P.an, hoert: () => P.welche, dev: () => (z.zeig ? z.zeig.dev : z.dev), gezeigt: () => (z.zeig ? z.zeig.tune : soll),
      zu: () => { if (root.document) root.document.removeEventListener('visibilitychange', verdeckt); schliessen(); }
    };
    offen = api; return api;
  }

  const api = { STUFEN, stufe, prozent, zeile, gueltig, stellen, kurve, malen, oeffne, offen: () => offen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SP_GESANG = api;
})(typeof window !== 'undefined' ? window : globalThis);
