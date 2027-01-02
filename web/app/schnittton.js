/* Schnittplatz: Ton am Schnitt zum Aussuchen (docs/ABNAHME.md, Q1 bis Q6).
   Bisher kam an jedem Übergang derselbe Wisch. Hier stehen die Töne zur Wahl; jeder ist gerechnet, keine Datei, keine
   Lizenz. Gewählt wird im Projekt (P.audio.cut), zu hören ist der Ton, wo das Video einen Übergang hat (Blende, Wisch,
   Zoom …). Harte Schnitte bleiben still, sonst klickte es in jedem Satz.

   „vor“ sagt, wie viel früher als der Schnitt der Ton beginnt: Ein Wisch schwillt an und sitzt mit seiner lautesten
   Stelle kurz hinter dem Schnitt, ein Klick sitzt genau darauf. „eigen“: hier gerechnet; die anderen rechnet die Seite. */
(function (root) {
  'use strict';
  const ARTEN = {
    wisch: { name: 'Wisch', text: 'Ein kurzer Luftzug', vor: 0.16, vol: 0.5 },
    luft: { name: 'Sanfter Wisch', text: 'Länger und weicher', vor: 0.3, vol: 0.32, eigen: true, len: 0.7 },
    klick: { name: 'Klick', text: 'Kurz und trocken', vor: 0.002, vol: 0.5, eigen: true, len: 0.09 },
    kamera: { name: 'Kamera', text: 'Wie ein Auslöser', vor: 0.002, vol: 0.9, eigen: true, len: 0.22 },
    plopp: { name: 'Plopp', text: 'Rund wie ein Tropfen', vor: 0, vol: 0.45 },
    wumms: { name: 'Wumms', text: 'Ein tiefer Schlag wie im Kino', vor: 0.002, vol: 0.3, eigen: true, len: 0.9 },
    aus: { name: 'Kein Geräusch', text: 'Der Schnitt bleibt still' }
  };
  const LISTE = Object.keys(ARTEN);
  const gueltig = k => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(ARTEN, k) ? k : 'wisch');

  // Immer dieselben Zufallszahlen: Derselbe Ton klingt in der Vorschau und im fertigen Video gleich
  const zufall = () => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; };

  // Die Tonkurve einer Art als Zahlenreihe (ein Kanal). sr = Abtastrate.
  function fuellen(kind, sr) {
    const A = ARTEN[kind]; if (!A || !A.eigen) return null;
    const n = Math.floor(A.len * sr), x = new Float32Array(n), rnd = zufall(), k = 48000 / sr;
    if (kind === 'luft') {
      // Rauschen durch ein Filter, das auf- und wieder zugeht; darunter wird das Rumpeln abgeschnitten
      let l = 0, l2 = 0, h = 0;
      for (let i = 0; i < n; i++) { const p = i / n, w = Math.sin(p * Math.PI), c = Math.min(0.9, (0.012 + 0.11 * w * w) * k); l += c * (rnd() - l); l2 += c * (l - l2); h += Math.min(0.9, 0.006 * k) * (l2 - h); x[i] = (l2 - h) * Math.pow(w, 2.2) * 2.6; }
    } else if (kind === 'klick') {
      for (let i = 0; i < n; i++) { const t = i / sr; x[i] = (Math.sin(2 * Math.PI * 2100 * t) * 0.5 * Math.exp(-t * 85) + Math.sin(2 * Math.PI * 760 * t) * 0.3 * Math.exp(-t * 60) + rnd() * 0.45 * Math.exp(-t * 420)) * Math.min(1, t / 0.0008) * Math.min(1, (n - i) / (0.004 * sr)); }
    } else if (kind === 'kamera') {
      // Zwei Schläge kurz hintereinander (Verschluss auf, Verschluss zu), dazwischen leises Laufgeräusch
      const klack = (t, f, d) => (t < 0 ? 0 : (Math.sin(2 * Math.PI * f * t) * 0.35 + rnd() * 0.65) * Math.exp(-t * d) * Math.min(1, t / 0.0006));
      let b = 0; const c = Math.min(0.95, 0.55 * k);
      for (let i = 0; i < n; i++) { const t = i / sr, roh = klack(t, 2600, 130) * 0.9 + klack(t - 0.078, 1700, 95) * 0.75 + (t > 0.012 && t < 0.078 ? rnd() * 0.035 : 0); b += c * (roh - b); x[i] = b * Math.min(1, (n - i) / (0.006 * sr)); }
    } else if (kind === 'wumms') {
      // Ein Ton, der schnell nach unten fällt. Mit Oberton, damit ihn auch ein Handy-Lautsprecher zeigt (der kann unter 150 Hz kaum etwas)
      let ph = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, p = i / n, fq = 52 + 130 * Math.exp(-t * 14); ph += 2 * Math.PI * fq / sr; x[i] = ((Math.sin(ph) * 0.78 + Math.sin(2 * ph) * 0.22) * Math.exp(-t * 5.2) + rnd() * Math.exp(-t * 70) * 0.16) * Math.min(1, t / 0.003) * Math.min(1, (1 - p) * 10); }
    }
    return x;
  }
  // Als Tonstück für die Seite (SP.fxBuffer ruft das für die Arten mit „eigen“)
  function puffer(ctx, kind) {
    const x = fuellen(kind, ctx.sampleRate); if (!x) return null;
    const b = new root.AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: ctx.sampleRate }); b.copyToChannel(x, 0); return b;
  }
  // Was am Schnitt erklingt: Art, Vorlauf, Lautstärke. null: nichts.
  const amSchnitt = cut => { const k = gueltig(cut); if (k === 'aus') return null; const A = ARTEN[k]; return { kind: k, vor: A.vor, vol: A.vol }; };

  // Einmal anhören (Auswahl im einfachen Modus und in den Werkzeugen für Profis)
  let laeuft = null; const stand = { gespielt: 0, zuletzt: '' };
  function probe(SP, kind) {
    const c = amSchnitt(kind); if (!c || !SP || !SP.audioCtx || !SP.fxBuffer) return false;
    try {
      const ctx = SP.audioCtx(); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (laeuft) { try { laeuft.stop(); } catch (e) { /* schon zu Ende */ } }
      const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = SP.fxBuffer(ctx, c.kind); v.gain.value = Math.min(1, c.vol * 1.5); s.connect(v); v.connect(ctx.destination); s.start(); laeuft = s;
      stand.gespielt++; stand.zuletzt = c.kind; return true;
    } catch (e) { return false; }
  }
  // Wie viele Übergänge hat das Video gerade? (So oft ist der Ton zu hören.)
  const stellen = SP => { try { return SP.tl.segs.filter(g => { const t = SP.transOf(g); return t && t !== 'keiner'; }).length; } catch (e) { return 0; } };

  const api = { ARTEN, LISTE, gueltig, fuellen, puffer, amSchnitt, probe, stellen, stand };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SP_TON = api;
})(typeof window !== 'undefined' ? window : globalThis);
